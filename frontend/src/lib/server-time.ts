/** The server's clock when it answered, in whole seconds; null when the answer does not say. */
export function serverTime(response: Response): Date | null {
  const date = new Date(response.headers.get('Date') ?? '');
  return Number.isNaN(date.getTime()) ? null : date;
}
