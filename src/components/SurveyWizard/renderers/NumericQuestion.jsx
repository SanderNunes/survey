import React, { useState } from 'react';

/** Number input. Keeps the raw text locally; the engine stores the parsed number. */
export default function NumericQuestion({ question, onChange }) {
  const [text, setText] = useState(question.value === undefined ? '' : String(question.value));
  const update = (raw) => {
    setText(raw);
    const trimmed = raw.trim().replace(',', '.');
    const n = trimmed === '' ? undefined : Number(trimmed);
    onChange(Number.isFinite(n) ? n : undefined);
  };
  return (
    <div className="flex items-center gap-3">
      <input
        type="text"
        inputMode={question.inputMode || 'numeric'}
        placeholder={question.placeholder || '0'}
        value={text}
        onChange={(e) => update(e.target.value)}
        className="w-full p-3 sm:p-4 border-2 border-gray-300 rounded-lg focus:border-primary focus:outline-none text-base text-black"
      />
      {question.unit && <span className="text-gray-600 font-medium">{question.unit}</span>}
    </div>
  );
}
