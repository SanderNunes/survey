import React from 'react';

/** 1–5 scale rendered as stacked radio cards so the label is always readable on a phone. */
export default function LikertQuestion({ question, onChange }) {
  return (
    <div className="space-y-2" role="radiogroup" aria-label={question.label}>
      {question.options.map((opt) => (
        <label
          key={opt.code}
          className={`flex items-center cursor-pointer p-3 sm:p-4 border-2 rounded-lg transition-colors ${
            question.value === opt.code ? 'border-primary bg-blue-50' : 'border-gray-200 hover:bg-gray-50'
          }`}
        >
          <input
            type="radio"
            name={question.id}
            value={opt.code}
            checked={question.value === opt.code}
            onChange={() => onChange(opt.code)}
            className="mr-3 scale-125 accent-primary"
          />
          <span className="text-base sm:text-lg text-black">{opt.label}</span>
        </label>
      ))}
    </div>
  );
}
