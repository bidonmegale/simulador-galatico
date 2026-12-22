function debrisSeed(packet) {
  let seed = 0;
  for (const c of packet.body_id ||
    [packet.batch, packet.fate ?? packet.group, packet.mean ?? packet.born].join('/'))
    seed = (Math.imul(seed, 31) + c.charCodeAt(0)) >>> 0;
  return seed % 65521;
}

export { debrisSeed };
