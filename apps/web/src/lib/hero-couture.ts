/** Stable product identities; never clone a product to fill a small selection. */
export function coutureIndex(index: number, count: number) {
  return count > 0 ? ((index % count) + count) % count : 0;
}
export function coutureSlots(active: number, count: number) {
  if (count < 1) return [];
  const centre = coutureIndex(active, count);
  return [
    { index: centre, slot: 0 },
    ...(count > 1 ? [{ index: coutureIndex(centre + 1, count), slot: -1 }] : []),
    ...(count > 2 ? [{ index: coutureIndex(centre - 1, count), slot: 1 }] : []),
  ];
}
