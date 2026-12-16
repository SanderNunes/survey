import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';

function NumberField({ field, value, onChange }) {
  const [text, setText] = useState(value === undefined ? '' : String(value));
  return (
    <input
      type="text"
      inputMode="numeric"
      placeholder="0"
      value={text}
      onChange={(e) => {
        setText(e.target.value);
        const raw = e.target.value.trim();
        const n = raw === '' ? undefined : Number(raw.replace(',', '.'));
        onChange(Number.isFinite(n) ? n : undefined);
      }}
      aria-label={field.label}
      className="w-full p-3 border-2 border-gray-300 rounded-lg focus:border-primary focus:outline-none text-base text-black"
    />
  );
}

/**
 * One card per operator (the engine repeats this question per operator).
 * `context.siblings` are the sibling operator instances, for the progress hint.
 */
export default function GridQuestion({ question, onChange, context }) {
  const { t } = useTranslation();
  const value = question.value || {};

  const setField = (id, v) => {
    const next = { ...value };
    if (v === undefined) delete next[id];
    else next[id] = v;
    onChange(Object.keys(next).length ? next : undefined);
  };

  const siblings = context?.siblings || [];
  const done = siblings.filter((s) => s.valid).length;

  return (
    <div className="space-y-5">
      {siblings.length > 1 && (
        <p className="text-xs sm:text-sm text-gray-500">
          {t('luanda.grid.progress', { done, total: siblings.length })}
        </p>
      )}
      {question.fields.map((f) => (
        <div key={f.id} className="space-y-2">
          <p className="font-medium text-gray-800">{f.label}</p>
          {f.type === 'NUM' ? (
            <NumberField field={f} value={value[f.id]} onChange={(v) => setField(f.id, v)} />
          ) : (
            <select
              value={value[f.id] ?? ''}
              onChange={(e) => setField(f.id, e.target.value === '' ? undefined : e.target.value)}
              aria-label={f.label}
              className="w-full p-3 sm:p-4 border-2 border-gray-300 rounded-lg focus:border-primary focus:outline-none text-base text-black"
            >
              <option value="">{t('luanda.wizard.select')}</option>
              {f.options.map((o) => <option key={o.code} value={o.code}>{o.label}</option>)}
            </select>
          )}
        </div>
      ))}
    </div>
  );
}
