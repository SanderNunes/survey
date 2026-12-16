import React, { useState } from 'react';
import { Upload } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { parseExportFile } from '@/surveys/quality/importExport';
import QualityDashboard from './QualityDashboard';

/**
 * Supervisor quality review over a SharePoint export file. The file is read in
 * the browser and kept in memory only: nothing is uploaded or stored, and the
 * page grants no access beyond what the loaded file already contains.
 * Flags are prompts for a person to look, never automatic rejections.
 */
export default function QualityReview() {
  const { t } = useTranslation();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);

  const onFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    try {
      const isJson = /\.json$/i.test(file.name);
      const content = isJson ? await file.text() : await file.arrayBuffer();
      setData({ ...parseExportFile(content, { name: file.name }), fileName: file.name });
    } catch {
      setData(null);
      setError(t('luanda.quality.readError'));
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-blue-100 py-6 px-3">
      <div className="max-w-4xl mx-auto space-y-4">
        <h1 className="text-xl sm:text-2xl font-bold text-gray-800">{t('luanda.quality.title')}</h1>
        <p className="text-sm text-gray-600 bg-white/70 border border-gray-200 rounded-lg p-3">{t('luanda.quality.intro')}</p>

        <label className="inline-flex items-center px-5 py-3 bg-primary text-white rounded-lg cursor-pointer hover:bg-primaryDark">
          <Upload className="w-4 h-4 mr-2" />{t('luanda.quality.chooseFile')}
          <input type="file" accept=".xlsx,.xls,.csv,.json" onChange={onFile} className="hidden" />
        </label>
        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}

        {data && <QualityDashboard data={data} sourceName={data.fileName} />}
      </div>
    </div>
  );
}
