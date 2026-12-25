import { downloadFile } from '@/lib/download-file';

export function downloadCsv(csv: string, fileName: string): void {
  // The mark at the start tells Excel that the file is UTF-8; without it accents break.
  downloadFile(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }), fileName);
}
