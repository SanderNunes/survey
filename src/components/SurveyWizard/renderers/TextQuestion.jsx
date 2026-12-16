import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';

/** Free text. Keeps the raw text locally; the engine stores the trimmed value. */
export default function TextQuestion({ question, onChange }) {
  const { t } = useTranslation();
  const [text, setText] = useState(question.value ?? '');
  return (
    <input
      type="text"
      inputMode={question.inputMode}
      maxLength={question.maxLength}
      placeholder={question.placeholder || t('luanda.wizard.textPlaceholder')}
      value={text}
      onChange={(e) => { setText(e.target.value); onChange(e.target.value); }}
      className="w-full p-3 sm:p-4 border-2 border-gray-300 rounded-lg focus:border-primary focus:outline-none text-base text-black"
    />
  );
}
