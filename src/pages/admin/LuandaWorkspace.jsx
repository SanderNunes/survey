import React from 'react';
import { useTranslation } from 'react-i18next';
import { ClipboardList } from 'lucide-react';
import LuandaTab from './LuandaTab';

/** Luanda workspace page: same header pattern as the pre-launch admin page. */
export default function LuandaWorkspace({ view, onViewChange }) {
  const { t, i18n } = useTranslation();
  const localeTag = { pt: 'pt-PT', en: 'en-GB', fr: 'fr-FR' }[i18n.language?.slice(0, 2)] ?? 'pt-PT';
  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-4 py-4 sm:py-8 space-y-4 sm:space-y-6">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center flex-shrink-0">
          <ClipboardList className="w-5 h-5 text-primary" aria-hidden="true" />
        </div>
        <div>
          <h1 className="text-lg sm:text-xl font-bold text-gray-900">{t('luanda.admin.title')}</h1>
          <p className="text-xs text-gray-400 mt-0.5 hidden sm:block">
            {t('luanda.admin.subtitle', { date: new Date().toLocaleDateString(localeTag, { month: 'long', day: 'numeric', year: 'numeric' }) })}
          </p>
        </div>
      </div>
      <LuandaTab view={view} onViewChange={onViewChange} />
    </div>
  );
}
