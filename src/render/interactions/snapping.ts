import type { SelectionBounds } from './groupTransformMath';

// A guide line: 'x' means a vertical line at world x = value (a snapped
// x-position match); 'y' means a horizontal line at world y = value.
export interface SnapGuide {
  axis: 'x' | 'y';
  value: number;
}

export interface SnapResult {
  delta: { x: number; y: number };
  guides: SnapGuide[];
}

function linesX(b: SelectionBounds): number[] {
  return [b.min.x, b.pivot.x, b.max.x];
}
function linesY(b: SelectionBounds): number[] {
  return [b.min.y, b.pivot.y, b.max.y];
}

// Snaps the moving selection's own three lines per axis (min/center/max) to
// the nearest candidate line within `threshold`, independently per axis.
// Candidates are sibling nodes' bboxes (any line to any line). The page
// (`frame`) only snaps like to like (edge to edge, centre to centre): its
// edge-to-centre pairs added a sticky spot every few dozen px of a drag (tool3-7).
export function computeSnap(
  movingBounds: SelectionBounds,
  candidateBounds: SelectionBounds[],
  threshold: number,
  frame?: SelectionBounds,
): SnapResult {
  const snapAxis = (lines: (b: SelectionBounds) => number[]): { offset: number; guide: number } | null => {
    const moving = lines(movingBounds);
    const pairs: [number, number][] = candidateBounds.flatMap((c) => moving.flatMap((m) => lines(c).map((l): [number, number] => [m, l])));
    if (frame) lines(frame).forEach((l, i) => pairs.push([moving[i], l]));
    let best: { offset: number; guide: number; dist: number } | null = null;
    for (const [m, candidate] of pairs) {
      const dist = Math.abs(candidate - m);
      if (dist <= threshold && (!best || dist < best.dist)) {
        best = { offset: candidate - m, guide: candidate, dist };
      }
    }
    return best ? { offset: best.offset, guide: best.guide } : null;
  };

  const guides: SnapGuide[] = [];
  const snapX = snapAxis(linesX);
  const snapY = snapAxis(linesY);
  if (snapX) guides.push({ axis: 'x', value: snapX.guide });
  if (snapY) guides.push({ axis: 'y', value: snapY.guide });

  return { delta: { x: snapX?.offset ?? 0, y: snapY?.offset ?? 0 }, guides };
}
