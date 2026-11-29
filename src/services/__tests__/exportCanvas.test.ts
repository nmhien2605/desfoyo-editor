import { Container } from 'pixi.js';
import { describe, expect, it, vi } from 'vitest';
import type { Application } from 'pixi.js';
import { exportCanvas } from '../exportService';

describe('exportCanvas', () => {
  it('re-renders the live app after the extract, so hit-testing uses live transforms again', async () => {
    const order: string[] = [];
    const out = {} as HTMLCanvasElement;
    const app = {
      renderer: { extract: { canvas: vi.fn(() => (order.push('extract'), out)) } },
      render: vi.fn(() => order.push('render')),
    } as unknown as Application;
    expect(await exportCanvas(app, new Container(), { width: 10, height: 10 })).toBe(out);
    expect(order).toEqual(['extract', 'render']);
  });
});
