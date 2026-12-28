// Artistic thresholds in parsecs refer to the explorable sample, not the
// boundaries of the Milky Way. Use the catalog epoch, independent of playback.
const localSky = { region: 'local', seed: 0 };
export function skyProfile(host) {
  if (!host?.position || !host.id || host.id === 'sun') return localSky;
  let seed = 2166136261;
  for (const character of host.id) seed = Math.imul(seed ^ character.charCodeAt(0), 16777619) >>> 0;
  const [x, y, z] = host.position;
  const radiusPc = Math.hypot(x, y);
  let region = 'disk';
  if (radiusPc < 4000) region = 'center';
  else if (radiusPc >= 8900 || Math.abs(z) >= 700) region = 'outer';
  else if (host.id === 'aavso-v1400-centauri') region = 'young';
  // No nebula or age survey is bundled. Vary the scenery deterministically
  // near the plane without assigning physical properties to any star.
  else if (Math.abs(z) < 200 && seed % 5 === 0) region = 'nebula';
  else if (Math.abs(z) < 200 && seed % 7 === 0) region = 'young';
  return { region, seed };
}
