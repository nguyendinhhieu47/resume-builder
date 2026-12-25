/** Saves a file the browser has made, as if it were a link to one. */
export function downloadFile(file: Blob, name: string): void {
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Not at once: some browsers read the file only after the click.
  window.setTimeout(() => URL.revokeObjectURL(url), 5000);
}
