import { definitionSheet, workbookBytes } from '@/surveys/admin/insights/exportSheets';

const triggerDownload = (blob, filename) => {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

/** Draws the chart's SVG (plus a title line) on a white canvas and downloads a PNG. Local only. */
export async function exportPng(container, { title, filename, scale = 2 }) {
  const svg = container?.querySelector('svg');
  if (!svg) return false;
  const box = svg.getBoundingClientRect();
  const w = Math.max(1, Math.round(box.width || Number(svg.getAttribute('width')) || 600));
  const h = Math.max(1, Math.round(box.height || Number(svg.getAttribute('height')) || 300));
  const clone = svg.cloneNode(true);
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('width', w); clone.setAttribute('height', h);
  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(clone)], { type: 'image/svg+xml;charset=utf-8' }));
  try {
    const img = await new Promise((resolve, reject) => { const i = new Image(); i.onload = () => resolve(i); i.onerror = reject; i.src = url; });
    const pad = 28;
    const canvas = document.createElement('canvas');
    canvas.width = w * scale; canvas.height = (h + pad) * scale;
    const ctx = canvas.getContext('2d');
    ctx.scale(scale, scale);
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, w, h + pad);
    ctx.fillStyle = '#191919'; ctx.font = '600 14px sans-serif'; ctx.fillText(title, 8, 18);
    ctx.drawImage(img, 0, pad);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (!blob) return false;
    triggerDownload(blob, filename);
    return true;
  } finally { URL.revokeObjectURL(url); }
}

/** Excel from the same rows as the accessible table, with the definition sheet (base, filters, time). */
export function exportExcel({ title, columns, rows, base, answered, missing, filters, filename }) {
  const pairs = [['Gráfico', title]];
  if (base !== undefined) pairs.push(['Elegíveis (base)', base], ['Respondentes', answered], ['Sem resposta / não aplicável', missing]);
  const bytes = workbookBytes([{ name: 'Dados', rows: [columns, ...rows] }, definitionSheet(pairs, { filters })]);
  triggerDownload(new Blob([bytes], { type: 'application/octet-stream' }), filename);
}
