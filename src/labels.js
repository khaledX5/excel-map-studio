const GAP = 3;

const overlaps = (a, b) =>
  Math.abs(a.x - b.x) * 2 < a.width + b.width + GAP * 2 && Math.abs(a.y - b.y) * 2 < a.height + b.height + GAP;

/** Keeps the most important labels and leaves out the ones that would cover them. Boxes are { x, y, width, height, rank }, centred on x and y. */
export function pickLabels(boxes) {
  return [...boxes].sort((a, b) => b.rank - a.rank).reduce((kept, box) => {
    if (!kept.some((other) => overlaps(box, other))) kept.push(box);
    return kept;
  }, []);
}
