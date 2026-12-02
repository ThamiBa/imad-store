/** Retain a reliable subject and its soft edges, never repaint or rescale RGB. */
export function cleanCutoutAlpha(pixels: Buffer, width: number, height: number) {
  const count = width * height;
  const labels = new Int32Array(count),
    queue = new Int32Array(count);
  type Part = {
    id: number;
    core: number;
    left: number;
    top: number;
    right: number;
    bottom: number;
  };
  const parts: Part[] = [];
  for (let start = 0; start < count; start++) {
    if (labels[start] || pixels[start * 4 + 3] < 96) continue;
    if (parts.length >= 4096) throw new Error("Noisy cutout mask");
    const part: Part = {
      id: parts.length + 1,
      core: 0,
      left: width,
      top: height,
      right: -1,
      bottom: -1,
    };
    let head = 0,
      tail = 1;
    queue[0] = start;
    labels[start] = part.id;
    while (head < tail) {
      const i = queue[head++],
        x = i % width,
        y = Math.floor(i / width);
      if (pixels[i * 4 + 3] >= 96) {
        part.core++;
        part.left = Math.min(part.left, x);
        part.right = Math.max(part.right, x);
        part.top = Math.min(part.top, y);
        part.bottom = Math.max(part.bottom, y);
      }
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx,
            ny = y + dy;
          if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
          const next = ny * width + nx;
          if (!labels[next] && pixels[next * 4 + 3] >= 96) {
            labels[next] = part.id;
            queue[tail++] = next;
          }
        }
    }
    parts.push(part);
  }
  const main = parts.reduce<Part | undefined>(
    (best, p) => (!best || p.core > best.core ? p : best),
    undefined,
  );
  if (!main || main.core < count * 0.015) throw new Error("Unreliable cutout subject");
  const accepted = new Set([main.id]);
  // Keep nearby detached shoes, accessories and garment pieces. A remote logo
  // must not redefine the subject's head/foot bounds, even when it is opaque.
  const gapX = Math.max(8, (main.right - main.left + 1) * 0.15);
  const gapY = Math.max(8, (main.bottom - main.top + 1) * 0.04);
  for (const p of parts) {
    if (p.id === main.id || p.core < Math.max(8, main.core * 0.0005)) continue;
    const nearby =
      p.right >= main.left - gapX &&
      p.left <= main.right + gapX &&
      p.bottom >= main.top - gapY &&
      p.top <= main.bottom + gapY;
    if (nearby) accepted.add(p.id);
    else if (p.core > main.core * 0.15) throw new Error("Ambiguous cutout subjects");
  }
  let left = width,
    top = height,
    right = -1,
    bottom = -1;
  for (const p of parts)
    if (accepted.has(p.id)) {
      left = Math.min(left, p.left);
      top = Math.min(top, p.top);
      right = Math.max(right, p.right);
      bottom = Math.max(bottom, p.bottom);
    }
  // High-confidence bounds, not nearly invisible pixels, determine framing.
  left = Math.max(0, left - 8);
  top = Math.max(0, top - 8);
  right = Math.min(width - 1, right + 8);
  bottom = Math.min(height - 1, bottom + 8);
  // A weak bridge must not merge an opaque watermark with the real subject.
  // Restore only an eight-pixel soft fringe around accepted opaque components.
  // The bounded distance transform is linear, including for noisy large masks.
  const distance = new Uint8Array(count).fill(9);
  for (let i = 0; i < count; i++) if (accepted.has(labels[i])) distance[i] = 0;
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      if (x) distance[i] = Math.min(distance[i], distance[i - 1] + 1);
      if (y) {
        distance[i] = Math.min(distance[i], distance[i - width] + 1);
        if (x) distance[i] = Math.min(distance[i], distance[i - width - 1] + 1);
        if (x + 1 < width) distance[i] = Math.min(distance[i], distance[i - width + 1] + 1);
      }
    }
  for (let y = height - 1; y >= 0; y--)
    for (let x = width - 1; x >= 0; x--) {
      const i = y * width + x;
      if (x + 1 < width) distance[i] = Math.min(distance[i], distance[i + 1] + 1);
      if (y + 1 < height) {
        distance[i] = Math.min(distance[i], distance[i + width] + 1);
        if (x) distance[i] = Math.min(distance[i], distance[i + width - 1] + 1);
        if (x + 1 < width) distance[i] = Math.min(distance[i], distance[i + width + 1] + 1);
      }
      if (distance[i] > 8) pixels[i * 4 + 3] = 0;
    }
  return { left, top, width: right - left + 1, height: bottom - top + 1 };
}
