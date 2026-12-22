# Optional offline renderer: standard ctypes and system EGL/GLES only.
import ctypes as C, json, sys, base64

source = json.load(open(sys.argv[1]))
E = C.CDLL("libEGL.so.1")
G = C.CDLL("libGLESv2.so.2")
P = C.c_void_p
I = C.c_int
U = C.c_uint
F = C.c_float


def fn(lib, name, result, args):
    f = getattr(lib, name)
    f.restype = result
    f.argtypes = args
    return f


getproc = fn(E, "eglGetProcAddress", P, [C.c_char_p])
platform = C.CFUNCTYPE(P, U, P, C.POINTER(I))(getproc(b"eglGetPlatformDisplayEXT"))
display = platform(0x31DD, None, None)
assert fn(E, "eglInitialize", U, [P, P, P])(display, None, None), "EGL unavailable"
assert fn(E, "eglBindAPI", U, [U])(0x30A0)
attrs = (I * 13)(0x3033, 1, 0x3040, 4, 0x3024, 8, 0x3023, 8, 0x3022, 8, 0x3021, 8, 0x3038)
config = P()
count = I()
assert (
    fn(E, "eglChooseConfig", U, [P, P, P, I, P])(display, attrs, C.byref(config), 1, C.byref(count))
    and count.value
)
size = max(frame["size"] for frame in source["frames"])
surface = fn(E, "eglCreatePbufferSurface", P, [P, P, P])(
    display, config, (I * 5)(0x3057, size, 0x3056, size, 0x3038)
)
context = fn(E, "eglCreateContext", P, [P, P, P, P])(
    display, config, None, (I * 3)(0x3098, 2, 0x3038)
)
assert fn(E, "eglMakeCurrent", U, [P, P, P, P])(display, surface, surface, context)
program = fn(G, "glCreateProgram", U, [])()
for kind, key in [(0x8B31, "vertex"), (0x8B30, "fragment")]:
    shader = fn(G, "glCreateShader", U, [U])(kind)
    code = C.c_char_p(source[key].encode())
    fn(G, "glShaderSource", None, [U, I, P, P])(shader, 1, C.byref(code), None)
    fn(G, "glCompileShader", None, [U])(shader)
    ok = I()
    fn(G, "glGetShaderiv", None, [U, U, P])(shader, 0x8B81, C.byref(ok))
    log = C.create_string_buffer(65536)
    fn(G, "glGetShaderInfoLog", None, [U, I, P, P])(shader, len(log), None, log)
    assert ok.value, log.value.decode()
    fn(G, "glAttachShader", None, [U, U])(program, shader)
fn(G, "glLinkProgram", None, [U])(program)
ok = I()
fn(G, "glGetProgramiv", None, [U, U, P])(program, 0x8B82, C.byref(ok))
log = C.create_string_buffer(65536)
fn(G, "glGetProgramInfoLog", None, [U, I, P, P])(program, len(log), None, log)
assert ok.value, log.value.decode()
fn(G, "glUseProgram", None, [U])(program)
buffer = U()
fn(G, "glGenBuffers", None, [I, P])(1, C.byref(buffer))
fn(G, "glBindBuffer", None, [U, U])(0x8892, buffer)
vertices = (F * 12)(-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1)
fn(G, "glBufferData", None, [U, C.c_ssize_t, P, U])(0x8892, C.sizeof(vertices), vertices, 0x88E4)
location = fn(G, "glGetAttribLocation", I, [U, C.c_char_p])(program, b"aPosition")
fn(G, "glEnableVertexAttribArray", None, [U])(location)
fn(G, "glVertexAttribPointer", None, [U, I, U, U, I, P])(location, 2, 0x1406, 0, 0, None)
texture = U()
fn(G, "glGenTextures", None, [I, P])(1, C.byref(texture))
fn(G, "glBindTexture", None, [U, U])(0x0DE1, texture)
earth = source["earth"]
data = base64.b64decode(earth["pixels"])
fn(G, "glTexImage2D", None, [U, I, I, I, I, I, U, U, P])(
    0x0DE1, 0, 0x1908, earth["width"], earth["height"], 0, 0x1908, 0x1401, data
)
for param, value in [(0x2801, 0x2601), (0x2800, 0x2601), (0x2802, 0x2901), (0x2803, 0x812F)]:
    fn(G, "glTexParameteri", None, [U, U, I])(0x0DE1, param, value)
# Keep albedo on texture unit 1; the geographic Earth mask stays on unit 0.
surface_texture = U()
fn(G, "glGenTextures", None, [I, P])(1, C.byref(surface_texture))
cloud_texture = U()
fn(G, "glGenTextures", None, [I, P])(1, C.byref(cloud_texture))
fn(G, "glActiveTexture", None, [U])(0x84C4)
fn(G, "glBindTexture", None, [U, U])(0x0DE1, cloud_texture)
clouds = source.get("clouds", {"width": 1, "height": 1, "pixels": "AAAA/w=="})
fn(G, "glTexImage2D", None, [U, I, I, I, I, I, U, U, P])(
    0x0DE1,
    0,
    0x1908,
    clouds["width"],
    clouds["height"],
    0,
    0x1908,
    0x1401,
    base64.b64decode(clouds["pixels"]),
)
for param, value in [(0x2801, 0x2703), (0x2800, 0x2601), (0x2802, 0x2901), (0x2803, 0x812F)]:
    fn(G, "glTexParameteri", None, [U, U, I])(0x0DE1, param, value)
fn(G, "glGenerateMipmap", None, [U])(0x0DE1)
# Named albedos are immutable. Reuse their mip chains across the catalogue,
# but always upload inline test textures (which can differ per frame).
albedo_textures = {}
results = []
for frame in source["frames"]:
    edge = frame["size"]
    height = frame.get("height", edge)
    if "clouds" in frame:
        fn(G, "glActiveTexture", None, [U])(0x84C4)
        fn(G, "glBindTexture", None, [U, U])(0x0DE1, cloud_texture)
        atlas = frame["clouds"]
        fn(G, "glTexImage2D", None, [U, I, I, I, I, I, U, U, P])(
            0x0DE1,
            0,
            0x1908,
            atlas["width"],
            atlas["height"],
            0,
            0x1908,
            0x1401,
            base64.b64decode(atlas["pixels"]),
        )
        fn(G, "glGenerateMipmap", None, [U])(0x0DE1)
    fn(G, "glActiveTexture", None, [U])(0x84C1)
    key = frame.get("surface")
    named = isinstance(key, str)
    if named and key in albedo_textures:
        fn(G, "glBindTexture", None, [U, U])(0x0DE1, albedo_textures[key])
    else:
        target = surface_texture
        if named:
            target = U()
            fn(G, "glGenTextures", None, [I, P])(1, C.byref(target))
            albedo_textures[key] = target
        fn(G, "glBindTexture", None, [U, U])(0x0DE1, target)
        albedo = source["surfaces"][key] if named else key
        albedo = albedo or {"width": 1, "height": 1, "pixels": "AAAA/w=="}
        albedo_pixels = base64.b64decode(albedo["pixels"])
        fn(G, "glTexImage2D", None, [U, I, I, I, I, I, U, U, P])(
            0x0DE1, 0, 0x1908, albedo["width"], albedo["height"], 0, 0x1908, 0x1401, albedo_pixels
        )
        for param, value in [
            (0x2801, 0x2703),
            (0x2800, 0x2601),
            (0x2802, 0x2901),
            (0x2803, 0x812F),
        ]:
            fn(G, "glTexParameteri", None, [U, U, I])(0x0DE1, param, value)
        fn(G, "glGenerateMipmap", None, [U])(0x0DE1)
    fn(G, "glActiveTexture", None, [U])(0x84C0)
    for uniform in frame["uniforms"]:
        loc = fn(G, "glGetUniformLocation", I, [U, C.c_char_p])(program, uniform["name"].encode())
        value = uniform["value"]
        kind = uniform["kind"]
        if kind == "uniform1f":
            fn(G, "glUniform1f", None, [I, F])(loc, value)
        elif kind == "uniform1i":
            fn(G, "glUniform1i", None, [I, I])(loc, value)
        elif kind == "uniformMatrix3fv":
            fn(G, "glUniformMatrix3fv", None, [I, I, U, P])(loc, 1, 0, (F * len(value))(*value))
        else:
            n = int(kind[7])
            fn(G, "glUniform%dfv" % n, None, [I, I, P])(
                loc, len(value) // n, (F * len(value))(*value)
            )
    fn(G, "glViewport", None, [I, I, I, I])(0, 0, edge, height)
    fn(G, "glClearColor", None, [F, F, F, F])(0, 0, 0, 0)
    fn(G, "glClear", None, [U])(0x4000)
    fn(G, "glDrawArrays", None, [U, I, I])(4, 0, 6)
    pixels = C.create_string_buffer(edge * height * 4)
    fn(G, "glReadPixels", None, [I, I, I, I, U, U, P])(0, 0, edge, height, 0x1908, 0x1401, pixels)
    assert fn(G, "glGetError", U, [])() == 0, frame["name"] + " GL error"
    print("Rendered " + frame["name"], flush=True)
    results.append(
        {
            "name": frame["name"],
            "size": edge,
            "height": height,
            "pixels": base64.b64encode(pixels.raw).decode(),
        }
    )
json.dump(
    {
        "version": fn(G, "glGetString", C.c_char_p, [U])(0x1F02).decode(),
        "renderer": fn(G, "glGetString", C.c_char_p, [U])(0x1F01).decode(),
        "size": size,
        "frames": results,
    },
    open(sys.argv[2], "w"),
)
fn(E, "eglMakeCurrent", U, [P, P, P, P])(display, None, None, None)
fn(E, "eglDestroyContext", U, [P, P])(display, context)
fn(E, "eglDestroySurface", U, [P, P])(display, surface)
fn(E, "eglTerminate", U, [P])(display)
