import { useEffect } from 'react';
import { useRouteError } from 'react-router-dom';
import i18n from '@/i18n';

export default function RouteError() {
  const error = useRouteError();

  useEffect(() => {
    console.error('Route error caught:', error);
  }, [error]);

  return (
    <div className="flex flex-col items-center justify-center w-screen h-screen bg-gray-50 text-center px-6">
      <div className="bg-white rounded-2xl shadow-lg p-8 max-w-md w-full">
        <div className="flex items-center justify-center w-14 h-14 bg-red-100 rounded-full mx-auto mb-4">
          <svg className="w-7 h-7 text-red-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
          </svg>
        </div>
        <h1 className="text-lg font-semibold text-gray-800 mb-2">{i18n.t('errorBoundary.title')}</h1>
        <p className="text-sm text-gray-500 mb-6">{i18n.t('errorBoundary.body')}</p>
        <button
          onClick={() => window.location.reload()}
          className="px-5 py-2 bg-blue-600 text-white text-sm font-medium rounded-lg hover:bg-blue-700 transition-colors"
        >
          {i18n.t('errorBoundary.reload')}
        </button>
      </div>
    </div>
  );
}
