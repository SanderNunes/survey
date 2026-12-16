import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';

/** Free-text field for the "Outro (especificar)" option. Keeps raw text locally so spaces can be typed. */
export default function OtherInput({ value, onChange }) {
  const { t } = useTranslation();
  const [text, setText] = useState(value || '');
  return (
    <input
      type="text"
      autoFocus
      placeholder={t('luanda.wizard.specify')}
      value={text}
      onChange={(e) => { setText(e.target.value); onChange(e.target.value); }}
      className="w-full p-3 sm:p-4 border-2 border-gray-300 rounded-lg focus:border-primary focus:outline-none text-base text-black"
    />
  );
}
