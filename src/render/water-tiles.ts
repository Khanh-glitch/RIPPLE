/** Conservative screen-space bins for the water shader's bounded effects.
 * Coordinates stay global: scissoring only removes loop iterations whose
 * contribution is already zero in shaders.ts. Original order is preserved. */
export interface WaterTile {
  x: number; y: number; w: number; h: number;
  bodies: number[]; holes: number[]; rings: number[]; terrain: number[];
}

export function waterTiles(width: number, height: number, center: number[], half: number[],
  bodies: Float32Array, lifts: Float32Array, bn: number,
  holes: Float32Array, opens: Float32Array, hn: number,
  rings: Float32Array, rn: number, terrain: Float32Array, tn: number): WaterTile[] {
  const tiles: WaterTile[] = [];
  // World-sized bins keep the list short on phones as well as large monitors.
  const cols = Math.max(1, Math.ceil(half[0] * 2 / 3));
  const rows = Math.max(1, Math.ceil(half[1] * 2 / 3));
  for (let row = 0; row < rows; row++) for (let col = 0; col < cols; col++) {
    const x = Math.floor(col * width / cols), y = Math.floor(row * height / rows);
    const w = Math.floor((col + 1) * width / cols) - x;
    const h = Math.floor((row + 1) * height / rows) - y;
    if (!w || !h) continue;
    const x0 = center[0] + (2 * x / width - 1) * half[0];
    const x1 = center[0] + (2 * (x + w) / width - 1) * half[0];
    const z0 = center[1] + (1 - 2 * (y + h) / height) * half[1];
    const z1 = center[1] + (1 - 2 * y / height) * half[1];
    // Include pixel edges and a roundoff guard (uniforms are float32 on GPU).
    const hits = (px: number, pz: number, radius: number) =>
      px + radius + .001 >= x0 && px - radius - .001 <= x1 &&
      pz + radius + .001 >= z0 && pz - radius - .001 <= z1;
    const tile: WaterTile = { x, y, w, h, bodies: [], holes: [], rings: [], terrain: [] };
    for (let i = 0; i < bn; i++) {
      const o = i * 4, lift = lifts[i], r = bodies[o + 2];
      const offset = 1 + lift * .55;
      if (hits(bodies[o] + .29 * offset, bodies[o + 1] + .26 * offset, r * (1.5 + lift * 1.4)) ||
        (lift <= .05 && hits(bodies[o], bodies[o + 1], r * .96 + .31))) tile.bodies.push(i);
    }
    for (let i = 0; i < hn; i++) {
      const o = i * 4;
      if (hits(holes[o], holes[o + 1], Math.max(holes[o + 2] * opens[i], .001) * 2.6)) tile.holes.push(i);
    }
    for (let i = 0; i < rn; i++) {
      const o = i * 4;
      if (hits(rings[o], rings[o + 1], rings[o + 2] * 2.4 + .05 + .32)) tile.rings.push(i);
    }
    for (let i = 0; i < tn; i++) {
      const o = i * 4;
      // New organic shoreline radius: 1 + .075 sin + .05 cos + .028 sin.
      if (hits(terrain[o], terrain[o + 1], terrain[o + 2] * 1.153 + 1.05)) tile.terrain.push(i);
    }
    tiles.push(tile);
  }
  // Coalesce adjacent bins with identical ordered lists. Empty water usually
  // becomes a handful of rectangles instead of dozens of uniform updates.
  const key = (t: WaterTile) => `${t.bodies}|${t.holes}|${t.rings}|${t.terrain}`;
  const strips: WaterTile[] = [];
  for (const tile of tiles) {
    const prev = strips[strips.length - 1];
    if (prev && prev.y === tile.y && prev.x + prev.w === tile.x && key(prev) === key(tile)) prev.w += tile.w;
    else strips.push(tile);
  }
  const merged: WaterTile[] = [];
  const active = new Map<string, WaterTile>();
  for (const tile of strips) {
    const k = `${tile.x}:${tile.w}:${key(tile)}`, prev = active.get(k);
    if (prev && prev.y + prev.h === tile.y) prev.h += tile.h;
    else { merged.push(tile); active.set(k, tile); }
  }
  return merged;
}
