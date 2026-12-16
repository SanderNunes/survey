// Survey workspaces of the admin panel. Adding a survey = one entry here.
// Presentation/routing metadata only; access control stays in AdminRoute and
// SharePoint permissions (a hidden workspace is not a security boundary).

export const DEFAULT_WORKSPACE = 'prelaunch';

const LUANDA_VIEWS = ['summary', 'records', 'map', 'analysis', 'quality', 'team', 'campaigns'];

/** @param {{luandaEnabled: boolean}} opts */
export function buildRegistry({ luandaEnabled }) {
  return [
    { id: 'prelaunch', labelKey: 'admin.workspaces.prelaunch', views: [], defaultView: null },
    ...(luandaEnabled
      ? [{ id: 'luanda', labelKey: 'admin.workspaces.luanda', views: LUANDA_VIEWS, defaultView: 'summary' }]
      : []),
  ];
}

/**
 * Resolves the workspace and view from the URL. Unknown or disabled workspaces
 * fall back to the default, unknown views to the workspace default; `replace`
 * tells the caller to rewrite the URL (without adding a history entry).
 * Only `ws` and `view` are ever read or written: never filters, ids or answers.
 * @returns {{ws: string, view: string|null, replace: boolean}}
 */
export function resolveRoute(params, registry) {
  const rawWs = params.get('ws');
  const rawView = params.get('view');
  const found = registry.find((w) => w.id === rawWs);
  const ws = found ?? registry.find((w) => w.id === DEFAULT_WORKSPACE);
  let replace = rawWs !== null && !found;
  let view = null;
  if (ws.views.length > 0) {
    view = ws.views.includes(rawView) ? rawView : ws.defaultView;
    if (rawView !== null && rawView !== view) replace = true;
  } else if (rawView !== null) {
    replace = true; // a workspace without views must not carry one
  }
  return { ws: ws.id, view, replace };
}

/** Canonical query string for a workspace/view (default workspace and view are implicit). */
export function toSearch(wsId, view, registry) {
  const ws = registry.find((w) => w.id === wsId);
  const p = new URLSearchParams();
  if (!ws || ws.id === DEFAULT_WORKSPACE) return '';
  p.set('ws', ws.id);
  if (ws.views.length > 0 && view && view !== ws.defaultView) p.set('view', view);
  const s = p.toString();
  return s ? `?${s}` : '';
}
