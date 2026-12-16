import React from 'react';
import { useTranslation } from 'react-i18next';
import OtherInput from './OtherInput';

/** Multiple choice. Exclusive options ("Nenhuma") are enforced by the engine. */
export default function MultipleQuestion({ question, onChange, onOtherChange }) {
  const { t } = useTranslation();
  const selected = question.value || [];

  const toggle = (code, checked) => {
    onChange(checked ? [...selected, code] : selected.filter((c) => c !== code));
  };

  return (
    <div className="space-y-4">
      <p className="text-xs sm:text-sm text-gray-500">{t('luanda.wizard.selectMany')}</p>
      <div className="space-y-2">
        {question.options.map((opt) => (
          <label
            key={opt.code}
            className={`flex items-center cursor-pointer p-3 border-2 rounded-lg transition-colors ${
              selected.includes(opt.code) ? 'border-primary bg-blue-50' : 'border-gray-200 hover:bg-gray-50'
            }`}
          >
            <input
              type="checkbox"
              checked={selected.includes(opt.code)}
              onChange={(e) => toggle(opt.code, e.target.checked)}
              className="mr-3 scale-125 accent-primary"
            />
            <span className="text-sm sm:text-base text-black">{opt.label}</span>
            {question.exclusive.includes(opt.code) && (
              <span className="ml-auto pl-2 text-xs text-gray-400">{t('luanda.wizard.exclusiveHint')}</span>
            )}
          </label>
        ))}
      </div>
      {question.other && selected.includes('OTHER') && (
        <OtherInput key={question.id} value={question.otherText} onChange={onOtherChange} />
      )}
    </div>
  );
}
