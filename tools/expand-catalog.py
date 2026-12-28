"""Import a NASA pscomppars JSON export; preserve existing IDs and curated systems.
Usage: python3 tools/expand-catalog.py /tmp/orbita-nasa-planets.json
See docs/astronomia/catalogo-expandido.md for the exact query and approximation policy.
"""

import json, math, sys, hashlib
from pathlib import Path
from urllib.parse import quote
from collections import defaultdict, Counter

root = Path(__file__).resolve().parents[1]
path = root / "data" / "star_catalog.json"
c = json.loads(path.read_text())
rows = json.loads(Path(sys.argv[1]).read_text())
pos = lambda x: isinstance(x, (int, float)) and math.isfinite(x) and x > 0
norm = lambda s: "".join(x for x in s.casefold() if x.isalnum())
known = {norm(s.get("host", s["name"])) for s in c["planetary_systems"]}
groups = defaultdict(list)
for row in rows:
    groups[row["hostname"]].append(row)
reasons = Counter()
added = []
for host, planets in sorted(groups.items()):
    if norm(host) in known:
        reasons["existing_host"] += len(planets)
        continue
    pick = lambda k: next((p[k] for p in planets if pos(p.get(k))), None)
    ref = planets[0]
    distance = pick("sy_dist")
    mass = pick("st_mass")
    if not distance or not mass or ref["ra"] is None or ref["dec"] is None:
        reasons["missing_position_or_stellar_mass"] += len(planets)
        continue
    radius = pick("st_rad") or mass**0.8
    loglum = next((p["st_lum"] for p in planets if p.get("st_lum") is not None), None)
    teff = pick("st_teff")
    lum = (
        10**loglum if loglum is not None else radius**2 * (teff / 5772) ** 4 if teff else mass**3.5
    )
    estimates = []
    if not pick("st_rad"):
        estimates.append("raio estelar estimado pela massa")
    if loglum is None:
        estimates.append(
            "luminosidade calculada por raio/temperatura"
            if teff
            else "luminosidade estimada pela massa"
        )
    url = "https://exoplanetarchive.ipac.caltech.edu/overview/" + quote(host, safe="")
    result = []
    for p in planets:
        if p["pl_controv_flag"]:
            reasons["controversial"] += 1
            continue
        m = p["pl_bmasse"] if pos(p["pl_bmasse"]) and not p["pl_bmasselim"] else None
        r = p["pl_rade"] if pos(p["pl_rade"]) and not p["pl_radelim"] else None
        if m is None and r is None:
            reasons["missing_planet_size_and_mass"] += 1
            continue
        mk = (
            "estimated"
            if m is None
            or p["pl_bmassprov"] == "M-R relationship"
            or "CALCULATED_VALUE" in (p["pl_bmasse_reflink"] or "")
            else "minimum"
            if p["pl_bmassprov"] == "Msini"
            else "measured"
        )
        rk = (
            "estimated"
            if r is None or "CALCULATED_VALUE" in (p["pl_rade_reflink"] or "")
            else "measured"
        )
        if m is None:
            m = r**3 if r < 1.6 else 2.7 * r**1.3 if r < 8 else 317.83
        if r is None:
            r = m ** (1 / 3) if m < 10 else min(11.209, (m / 2.7) ** (1 / 1.3))
        a = p["pl_orbsmax"]
        period = p["pl_orbper"]
        estimated_orbit = []
        if not pos(a) and pos(period):
            a = ((mass + m * 3.0034896e-6) * (period / 365.2568983) ** 2) ** (1 / 3)
            estimated_orbit.append("semieixo calculado pela terceira lei de Kepler")
        if not pos(a):
            reasons["missing_orbit"] += 1
            continue
        if not pos(period):
            period = 365.2568983 * math.sqrt(a**3 / (mass + m * 3.0034896e-6))
            estimated_orbit.append("período calculado pela terceira lei de Kepler")
        ecc = p["pl_orbeccen"]
        if ecc is None:
            ecc = 0
            estimated_orbit.append("excentricidade ausente: órbita circular adotada")
        if not 0 <= ecc < 1 or a * (1 - ecc) * 149597870.7 <= radius * 695700 + r * 6371:
            reasons["invalid_or_intersecting_orbit"] += 1
            continue
        result.append(
            dict(
                name=p["pl_name"],
                semimajor_au=a,
                period_days=period,
                mass_earth=m,
                radius_earth=r,
                eccentricity=ecc,
                mass_kind=mk,
                radius_kind=rk,
                source_url=url,
                source_parameters=p,
                note="; ".join(estimated_orbit)
                + (". " if estimated_orbit else "")
                + "Parâmetros compostos de referências distintas; não é um ajuste orbital conjunto.",
            )
        )
    if not result:
        continue
    result.sort(key=lambda p: (p["semimajor_au"], p["name"]))
    ra, dec = math.radians(ref["ra"]), math.radians(ref["dec"])
    xyz = [
        distance * math.cos(dec) * math.cos(ra),
        distance * math.cos(dec) * math.sin(ra),
        distance * math.sin(dec),
    ]
    # Match an existing bright star only with both a close sky direction and distance.
    match = next(
        (
            s
            for s in c["stars"]
            if not s.get("explorable")
            and abs(s["distance_pc"] / distance - 1) < 0.1
            and sum(a * b for a, b in zip(s["equatorial_pc"], xyz))
            / (math.hypot(*s["equatorial_pc"]) * distance)
            > math.cos(math.radians(0.05))
        ),
        None,
    )
    sid = match["id"] if match else "nasa-" + hashlib.sha256(host.encode()).hexdigest()[:16]
    spectral = ref["st_spectype"] or ""
    letter = spectral[:1] if spectral[:1] in list("OBAFGKM") else "unknown"
    star = match or dict(
        id=sid,
        name=host,
        equatorial_pc=xyz,
        distance_pc=distance,
        ra_deg=ref["ra"],
        dec_deg=ref["dec"],
        magnitude=ref["sy_vmag"],
        spectral_class=letter,
        spectral_type=spectral or "Não catalogada",
        source_name="NASA Exoplanet Archive",
        source_url=url,
        source_note="Posição de referência ICRS; movimento galáctico ilustrativo, sem movimentos próprios individuais.",
    )
    star["explorable"] = True
    star["aliases"] = sorted(set(star.get("aliases", []) + [host]))
    if not match:
        c["stars"].append(star)
    note = "NASA Exoplanet Archive, pscomppars. Massas mínimas usadas como massas dinâmicas. Planos, fases e ambientes ilustrativos. Apenas uma estrela central é simulada, inclusive em sistemas múltiplos."
    if estimates:
        note += " " + "; ".join(estimates) + "."
    system = dict(
        star_id=sid,
        name=star["name"],
        host=host,
        stellar_mass_solar=mass,
        stellar_radius_solar=radius,
        luminosity_solar=lum,
        source_url=url,
        note=note,
        planets=result,
        import_batch="nasa-2026-11-16",
    )
    c["planetary_systems"].append(system)
    added.append(system)
if not added:
    print("Nenhum sistema novo; catálogo preservado.")
    sys.exit(0)
c["expansion_metadata"] = dict(
    source="NASA Exoplanet Archive / pscomppars",
    retrieved="2026-11-16",
    input_rows=len(rows),
    input_hosts=len(groups),
    added_systems=len(added),
    added_planets=sum(len(s["planets"]) for s in added),
    excluded_rows=dict(reasons),
    notes="Sistemas curados existentes preservados; seleção não é um censo completo. Dados brutos dos planetas importados em source_parameters.",
)
c["notes"] += (
    " Expansão NASA pscomppars em 16/11/2026; proveniência e critérios em expansion_metadata e docs/astronomia/catalogo-expandido.md."
)
path.write_text(json.dumps(c, ensure_ascii=False, indent=2) + "\n")
print(json.dumps(c["expansion_metadata"], indent=2))
print(
    "TOTAL",
    len(c["stars"]),
    "stars",
    len(c["planetary_systems"]),
    "systems",
    sum(len(s["planets"]) for s in c["planetary_systems"]),
    "planets",
)
