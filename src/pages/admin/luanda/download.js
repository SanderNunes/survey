import { workbookBytes } from '@/surveys/admin/insights/exportSheets';

/** Builds the workbook in memory and hands it to the browser. Nothing is uploaded. */
export function downloadWorkbook(sheets, filename) {
  const url = URL.createObjectURL(new Blob([workbookBytes(sheets)], { type: 'application/octet-stream' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export const stamp = () => new Date().toISOString().slice(0, 10);
