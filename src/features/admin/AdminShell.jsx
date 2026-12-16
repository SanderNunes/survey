import React, { useEffect, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import AdminPage from '@/pages/admin';
import LuandaWorkspace from '@/pages/admin/LuandaWorkspace';
import { LUANDA_SURVEYS_ENABLED } from '@/surveys/flags';
import WorkspaceSelector from './WorkspaceSelector';
import { buildRegistry, resolveRoute, toSearch } from './workspaceRegistry';

/**
 * Workspace navigation for the admin panel. Provides only the selector and the
 * active workspace: the Africell/PCX header comes from MainLayout and the
 * pre-launch page keeps its own header, tabs and content untouched.
 * Rendered inside AdminRoute (owner check); not a security boundary.
 */
export default function AdminShell({ luandaEnabled = LUANDA_SURVEYS_ENABLED }) {
  const registry = useMemo(() => buildRegistry({ luandaEnabled }), [luandaEnabled]);
  const [params, setParams] = useSearchParams();
  const route = resolveRoute(params, registry);

  useEffect(() => {
    if (route.replace) setParams(new URLSearchParams(toSearch(route.ws, route.view, registry).slice(1)), { replace: true });
  }, [route.replace, route.ws, route.view, registry, setParams]);

  // Only one survey: exactly the previous admin page, no selector.
  if (registry.length === 1) return <AdminPage />;

  const setView = (view) => setParams(new URLSearchParams(toSearch(route.ws, view, registry).slice(1)));

  return (
    <div className="bg-gray-50">
      <div className="max-w-7xl mx-auto px-3 sm:px-4 pt-3 sm:pt-4">
        <WorkspaceSelector registry={registry} active={route.ws} />
      </div>
      {route.ws === 'luanda'
        ? <LuandaWorkspace view={route.view} onViewChange={setView} />
        : <div className="[&>div]:min-h-0"><AdminPage /></div>}
    </div>
  );
}
