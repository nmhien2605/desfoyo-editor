// @vitest-environment jsdom
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it } from 'vitest';
import { createEditorStore } from '../../core/store';
import { CanvasProvider, EditorStoreProvider } from '../EditorContext';
import { EditorUIProvider } from '../EditorUIContext';
import { SelectionOverlay } from '../SelectionOverlay';
import type { Document, TextNode } from '../../schema';

const text = (locked: boolean): TextNode => ({
  id: 't',
  type: 'text',
  transform: { x: 50, y: 50, scaleX: 1, scaleY: 1, rotation: 0, originX: 0.5, originY: 0.5 },
  size: { width: 100, height: 20 },
  opacity: 1,
  visible: true,
  locked,
  text: 'hi',
  font: { family: 'Poppins', weight: 400, style: 'normal', size: 16 },
  align: 'left',
  letterSpacing: 0,
  lineHeight: 1.2,
  fill: { type: 'solid', color: '#000000' },
});

function render(locked: boolean) {
  const doc: Document = {
    version: 1,
    id: 'd',
    meta: { title: 'T', createdAt: 0, updatedAt: 0 },
    pages: [{ id: 'p', name: 'P', size: { width: 400, height: 400 }, background: { type: 'color', value: '#fff' }, children: [text(locked)] }],
    assets: {},
  };
  const store = createEditorStore(doc);
  store.getState().select('t');
  const container = document.createElement('div');
  document.body.appendChild(container);
  const canvas = document.createElement('canvas');
  act(() => {
    createRoot(container).render(
      createElement(
        EditorStoreProvider,
        { value: store },
        createElement(
          CanvasProvider,
          { value: { app: null, pageContainer: null, canvas } },
          createElement(EditorUIProvider, null, createElement(SelectionOverlay)),
        ),
      ),
    );
  });
  const box = container.querySelector('.df-sel-box') as HTMLElement;
  act(() => {
    box.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
  });
  return container;
}

describe('selected locked text', () => {
  it('shows a pass-through box with no handles, and double-click does not start text edit', () => {
    const c = render(true);
    expect(c.querySelector('.df-sel-box')?.className).not.toContain('pointer-events-auto');
    expect(c.querySelector('.df-handle')).toBeNull();
    expect(c.querySelector('textarea')).toBeNull();
  });

  it('unlocked text still enters edit on double-click (control)', () => {
    const c = render(false);
    expect(c.querySelector('textarea')).not.toBeNull();
  });
});
