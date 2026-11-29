import { describe, expect, it } from 'vitest';
import { computeSnap } from '../snapping';
import type { SelectionBounds } from '../groupTransformMath';

function bounds(minX: number, minY: number, maxX: number, maxY: number): SelectionBounds {
  return { min: { x: minX, y: minY }, max: { x: maxX, y: maxY }, pivot: { x: (minX + maxX) / 2, y: (minY + maxY) / 2 } };
}

describe('computeSnap', () => {
  it('snaps a left edge to a nearby candidate left edge within threshold', () => {
    const moving = bounds(103, 0, 123, 20); // left edge at 103
    const candidate = bounds(100, 0, 120, 20); // left edge at 100
    const result = computeSnap(moving, [candidate], 6);
    expect(result.delta.x).toBeCloseTo(-3);
    expect(result.guides).toContainEqual({ axis: 'x', value: 100 });
  });

  it('snaps centers together', () => {
    const moving = bounds(48, 0, 68, 20); // center x = 58
    const candidate = bounds(0, 0, 120, 20); // center x = 60
    const result = computeSnap(moving, [candidate], 6);
    expect(result.delta.x).toBeCloseTo(2);
    expect(result.guides).toContainEqual({ axis: 'x', value: 60 });
  });

  it('does not snap when nothing is within threshold', () => {
    const moving = bounds(0, 0, 20, 20);
    const candidate = bounds(1000, 1000, 1020, 1020);
    const result = computeSnap(moving, [candidate], 6);
    expect(result.delta).toEqual({ x: 0, y: 0 });
    expect(result.guides).toEqual([]);
  });

  it('snaps x and y independently', () => {
    const moving = bounds(4, 96, 24, 116); // left=4 (near candidate left=0), top=96 (near candidate top=100)
    const candidate = bounds(0, 100, 20, 120);
    const result = computeSnap(moving, [candidate], 6);
    expect(result.delta.x).toBeCloseTo(-4);
    expect(result.delta.y).toBeCloseTo(4);
  });
});

describe('computeSnap frame (page bounds)', () => {
  const page = bounds(0, 0, 500, 700);

  it('snaps like to like: centre to page centre, edge to page edge', () => {
    expect(computeSnap(bounds(147, 300, 347, 400), [], 6, page).delta.x).toBeCloseTo(3); // centre 247 → 250
    expect(computeSnap(bounds(-4, 300, 96, 400), [], 6, page).delta.x).toBeCloseTo(4); // left -4 → 0
  });

  it('does not snap an edge to the page centre or the centre to a page edge', () => {
    // left edge 248 is 2 from page centre 250; centre 2 is 2 from page left 0
    expect(computeSnap(bounds(248, 300, 348, 400), [], 6, page).guides.filter((g) => g.axis === 'x')).toEqual([]);
    expect(computeSnap(bounds(-48, 300, 52, 400), [], 6, page).guides.filter((g) => g.axis === 'x')).toEqual([]);
  });
});
