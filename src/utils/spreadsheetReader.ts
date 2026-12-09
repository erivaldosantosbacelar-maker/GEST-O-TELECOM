import * as XLSX from 'xlsx';

function decodeCsvText(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const utf8 = new TextDecoder('utf-8', { fatal: false }).decode(bytes);
  const text = utf8.includes('\uFFFD')
    ? new TextDecoder('windows-1252', { fatal: false }).decode(bytes)
    : utf8;
  return text.replace(/^\uFEFF/, '');
}

function isExcelDateFormat(fmt: string): boolean {
  if (!fmt) return false;
  const ssf = (XLSX as unknown as { SSF?: { is_date?: (f: string) => boolean } }).SSF;
  if (ssf?.is_date) return ssf.is_date(fmt);
  const cleaned = fmt
    .replace(/"[^"]*"/g, '')
    .replace(/\[[^\]]*\]/g, '')
    .replace(/\\./g, '');
  return /[ymd]/i.test(cleaned);
}

function excelSerialToIsoDate(serial: number): string {
  const ssf = (
    XLSX as unknown as {
      SSF?: { parse_date_code?: (v: number) => { y: number; m: number; d: number } | null };
    }
  ).SSF;
  if (ssf?.parse_date_code) {
    const parsed = ssf.parse_date_code(serial);
    if (parsed && parsed.y && parsed.m && parsed.d) {
      return `${String(parsed.y).padStart(4, '0')}-${String(parsed.m).padStart(2, '0')}-${String(parsed.d).padStart(2, '0')}`;
    }
  }
  const wholeDays = Math.floor(serial);
  const offset = wholeDays >= 60 ? 25569 : 25568;
  const d = new Date((wholeDays - offset) * 86400000);
  if (!Number.isNaN(d.getTime())) {
    return d.toISOString().slice(0, 10);
  }
  return '';
}

function extractExactCellValue(cell: XLSX.CellObject | undefined): string {
  if (!cell || cell.v === undefined || cell.v === null) return '';

  if (cell.t === 's') {
    return String(cell.v).trim();
  }

  if (cell.t === 'b') {
    return cell.v ? 'true' : 'false';
  }

  if (cell.t === 'n') {
    const fmt = typeof cell.z === 'string' ? cell.z : '';
    const formatted = typeof cell.w === 'string' ? cell.w.trim() : '';

    // Excel date cells (serial number + date format) -> exact YYYY-MM-DD without UTC shift
    if (isExcelDateFormat(fmt) && typeof cell.v === 'number') {
      const iso = excelSerialToIsoDate(cell.v);
      if (iso) return iso;
    }

    // Preserve formatted leading-zero strings like "001042" while avoiding scientific notation (7.89E+12)
    if (formatted && !/[eE][+-]?\d+/.test(formatted)) {
      return formatted;
    }

    return String(cell.v).trim();
  }

  if (cell.t === 'd' && cell.v instanceof Date && !Number.isNaN(cell.v.getTime())) {
    const y = cell.v.getFullYear();
    const m = String(cell.v.getMonth() + 1).padStart(2, '0');
    const d = String(cell.v.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  return String(cell.w ?? cell.v ?? '').trim();
}

function extractSheetRowsExact(sheet: XLSX.WorkSheet): Record<string, string>[] {
  const ref = sheet['!ref'];
  if (!ref) return [];
  const range = XLSX.utils.decode_range(ref);
  if (range.e.r <= range.s.r) return [];

  const headers: string[] = [];
  const usedHeaderNames = new Map<string, number>();
  for (let c = range.s.c; c <= range.e.c; c++) {
    const addr = XLSX.utils.encode_cell({ r: range.s.r, c });
    const rawHeader = extractExactCellValue(sheet[addr] as XLSX.CellObject | undefined) || `Coluna_${c + 1}`;
    const count = usedHeaderNames.get(rawHeader) ?? 0;
    usedHeaderNames.set(rawHeader, count + 1);
    headers.push(count === 0 ? rawHeader : `${rawHeader}_${count + 1}`);
  }

  const rows: Record<string, string>[] = [];
  for (let r = range.s.r + 1; r <= range.e.r; r++) {
    const record: Record<string, string> = {};
    let hasValue = false;
    for (let c = range.s.c; c <= range.e.c; c++) {
      const addr = XLSX.utils.encode_cell({ r, c });
      const val = extractExactCellValue(sheet[addr] as XLSX.CellObject | undefined);
      if (val !== '') hasValue = true;
      record[headers[c - range.s.c]] = val;
    }
    if (hasValue) {
      rows.push(record);
    }
  }
  return rows;
}

function detectCsvDelimiter(csvText: string): string | undefined {
  const firstLine =
    csvText
      .split(/\r?\n/)
      .find((line) => line.trim().length > 0) ?? '';
  if (!firstLine) return undefined;
  const semiCount = (firstLine.match(/;/g) ?? []).length;
  const commaCount = (firstLine.match(/,/g) ?? []).length;
  const tabCount = (firstLine.match(/\t/g) ?? []).length;
  if (tabCount > 0 && tabCount >= semiCount && tabCount >= commaCount) return '\t';
  if (semiCount > 0 && semiCount >= commaCount) return ';';
  return undefined;
}

/**
 * Parses .csv, .xlsx, or .xls while preserving exact original string values
 * (such as leading zeros in matrículas/EANs and original dates).
 */
export function parseSpreadsheetBufferExact(
  buffer: ArrayBuffer,
  fileName: string
): Record<string, string>[] {
  const lower = fileName.toLowerCase();
  let workbook: XLSX.WorkBook;

  if (lower.endsWith('.csv') || lower.endsWith('.txt')) {
    const csvText = decodeCsvText(buffer);
    const fs = detectCsvDelimiter(csvText);
    workbook = XLSX.read(csvText, {
      type: 'string',
      raw: true,
      ...(fs ? { FS: fs } : {}),
    });
  } else {
    workbook = XLSX.read(new Uint8Array(buffer), {
      type: 'array',
      cellNF: true,
      cellDates: false,
    });
  }

  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) return [];
  const firstSheet = workbook.Sheets[firstSheetName];
  if (!firstSheet) return [];
  return extractSheetRowsExact(firstSheet);
}
