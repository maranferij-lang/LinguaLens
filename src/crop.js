// Geometry of the object sticker. The scanner cuts the photo and the sticker draws the mask,
// so both must use the same rectangle: two separate formulas used to disagree
// and the outline ended up next to the object.

const PAD = 0.06; // a bit of air so that the mask does not cut off the edge
const PHOTO_RATIO = 3 / 4; // a vertical iPhone photo

// box = [y1, x1, y2, x2] in 0-1000. Returns a square { left, top, side } in pixels.
export function cropSquare(width, height, box) {
  const [y1, x1, y2, x2] = box.map((v) => Math.max(0, Math.min(1000, v)) / 1000);
  const w = (x2 - x1 + PAD * 2) * width;
  const h = (y2 - y1 + PAD * 2) * height;
  if (!(w > 0 && h > 0)) return null;
  const side = Math.min(Math.max(w, h), width, height);
  const fit = (center, total) => Math.max(0, Math.min(total - side, center - side / 2));
  return { left: fit(((x1 + x2) / 2) * width, width), top: fit(((y1 + y2) / 2) * height, height), side };
}

// Silhouette [[y, x], ...] in 0-1000 of the whole photo → an SVG path inside the sticker
export function outlinePath(outline, box, size, ratio = PHOTO_RATIO) {
  if (!Array.isArray(outline) || !Array.isArray(box) || box.length !== 4) return null;
  const c = cropSquare(ratio, 1, box);
  if (!c) return null;
  const pts = outline
    .map((p) => [
      (((p[1] / 1000) * ratio - c.left) / c.side) * size,
      ((p[0] / 1000 - c.top) / c.side) * size,
    ])
    // points far out of bounds are a sign of a hallucination
    .filter(([x, y]) => x > -size && x < size * 2 && y > -size && y < size * 2);
  if (pts.length < 6) return null;
  return pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ') + ' Z';
}
