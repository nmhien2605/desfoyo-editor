import { Application, Container, type BindGroup } from 'pixi.js';
import type { Document, Page } from '../schema';
import { SceneReconciler } from '../render/SceneReconciler';
import { backgroundAlpha, backgroundColor } from '../render/backgroundColor';
import { exportPng, exportSvg } from './exportService';

// Renders a Page to an image without mounting <Editor> — for generating
// thumbnails/previews from a saved Document (e.g. a product list or 3D
// texture) without a live, interactive editor instance. Browser-only: Pixi's
// Application still needs a browser canvas/WebGL context, so this must run
// in a real tab (a hidden one is fine), not Node.
//
// Builds the same Application + SceneReconciler pair CanvasHost.tsx mounts
// for the interactive editor, minus everything interaction-only (drag,
// pan/zoom, marquee, the grid overlay) — a static render, nothing here needs
// to respond to input. Callers must have already registered/loaded any fonts
// the page's text nodes use (registerFont/loadFont from '../text/fontService',
// one loadFont(family, node.font) per weight/style in use) — mount() below is
// synchronous and won't wait for a font that isn't ready yet.
// Application resolution stays at 1 — exportPng/exportSvg take `scale` as an
// explicit, separate parameter (see exportService.ts), so the app's own
// backing-store resolution shouldn't also scale the result.
//
// ONE Application (one WebGL context) is shared by every call. A new one per
// call leaked contexts on iOS WebKit (it counts a destroyed context until GC):
// past ~16 it evicted a live editor canvas's context, which never came back
// (tool3-5). Calls are serialised so they never share the stage at once.
let shared: Promise<Application> | null = null;
let queue: Promise<unknown> = Promise.resolve();

function sharedApp(): Promise<Application> {
  if (shared) return shared;
  const created = (async () => {
    const app = new Application();
    // Transparent-capable at init; the real alpha is set per page (see backgroundAlpha).
    // autoStart off: nothing animates, extract renders the target itself.
    await app.init({ width: 1, height: 1, backgroundAlpha: 0, antialias: true, autoStart: false });
    (app.canvas as HTMLCanvasElement).addEventListener('webglcontextlost', () => {
      if (shared !== created) return;
      shared = null; // next call builds a fresh one
      // Queued, so any render still using it finishes (or fails) first.
      queue = queue.then(() => {
        releaseFilterBindGroup(app);
        app.destroy({ removeView: true }); // not destroy(true), see below
      }).catch(() => undefined);
    });
    return app;
  })();
  shared = created;
  created.catch(() => {
    if (shared === created) shared = null;
  });
  return created;
}

function withRenderedPage<T>(page: Page, doc: Document, render: (app: Application, pageContainer: Container, reconciler: SceneReconciler) => Promise<T>): Promise<T> {
  const run = async () => {
    const app = await sharedApp();
    app.renderer.resize(page.size.width, page.size.height);
    app.renderer.background.color = backgroundColor(page.background);
    app.renderer.background.alpha = backgroundAlpha(page.background);
    const pageContainer = new Container();
    app.stage.addChild(pageContainer);
    const reconciler = new SceneReconciler(pageContainer);
    reconciler.mount(page, doc);
    try {
      return await render(app, pageContainer, reconciler);
    } finally {
      reconciler.destroy();
      app.stage.removeChild(pageContainer);
      pageContainer.destroy();
      // Never app.destroy(true) here or anywhere: `true` sets releaseGlobalResources, which destroys
      // Pixi's module-wide Batch pool — including batches still used by the live editor's renderer —
      // so its next render throws null.geometry / null.clear.
    }
  };
  const result = queue.then(run, run);
  queue = result.catch(() => undefined);
  return result;
}

// FilterSystem keeps one BindGroup subscribed to the last filter pass's input
// (and back) texture and its FilterSystem.destroy() never releases it. Those
// are TexturePool textures sized to this renderer's screen, which app.destroy()
// prunes (TexturePool.removeScreen) -> "[BindGroup] ... destroyed while still
// bound" (pixi >= 8.21). Unsubscribe the group first; the renderer is going away.
export function releaseFilterBindGroup(app: Application): void {
  (app.renderer?.filter as unknown as { _globalFilterBindGroup?: BindGroup } | undefined)?._globalFilterBindGroup?.destroy();
}

export function renderPageToPng(page: Page, doc: Document, scale = 1): Promise<Blob> {
  return withRenderedPage(page, doc, (app, pageContainer) => exportPng(app, pageContainer, page.size, scale));
}

export function renderPageToSvg(page: Page, doc: Document): Promise<string> {
  return withRenderedPage(page, doc, (app, _pageContainer, reconciler) => exportSvg(app, page, doc, reconciler));
}
