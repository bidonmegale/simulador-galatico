// Cada símbolo custa dois bytes em UTF-8. Há 94² pares ASCII imprimíveis
// (espaço até ~, exceto <) e 1792 caracteres de U+0100 a U+07FF.
// Sem <, o conteúdo nunca encerra a tag script que transporta a imagem.
export const asciiPairs = 94 * 94;
export const extraPairs = asciiPairs + 1792 - 8192;

function digit(code) {
  return code - (code > 60 ? 33 : 32);
}

export function decodePortableImage(text, size) {
  const bytes = new Uint8Array(size);
  let pending = 0;
  let bits = 0;
  let offset = 0;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    const value =
      code >= 256 ? asciiPairs + code - 256 : digit(code) * 94 + digit(text.charCodeAt(++i));
    pending |= value << bits;
    // Os primeiros códigos de 13 bits têm duas representações, uma para
    // cada valor do 14º bit. O tamanho original descarta o último enchimento.
    bits += (value & 8191) < extraPairs ? 14 : 13;
    while (bits >= 8 && offset < size) {
      bytes[offset++] = pending & 255;
      pending >>>= 8;
      bits -= 8;
    }
  }
  return bytes;
}
