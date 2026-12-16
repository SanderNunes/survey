import React from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ClipboardList, Database } from 'lucide-react';
import { toSearch } from './workspaceRegistry';

const ICONS = { prelaunch: Database, luanda: ClipboardList };

/** Horizontal, scrollable selector in the visual language of the existing tab switcher. */
export default function WorkspaceSelector({ registry, active }) {
  const { t } = useTranslation();
  return (
    <nav aria-label={t('admin.workspaces.label')} className="max-w-full overflow-x-auto">
      <ul className="inline-flex items-center gap-1 bg-gray-100 rounded-xl p-1 list-none m-0">
        {registry.map((w) => {
          const Icon = ICONS[w.id] ?? Database;
          const isActive = w.id === active;
          return (
            <li key={w.id} className="shrink-0">
              <Link
                to={{ pathname: '.', search: toSearch(w.id, null, registry) }}
                aria-current={isActive ? 'page' : undefined}
                className={`flex items-center gap-2 px-3 sm:px-4 py-2 text-sm font-medium rounded-lg whitespace-nowrap transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                  isActive ? 'bg-white text-gray-800 shadow-sm' : 'text-gray-500 hover:text-gray-700'
                }`}
              >
                <Icon className="w-4 h-4" aria-hidden="true" />
                <span>{t(w.labelKey)}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
