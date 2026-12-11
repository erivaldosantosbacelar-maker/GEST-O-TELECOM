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

function excelSerialToIsoDate(serial: number, fmt = ''): string {
  const frac = serial - Math.floor(serial);
  const hasTime = frac > 0.0001 || /[hs]/i.test(fmt.replace(/"[^"]*"/g, ''));

  const ssf = (
    XLSX as unknown as {
      SSF?: {
        parse_date_code?: (
          v: number
        ) => { y: number; m: number; d: number; H?: number; M?: number; S?: number } | null;
      };
    }
  ).SSF;
  if (ssf?.parse_date_code) {
    const parsed = ssf.parse_date_code(serial);
    if (parsed && parsed.y && parsed.m && parsed.d) {
      const base = `${String(parsed.y).padStart(4, '0')}-${String(parsed.m).padStart(2, '0')}-${String(parsed.d).padStart(2, '0')}`;
      if (hasTime && (parsed.H || parsed.M || parsed.S)) {
        const hh = String(parsed.H ?? 0).padStart(2, '0');
        const mm = String(parsed.M ?? 0).padStart(2, '0');
        const ss = String(parsed.S ?? 0).padStart(2, '0');
        return `${base}T${hh}:${mm}:${ss}`;
      }
      return base;
    }
  }
  const wholeDays = Math.floor(serial);
  const offset = wholeDays >= 60 ? 25569 : 25568;
  const d = new Date((wholeDays - offset) * 86400000);
  if (!Number.isNaN(d.getTime())) {
    const base = d.toISOString().slice(0, 10);
    if (hasTime) {
      const totalSec = Math.round(frac * 86400);
      const hh = String(Math.floor(totalSec / 3600) % 24).padStart(2, '0');
      const mm = String(Math.floor((totalSec % 3600) / 60)).padStart(2, '0');
      const ss = String(totalSec % 60).padStart(2, '0');
      return `${base}T${hh}:${mm}:${ss}`;
    }
    return base;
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

    // Excel date cells (serial number + date format) -> exact YYYY-MM-DD (or YYYY-MM-DDTHH:mm:ss) without UTC shift
    if (isExcelDateFormat(fmt) && typeof cell.v === 'number') {
      const iso = excelSerialToIsoDate(cell.v, fmt);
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
    const hh = cell.v.getHours();
    const mm = cell.v.getMinutes();
    if (hh !== 0 || mm !== 0) {
      return `${y}-${m}-${d}T${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:00`;
    }
    return `${y}-${m}-${d}`;
  }

  return String(cell.w ?? cell.v ?? '').trim();
}

const KNOWN_HEADER_HINTS = new Set([
  'id',
  'sku',
  'codigo',
  'cod',
  'codigobarras',
  'codigodebarras',
  'ean',
  'nome',
  'descricao',
  'material',
  'produto',
  'categoria',
  'grupo',
  'unidade',
  'un',
  'und',
  'estoque',
  'saldo',
  'quantidade',
  'qtd',
  'minimo',
  'preco',
  'valor',
  'local',
  'lote',
  'validade',
  'ca',
  'validadeca',
  'datacadastro',
  'matricula',
  'colaborador',
  'funcionario',
  'setor',
  'departamento',
  'cargo',
  'funcao',
  'contato',
  'telefone',
  'status',
  'situacao',
  'cnpj',
  'cpfcnpj',
  'fornecedor',
  'razaosocial',
  'email',
  'site',
  'data',
  'tipo',
  'motivo',
  'obs',
  'observacao',
  'botina',
  'nbotina',
  'numbotina',
  'calca',
  'ncalca',
  'numcalca',
  'camisa',
  'ncamisa',
  'numcamisa',
  'datademissao',
  'demissao',
]);

function normalizeHeaderHint(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function detectBestHeaderRow(sheet: XLSX.WorkSheet, range: XLSX.Range): number {
  const maxScanRow = Math.min(range.e.r, range.s.r + 30);
  let bestRow = range.s.r;
  let bestScore = -1;

  for (let r = range.s.r; r <= maxScanRow; r++) {
    let nonEmptyCount = 0;
    let hintMatches = 0;

    for (let c = range.s.c; c <= range.e.c; c++) {
      const addr = XLSX.utils.encode_cell({ r, c });
      const val = extractExactCellValue(sheet[addr] as XLSX.CellObject | undefined);
      if (!val) continue;
      nonEmptyCount++;
      const norm = normalizeHeaderHint(val);
      const stripped = norm.replace(/^(?:nr|nu|nm|no|ds|de|dt|vl|qt|st|fl|tb)/, '');
      if (KNOWN_HEADER_HINTS.has(norm) || KNOWN_HEADER_HINTS.has(stripped)) {
        hintMatches++;
      }
    }

    if (nonEmptyCount === 0) continue;

    // Prefer rows that match multiple known DB column names, or at least 2 non-empty cells
    const score = hintMatches * 10 + (nonEmptyCount >= 2 ? nonEmptyCount : 0);
    if (score > bestScore) {
      bestScore = score;
      bestRow = r;
    }

    // Fast exit if the very first row already matches >= 2 known DB headers
    if (r === range.s.r && hintMatches >= 2) {
      return r;
    }
  }

  return bestRow;
}

export interface SheetRowCandidate {
  rowIndex: number;
  lineNumber: number;
  preview: string;
}

export interface ParsedSheetResult {
  sheetName: string;
  headers: string[];
  rows: Record<string, string>[];
  headerRowIndex: number;
  rowCandidates: SheetRowCandidate[];
}

export function extractSheetRowsExact(
  sheet: XLSX.WorkSheet,
  forcedHeaderRowIndex?: number
): {
  headers: string[];
  rows: Record<string, string>[];
  headerRowIndex: number;
  rowCandidates: SheetRowCandidate[];
} {
  const ref = sheet['!ref'];
  if (!ref) {
    return { headers: [], rows: [], headerRowIndex: 0, rowCandidates: [] };
  }
  const range = XLSX.utils.decode_range(ref);
  if (range.e.r < range.s.r) {
    return { headers: [], rows: [], headerRowIndex: 0, rowCandidates: [] };
  }

  const rowCandidates: SheetRowCandidate[] = [];
  const maxCandidateRow = Math.min(range.e.r, range.s.r + 30);
  for (let r = range.s.r; r <= maxCandidateRow; r++) {
    const vals: string[] = [];
    for (let c = range.s.c; c <= range.e.c; c++) {
      const addr = XLSX.utils.encode_cell({ r, c });
      const val = extractExactCellValue(sheet[addr] as XLSX.CellObject | undefined);
      if (val) vals.push(val);
    }
    if (vals.length > 0) {
      rowCandidates.push({
        rowIndex: r,
        lineNumber: r + 1,
        preview: vals.slice(0, 5).join(' | ').slice(0, 80),
      });
    }
  }

  const headerRowIndex =
    forcedHeaderRowIndex !== undefined &&
    forcedHeaderRowIndex >= range.s.r &&
    forcedHeaderRowIndex <= range.e.r
      ? forcedHeaderRowIndex
      : detectBestHeaderRow(sheet, range);

  if (range.e.r <= headerRowIndex) {
    return { headers: [], rows: [], headerRowIndex, rowCandidates };
  }

  const headers: string[] = [];
  const usedHeaderNames = new Map<string, number>();
  for (let c = range.s.c; c <= range.e.c; c++) {
    const addr = XLSX.utils.encode_cell({ r: headerRowIndex, c });
    const rawHeader =
      extractExactCellValue(sheet[addr] as XLSX.CellObject | undefined) || `Coluna_${c + 1}`;
    const count = usedHeaderNames.get(rawHeader) ?? 0;
    usedHeaderNames.set(rawHeader, count + 1);
    headers.push(count === 0 ? rawHeader : `${rawHeader}_${count + 1}`);
  }

  const rows: Record<string, string>[] = [];
  for (let r = headerRowIndex + 1; r <= range.e.r; r++) {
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
  return { headers, rows, headerRowIndex, rowCandidates };
}

function detectCsvDelimiter(csvText: string): string | undefined {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0)
    .slice(0, 15);
  if (!lines.length) return undefined;

  let bestDelimiter: string | undefined;
  let bestScore = 0;
  for (const line of lines) {
    const semiCount = (line.match(/;/g) ?? []).length;
    const commaCount = (line.match(/,/g) ?? []).length;
    const tabCount = (line.match(/\t/g) ?? []).length;
    const maxLine = Math.max(semiCount, commaCount, tabCount);
    if (maxLine > bestScore) {
      bestScore = maxLine;
      if (tabCount >= semiCount && tabCount >= commaCount) bestDelimiter = '\t';
      else if (semiCount >= commaCount) bestDelimiter = ';';
      else bestDelimiter = ',';
    }
  }
  return bestDelimiter === ',' ? undefined : bestDelimiter;
}

function readWorkbookFromBuffer(buffer: ArrayBuffer, fileName: string): XLSX.WorkBook {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.csv') || lower.endsWith('.txt')) {
    const csvText = decodeCsvText(buffer);
    const fs = detectCsvDelimiter(csvText);
    return XLSX.read(csvText, {
      type: 'string',
      raw: true,
      ...(fs ? { FS: fs } : {}),
    });
  }
  return XLSX.read(new Uint8Array(buffer), {
    type: 'array',
    cellNF: true,
    cellDates: false,
  });
}

export interface ParsedWorkbook {
  sheetNames: string[];
  sheets: Record<string, ParsedSheetResult>;
  reparseSheet: (sheetName: string, headerRowIndex?: number) => ParsedSheetResult;
}

/**
 * Parses all sheets from .xlsx, .xls, or .csv while preserving exact original values
 * and auto-detecting the real header row (even below title/blank banner rows).
 */
export function parseWorkbookBufferExact(
  buffer: ArrayBuffer,
  fileName: string
): ParsedWorkbook {
  const workbook = readWorkbookFromBuffer(buffer, fileName);
  const sheetNames = workbook.SheetNames ?? [];
  const sheets: Record<string, ParsedSheetResult> = {};

  const reparseSheet = (sheetName: string, headerRowIndex?: number): ParsedSheetResult => {
    const sheet = workbook.Sheets[sheetName];
    if (!sheet) {
      return {
        sheetName,
        headers: [],
        rows: [],
        headerRowIndex: 0,
        rowCandidates: [],
      };
    }
    const parsed = extractSheetRowsExact(sheet, headerRowIndex);
    return {
      sheetName,
      ...parsed,
    };
  };

  for (const name of sheetNames) {
    sheets[name] = reparseSheet(name);
  }

  return { sheetNames, sheets, reparseSheet };
}

/**
 * Parses .csv, .xlsx, or .xls while preserving exact original string values
 * (such as leading zeros in matrículas/EANs and original dates).
 */
export function parseSpreadsheetBufferExact(
  buffer: ArrayBuffer,
  fileName: string
): Record<string, string>[] {
  const wb = parseWorkbookBufferExact(buffer, fileName);
  const firstSheetName = wb.sheetNames[0];
  if (!firstSheetName) return [];
  return wb.sheets[firstSheetName]?.rows ?? [];
}
