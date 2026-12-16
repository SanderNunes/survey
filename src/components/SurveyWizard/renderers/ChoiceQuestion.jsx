import React from 'react';
import { useTranslation } from 'react-i18next';
import OtherInput from './OtherInput';

const RADIO_LIMIT = 6;

/** Single choice: radio cards for short lists, a select for long ones. */
export default function ChoiceQuestion({ question, onChange, onOtherChange }) {
  const { t } = useTranslation();
  const { options, value } = question;

  return (
    <div className="space-y-4">
      {options.length <= RADIO_LIMIT ? (
        <div className="space-y-2" role="radiogroup" aria-label={question.label}>
          {options.map((opt) => (
            <label
              key={opt.code}
              className={`flex items-center cursor-pointer p-3 sm:p-4 border-2 rounded-lg transition-colors ${
                value === opt.code ? 'border-primary bg-blue-50' : 'border-gray-200 hover:bg-gray-50'
              }`}
            >
              <input
                type="radio"
                name={question.id}
                value={opt.code}
                checked={value === opt.code}
                onChange={() => onChange(opt.code)}
                className="mr-3 scale-125 accent-primary"
              />
              <span className="text-base sm:text-lg text-black">{opt.label}</span>
            </label>
          ))}
        </div>
      ) : (
        <select
          value={value ?? ''}
          onChange={(e) => onChange(e.target.value === '' ? undefined : e.target.value)}
          className="w-full p-3 sm:p-4 border-2 border-gray-300 rounded-lg focus:border-primary focus:outline-none text-base text-black"
        >
          <option value="">{t('luanda.wizard.select')}</option>
          {options.map((opt) => <option key={opt.code} value={opt.code}>{opt.label}</option>)}
        </select>
      )}
      {question.other && value === 'OTHER' && (
        <OtherInput key={question.id} value={question.otherText} onChange={onOtherChange} />
      )}
    </div>
  );
}
