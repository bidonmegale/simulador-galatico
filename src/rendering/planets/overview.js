import { approachTide } from './tides.js';
import { renderGlobe, globeExtent, globeResolution } from './globe.js';
import { profile } from './profiles.js';

// Pack small, independent globes in one WebGL drawing buffer. A single copy
// into a 2D atlas avoids waiting for the driver once per moon. The caller
// still composites each tile in depth order, between tails, flares and labels.
export function prepareOverview(renderer, items) {
  if (!renderer.available || items.length < 2) return;
  const slots = [];
  for (const { body, radius, options } of items) {
    if (
      !options ||
      radius < 2 ||
      radius >= 64 ||
      body.environment?.stellar_effects?.fragments.length ||
      body.impact_disk?.length ||
      body.impact_streams?.length ||
      body.lunar_contacts?.length ||
      renderer.hasActiveEffects(body.id) ||
      renderer.sceneImpacts(body, options).length
    )
      continue;
    const extent = globeExtent(profile(body));
    const size = globeResolution(radius * 2 * extent, options);
    if (size > 128 || approachTide(body, options.approachBodies, renderer.tideSettings)) continue;
    slots.push({ body, radius, options, size });
  }
  if (slots.length < 2) return;
  // Powers of two fit on aligned rows. Bound both the allocation and the
  // copy even for a crowded catalogue. Excess bodies use the normal path.
  slots.sort((a, b) => b.size - a.size);
  const area = slots.reduce((sum, slot) => sum + slot.size ** 2, 0);
  const side = Math.min(512, 2 ** Math.ceil(Math.log2(Math.sqrt(area))));
  const canvas = (renderer.overviewCanvas ??= document.createElement('canvas'));
  if (canvas.width !== side || canvas.height !== side) canvas.width = canvas.height = side;
  const context = canvas.getContext('2d');
  if (!context) return;
  if (renderer.canvas.width < side) renderer.canvas.width = renderer.canvas.height = side;

  const tiles = new Map();
  let left = 0;
  let bottom = 0;
  let rowHeight = 0;
  for (const { body, radius, options, size } of slots) {
    if (left + size > side) {
      bottom += rowHeight;
      left = rowHeight = 0;
    }
    if (bottom + size > side) break;
    const tile = { left, bottom, size, span: 0 };
    renderGlobe(
      renderer,
      context,
      body,
      0,
      0,
      radius,
      { ...options, approachBodies: undefined, viewport: undefined },
      tile,
    );
    tiles.set(body, tile);
    rowHeight = Math.max(rowHeight, size);
    left += size;
  }
  context.globalCompositeOperation = 'copy';
  context.drawImage(
    renderer.canvas,
    0,
    renderer.canvas.height - side,
    side,
    side,
    0,
    0,
    side,
    side,
  );
  return tiles;
}
