import { getPlanetAssets } from './services.js';

// Use apenas as chaves do manifesto local. Um nome vindo de um cenário salvo
// nunca vira o endereço de um script.
export async function loadTextureDetail(name) {
  const assets = getPlanetAssets();
  const files = assets?.detailFiles;
  if (!files || !Object.hasOwn(files, name)) return null;
  const file = files[name];
  if (!assets.base) {
    // O mapa pode ser solicitado antes do fim da leitura do HTML portátil.
    if (document.readyState === 'loading')
      await new Promise((resolve) =>
        document.addEventListener('DOMContentLoaded', resolve, { once: true }),
      );
    return document.getElementById(file)?.textContent || null;
  }
  return new Promise((resolve) => {
    const script = document.createElement('script');
    script.src = new URL(file, assets.base).href;
    script.addEventListener('texture', (event) =>
      resolve(/** @type {CustomEvent} */ (event).detail),
    );
    // Um pacote opcional ausente conserva o mapa da vista geral.
    script.onload = script.onerror = () => {
      script.remove();
      resolve(null);
    };
    document.head.append(script);
  });
}
