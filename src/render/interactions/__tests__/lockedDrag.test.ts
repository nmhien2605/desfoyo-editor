// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import 'pixi.js/events';
import { Container, EventBoundary, FederatedPointerEvent, Graphics, Rectangle } from 'pixi.js';
import { attachDrag } from '../drag';
import { attachMarquee } from '../marquee';
import { createEditorStore } from '../../../core/store';
import type { Document, ShapeNode } from '../../../schema';

function shape(id: string, x: number, locked = false): ShapeNode {
  return {
    id,
    type: 'shape',
    transform: { x, y: 0, scaleX: 1, scaleY: 1, rotation: 0, originX: 0, originY: 0 },
    size: { width: 100, height: 100 },
    opacity: 1,
    visible: true,
    locked,
    shape: 'rect',
    fill: { type: 'solid', color: '#000000' },
  };
}

function setup(nodes: ShapeNode[]) {
  const doc: Document = {
    version: 1,
    id: 'd',
    meta: { title: 'T', createdAt: 0, updatedAt: 0 },
    pages: [{ id: 'p', name: 'P', size: { width: 400, height: 400 }, background: { type: 'color', value: '#fff' }, children: nodes }],
    assets: {},
  };
  const store = createEditorStore(doc);
  const stage = new Container();
  stage.eventMode = 'static';
  stage.hitArea = new Rectangle(0, 0, 400, 400); // like CanvasHost: empty canvas hits the stage
  const page = new Container();
  stage.addChild(page);
  attachMarquee(stage, page, store);
  const objs = nodes.map((node) => {
    const obj = new Graphics().rect(0, 0, 100, 100).fill(0x000000);
    obj.label = node.id;
    obj.position.set(node.transform.x, 0);
    page.addChild(obj);
    attachDrag(obj, node, store, stage, page);
    return obj;
  });
  return { store, stage, objs };
}

// Minimal stand-in for what Pixi hands the listeners.
const ev = (x: number, shiftKey = false) =>
  ({ shiftKey, pointerId: 1, stopPropagation() {}, getLocalPosition: () => ({ x, y: 0 }) }) as unknown as FederatedPointerEvent;

// Through Pixi's real dispatch (so stopPropagation keeps the stage's marquee out), then a drag.
function pressDrag(stage: Container, target: Container, from: number, to: number) {
  const boundary = new EventBoundary(stage);
  const e = new FederatedPointerEvent(boundary);
  Object.assign(e, { type: 'pointerdown', pointerId: 1, target, shiftKey: false });
  e.global.set(from, 50);
  e.getLocalPosition = () => ({ x: from, y: 0 }) as never;
  boundary.dispatchEvent(e, 'pointerdown');
  stage.emit('pointermove', ev(to));
  stage.emit('pointerup', ev(to));
}

describe('locked nodes on the canvas', () => {
  it('a locked node is hit-tested like any other, so the topmost one is picked', () => {
    const { stage } = setup([shape('under', 0), shape('top', 0, true)]);
    expect(new EventBoundary(stage).hitTest(50, 50)?.label).toBe('top');
  });

  it('a tap on a locked node single-selects it, shift-tap included', () => {
    const { store, objs } = setup([shape('a', 0), shape('b', 200, true)]);
    store.getState().select('a');
    objs[1].emit('pointerdown', ev(210, true));
    expect([...store.getState().selectedNodeIds]).toEqual(['b']);
    store.getState().select('a');
    objs[1].emit('pointerdown', ev(210));
    expect([...store.getState().selectedNodeIds]).toEqual(['b']);
  });

  it('dragging a locked node moves nothing and starts no marquee or gesture', () => {
    const { store, stage, objs } = setup([shape('a', 0, true)]);
    const camera = store.getState().camera;
    pressDrag(stage, objs[0], 10, 80);
    expect(store.getState().camera).toBe(camera);
    expect(store.getState().document.pages[0].children[0].transform.x).toBe(0);
    expect([...store.getState().selectedNodeIds]).toEqual(['a']);
    expect(store.getState().marqueeRect).toBeNull();
    expect(store.getState().past).toHaveLength(0);
  });

  it('reads the lock live: locking after mount stops the drag, unlocking restores it', () => {
    const { store, stage, objs } = setup([shape('a', 0)]);
    store.getState().dispatch({ type: 'UpdateProps', pageId: 'p', nodeId: 'a', patch: { locked: true } });
    pressDrag(stage, objs[0], 10, 40);
    expect(store.getState().document.pages[0].children[0].transform.x).toBe(0);
    store.getState().dispatch({ type: 'UpdateProps', pageId: 'p', nodeId: 'a', patch: { locked: false } });
    pressDrag(stage, objs[0], 10, 40);
    expect(store.getState().document.pages[0].children[0].transform.x).toBe(30);
  });

  it('dragging a multi-selection moves only the unlocked members', () => {
    const { store, stage, objs } = setup([shape('a', 0), shape('b', 200, true)]);
    store.getState().select('a');
    store.getState().select('b', 'toggle');
    objs[0].emit('pointerdown', ev(10));
    stage.emit('pointermove', ev(40));
    stage.emit('pointerup', ev(40));
    const [a, b] = store.getState().document.pages[0].children;
    expect(a.transform.x).toBe(30);
    expect(b.transform.x).toBe(200);
  });
});
