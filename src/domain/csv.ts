/**
 * CSV writer for spreadsheet apps. Cells that a spreadsheet would treat as a
 * formula (starting with = + - @ or a control character) are prefixed with an
 * apostrophe so a customer name can never run as a formula.
 */
export function csvCell(value: string | number): string {
  let text = String(value);
  if (typeof value === 'string' && /^[=+\-@\t\r]/u.test(text)) text = `'${text}`;
  return /[",\r\n]/u.test(text) ? `"${text.replace(/"/gu, '""')}"` : text;
}

export function toCsv(rows: readonly (readonly (string | number)[])[]): string {
  // Byte order mark so Excel opens UTF-8 (Hindi, Kannada names) correctly.
  return `\uFEFF${rows.map((row) => row.map(csvCell).join(',')).join('\r\n')}\r\n`;
}
