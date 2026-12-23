export function getDamascusDateStamp(date = new Date()): string {
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Damascus',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(date);
    const y = parts.find((p) => p.type === 'year')?.value;
    const m = parts.find((p) => p.type === 'month')?.value;
    const d = parts.find((p) => p.type === 'day')?.value;
    if (y && m && d) return `${y}-${m}-${d}`;
  } catch {
    // Fallback to UTC YYYY-MM-DD
  }
  return date.toISOString().slice(0, 10);
}

/**
 * Neutralizes spreadsheet formula injection (=, +, -, @, tab, CR)
 * and safely escapes quotes/newlines for Excel and Google Sheets.
 */
export function csvSafeCell(value: string | number | boolean | null | undefined): string {
  const raw = String(value ?? '');
  const trimmed = raw.replace(/\r?\n/g, ' ');
  const neutralized = /^[=+\-@\t\r]/.test(trimmed) ? `'${trimmed}` : trimmed;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

/**
 * Generates and downloads an Arabic-safe CSV file encoded with UTF-8 BOM (\uFEFF)
 * and CRLF line endings for seamless opening in Microsoft Excel and Google Sheets.
 */
export function downloadCsvUtf8Bom(
  filename: string,
  headers: string[],
  rows: Array<Array<string | number | boolean | null | undefined>>
): number {
  const csvContent =
    '\uFEFF' +
    [
      headers.map(csvSafeCell).join(','),
      ...rows.map((row) => row.map(csvSafeCell).join(',')),
    ].join('\r\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename.endsWith('.csv') ? filename : `${filename}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
  return rows.length;
}
