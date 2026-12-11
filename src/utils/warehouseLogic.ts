import type {
  AuditEntry,
  CartItem,
  Colaborador,
  ColaboradoresFilter,
  Emprestimo,
  Fornecedor,
  FornecedoresFilter,
  ImportTarget,
  ImportedRow,
  InventarioRegistro,
  MaterialReportGroup,
  Movimentacao,
  MovimentacoesFilter,
  NewColaboradorRow,
  NewFornecedorRow,
  NewMovimentacaoImportRow,
  NewProdutoRow,
  Produto,
  ProdutosFilter,
  ScanMatch,
  TipoMovimentacao,
  WarehouseDB,
} from '../types/warehouse';

export function genId(prefix: string): string {
  return (
    prefix +
    Date.now().toString(36).toUpperCase() +
    Math.random().toString(36).substring(2, 6).toUpperCase()
  );
}

export function normalizeText(str: unknown): string {
  return String(str ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function normalizeKey(str: unknown): string {
  return normalizeText(str).replace(/[^a-z0-9]/g, '');
}

export function parseNumberBR(val: unknown, fallback = 0): number {
  if (typeof val === 'number') {
    return Number.isFinite(val) ? val : fallback;
  }
  if (val === null || val === undefined || val === '') return fallback;
  let s = String(val).replace(/[R$\s]/g, '');
  if (s.includes(',') && s.includes('.')) {
    s = s.replace(/\./g, '').replace(',', '.');
  } else if (s.includes(',')) {
    s = s.replace(',', '.');
  }
  const num = parseFloat(s);
  return Number.isFinite(num) ? num : fallback;
}

export function formatCurrency(val: number): string {
  return Number(val || 0).toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  });
}

export function todayISODate(nowMs: number = Date.now()): string {
  const d = new Date(nowMs);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function formatDate(iso: string): string {
  if (!iso) return '-';
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) {
    return formatDateOnly(iso);
  }
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '-';
  return (
    d.toLocaleDateString('pt-BR') +
    ' ' +
    d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
  );
}

export function formatDateOnly(dateStr?: string): string {
  if (!dateStr) return '-';
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateStr.trim());
  if (match) {
    return `${match[3]}/${match[2]}/${match[1]}`;
  }
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return '-';
  return d.toLocaleDateString('pt-BR');
}

export function toLocalDateStr(iso: string): string {
  if (!iso) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function toDateTimeLocalInput(iso?: string): string {
  const d = iso ? new Date(iso) : new Date();
  const safe = Number.isNaN(d.getTime()) ? new Date() : d;
  const y = safe.getFullYear();
  const m = String(safe.getMonth() + 1).padStart(2, '0');
  const day = String(safe.getDate()).padStart(2, '0');
  const hh = String(safe.getHours()).padStart(2, '0');
  const mm = String(safe.getMinutes()).padStart(2, '0');
  return `${y}-${m}-${day}T${hh}:${mm}`;
}

export function fromDateTimeLocalInput(val: string, fallbackIso?: string): string {
  if (!val) return fallbackIso ?? new Date().toISOString();
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return fallbackIso ?? new Date().toISOString();
  return d.toISOString();
}

export function parseFlexibleDateToISO(raw: string): string {
  const s = raw.trim();
  if (!s) return '';

  // ISO date or timestamp (extract YYYY-MM-DD directly without UTC day shift)
  const isoPrefix = /^(\d{4})-(\d{2})-(\d{2})(?:[T\s].*)?$/.exec(s);
  if (isoPrefix) {
    return `${isoPrefix[1]}-${isoPrefix[2]}-${isoPrefix[3]}`;
  }

  // Brazilian / European DD/MM/YYYY, DD-MM-YYYY, or DD.MM.YYYY (with optional trailing time)
  const br = /^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})(?:\s.*)?$/.exec(s);
  if (br) {
    const day = br[1].padStart(2, '0');
    const month = br[2].padStart(2, '0');
    return `${br[3]}-${month}-${day}`;
  }

  // Excel numeric date serial (days since 1899-12-30)
  if (/^\d{5}(?:\.\d+)?$/.test(s)) {
    const serial = Number(s);
    if (serial >= 20000 && serial <= 80000) {
      const utcMs = Math.round((serial - 25569) * 86400000);
      const d = new Date(utcMs);
      if (!Number.isNaN(d.getTime())) {
        return d.toISOString().slice(0, 10);
      }
    }
  }

  const d = new Date(s);
  if (!Number.isNaN(d.getTime())) return toLocalDateStr(d.toISOString());
  return '';
}

export function parseFlexibleDateTimeToISO(raw: string): string {
  const s = raw.trim();
  if (!s) return '';

  if (/^\d{4}-\d{2}-\d{2}T.*(?:Z|[+-]\d{2}:?\d{2})$/i.test(s)) {
    const parsed = new Date(s);
    if (!Number.isNaN(parsed.getTime())) return parsed.toISOString();
  }

  const isoTime = /^(\d{4})-(\d{2})-(\d{2})[T\s](\d{2}):(\d{2})(?::(\d{2}))?/.exec(s);
  if (isoTime) {
    const dt = new Date(
      Number(isoTime[1]),
      Number(isoTime[2]) - 1,
      Number(isoTime[3]),
      Number(isoTime[4]),
      Number(isoTime[5]),
      Number(isoTime[6] ?? '0')
    );
    if (!Number.isNaN(dt.getTime())) return dt.toISOString();
  }

  const brTime = /^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})\s+(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(s);
  if (brTime) {
    const dt = new Date(
      Number(brTime[3]),
      Number(brTime[2]) - 1,
      Number(brTime[1]),
      Number(brTime[4]),
      Number(brTime[5]),
      Number(brTime[6] ?? '0')
    );
    if (!Number.isNaN(dt.getTime())) return dt.toISOString();
  }

  if (/^\d{5}\.\d+$/.test(s)) {
    const serial = Number(s);
    if (serial >= 20000 && serial <= 80000) {
      const utcMs = Math.round((serial - 25569) * 86400000);
      const d = new Date(utcMs);
      if (!Number.isNaN(d.getTime())) return d.toISOString();
    }
  }

  const dateOnly = parseFlexibleDateToISO(s);
  if (dateOnly) {
    const [y, m, d] = dateOnly.split('-').map(Number);
    return new Date(y, m - 1, d, 12, 0, 0).toISOString();
  }
  return '';
}

export function formatQuantity(val: number): string {
  if (!Number.isFinite(val)) return '0';
  return Number.isInteger(val)
    ? String(val)
    : val.toLocaleString('pt-BR', { maximumFractionDigits: 2 });
}

export type ExpiryStatus = 'vencido' | 'vencendo' | 'ok' | 'none';

function computeCalendarDaysRemaining(
  dateStr: string,
  nowMs: number = Date.now()
): number | null {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null;
  const [y, m, d] = dateStr.split('-').map(Number);
  const [ty, tm, td] = todayISODate(nowMs).split('-').map(Number);
  return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(ty, tm - 1, td)) / 86400000);
}

export function getExpiryStatus(validade?: string, nowMs: number = Date.now()): ExpiryStatus {
  if (!validade) return 'none';
  const diffDays = computeCalendarDaysRemaining(validade, nowMs);
  if (diffDays === null) return 'none';
  if (diffDays < 0) return 'vencido';
  if (diffDays <= 30) return 'vencendo';
  return 'ok';
}

export function classifyMaterialReportGroup(
  p: Pick<Produto, 'categoria' | 'sku' | 'nome'>
): MaterialReportGroup | null {
  const cat = normalizeText(p.categoria);
  const sku = normalizeText(p.sku);
  if (/\bepis?\b/.test(cat) || cat.includes('protecao individual')) {
    return 'epi';
  }
  if (/\bepcs?\b/.test(cat) || cat.includes('protecao coletiva')) {
    return 'epc';
  }
  if (
    cat.includes('ferrament') ||
    cat.includes('ferramental') ||
    cat.includes('ferramentaria')
  ) {
    return 'ferramental';
  }
  if (!cat) {
    if (sku.startsWith('epi')) return 'epi';
    if (sku.startsWith('epc')) return 'epc';
    if (sku.startsWith('fer')) return 'ferramental';
  }
  return null;
}

export function filterProdutosByReportGroup(
  produtos: Produto[],
  group: MaterialReportGroup
): Produto[] {
  return produtos.filter((p) => classifyMaterialReportGroup(p) === group);
}

export function getProdutoCA(p: Pick<Produto, 'ca' | 'lote'>): string {
  const explicitCa = (p.ca ?? '').trim();
  if (explicitCa) return explicitCa;
  const legacyLote = (p.lote ?? '').trim();
  if (/^\d{4,7}$/.test(legacyLote) || /^ca[\s:-]*/i.test(legacyLote)) {
    return legacyLote.replace(/^ca[\s:-]*/i, '').trim();
  }
  return '';
}

export function getProdutoValidadeCA(
  p: Pick<Produto, 'validadeCa' | 'validade'>
): string {
  const explicit = (p.validadeCa ?? '').trim();
  if (explicit) return explicit;
  return (p.validade ?? '').trim();
}

export interface CaComplianceInfo {
  ca: string;
  validadeCa: string;
  diasRestantes: number | null;
  previsaoLabel: string;
  statusLabel: string;
  statusKind: 'ok' | 'vencendo' | 'vencido' | 'sem_ca' | 'sem_validade';
}

const NON_CA_COMPLIANCE: CaComplianceInfo = {
  ca: '',
  validadeCa: '',
  diasRestantes: null,
  previsaoLabel: '',
  statusLabel: '-',
  statusKind: 'sem_ca',
};

function formatPrevisaoVencimentoLabel(diasRestantes: number | null): string {
  if (diasRestantes === null) return 'Sem previsão';
  if (diasRestantes < 0) {
    const abs = Math.abs(diasRestantes);
    return `Vencido há ${abs} ${abs === 1 ? 'dia' : 'dias'}`;
  }
  if (diasRestantes === 0) return 'Vence hoje';
  return `Vence em ${diasRestantes} ${diasRestantes === 1 ? 'dia' : 'dias'}`;
}

export function getCaComplianceStatus(
  p: Pick<Produto, 'ca' | 'lote' | 'validadeCa' | 'validade'>,
  nowMs: number = Date.now()
): CaComplianceInfo {
  const ca = getProdutoCA(p);
  const validadeCa = getProdutoValidadeCA(p);
  const diasRestantes = computeCalendarDaysRemaining(validadeCa, nowMs);
  const previsaoLabel = formatPrevisaoVencimentoLabel(diasRestantes);

  if (!ca) {
    return {
      ca: '',
      validadeCa,
      diasRestantes,
      previsaoLabel: validadeCa ? previsaoLabel : 'Sem previsão',
      statusLabel: 'Sem CA',
      statusKind: 'sem_ca',
    };
  }
  if (!validadeCa) {
    return {
      ca,
      validadeCa: '',
      diasRestantes: null,
      previsaoLabel: 'Sem previsão',
      statusLabel: 'Sem validade',
      statusKind: 'sem_validade',
    };
  }
  const exp = getExpiryStatus(validadeCa, nowMs);
  if (exp === 'vencido') {
    return {
      ca,
      validadeCa,
      diasRestantes,
      previsaoLabel,
      statusLabel: 'CA Vencido',
      statusKind: 'vencido',
    };
  }
  if (exp === 'vencendo') {
    return {
      ca,
      validadeCa,
      diasRestantes,
      previsaoLabel,
      statusLabel: 'Vence em <=30d',
      statusKind: 'vencendo',
    };
  }
  return {
    ca,
    validadeCa,
    diasRestantes,
    previsaoLabel,
    statusLabel: 'Válido',
    statusKind: 'ok',
  };
}

export const SESMET_MOTIVOS_FOR001: ReadonlyArray<{
  code: string;
  label: string;
  shortLabel: string;
}> = [
  { code: '01', label: '01. Desgaste Normal', shortLabel: 'DESGASTE' },
  { code: '02', label: '02. Entrega Epi e Epc', shortLabel: 'ENTREGA' },
  { code: '03', label: '03. Material de Má Qualidade', shortLabel: 'MÁ QUALIDADE' },
  { code: '04', label: '04. Final de Estágio/Demissão', shortLabel: 'DEMISSÃO' },
  { code: '05', label: '05. Extravio/Mau Uso', shortLabel: 'EXTRAVIO/MAU USO' },
  { code: '06', label: '06. Mudança de Posto de Trabalho', shortLabel: 'MUDANÇA POSTO' },
  { code: '07', label: '07. Acidente', shortLabel: 'ACIDENTE' },
];

export interface ColaboradorMaterialReportEntry {
  id: string;
  dateIso: string;
  dateDisplay: string;
  sku: string;
  produtoNome: string;
  categoria: string;
  unidade: string;
  lote: string;
  quantidade: number;
  sourceKind: 'Saída' | 'Empréstimo';
  statusLabel: string;
  obs: string;
  motivo?: string;
  motivoDevolucao?: string;
  caCompliance: CaComplianceInfo;
}

export interface ColaboradorMaterialReportGroup {
  colaborador: Colaborador;
  entries: ColaboradorMaterialReportEntry[];
  totalItens: number;
  totalQuantidade: number;
}

export function buildMaterialReportByColaborador(
  db: Pick<WarehouseDB, 'produtos' | 'colaboradores' | 'movimentacoes' | 'emprestimos'>,
  group: MaterialReportGroup,
  opts?: { colaboradorIds?: string[]; movimentacaoIds?: string[]; nowMs?: number }
): ColaboradorMaterialReportGroup[] {
  const nowMs = opts?.nowMs ?? Date.now();
  const todayStr = todayISODate(nowMs);
  const allowedColabIds =
    opts?.colaboradorIds && opts.colaboradorIds.length > 0
      ? new Set(opts.colaboradorIds)
      : null;
  const allowedMovIds =
    opts?.movimentacaoIds && opts.movimentacaoIds.length > 0
      ? new Set(opts.movimentacaoIds)
      : null;

  const groupProducts = new Map<string, Produto>();
  for (const p of db.produtos) {
    if (classifyMaterialReportGroup(p) === group) {
      groupProducts.set(p.id, p);
    }
  }
  if (!groupProducts.size) return [];

  const colabMap = new Map<string, Colaborador>();
  for (const c of db.colaboradores) {
    if (!allowedColabIds || allowedColabIds.has(c.id)) {
      colabMap.set(c.id, c);
    }
  }
  if (!colabMap.size) return [];

  const grouped = new Map<string, ColaboradorMaterialReportEntry[]>();
  const pushEntry = (colaboradorId: string, entry: ColaboradorMaterialReportEntry) => {
    const arr = grouped.get(colaboradorId) ?? [];
    arr.push(entry);
    grouped.set(colaboradorId, arr);
  };

  for (const m of db.movimentacoes) {
    if (m.tipo !== 'Saída') continue;
    if (allowedMovIds && !allowedMovIds.has(m.id)) continue;
    const prod = groupProducts.get(m.produtoId);
    if (!prod || !colabMap.has(m.colaboradorId)) continue;
    pushEntry(m.colaboradorId, {
      id: m.id,
      dateIso: m.data,
      dateDisplay: formatDateOnly(m.data),
      sku: prod.sku,
      produtoNome: prod.nome,
      categoria: prod.categoria || 'Geral',
      unidade: prod.unidade,
      lote: prod.lote || '-',
      quantidade: Number(m.quantidade || 0),
      sourceKind: 'Saída',
      statusLabel: 'Entregue',
      obs: m.obs || '-',
      motivo: m.motivo || 'ENTREGA',
      caCompliance:
        group === 'epi' || group === 'epc'
          ? getCaComplianceStatus(prod, nowMs)
          : NON_CA_COMPLIANCE,
    });
  }

  if (!allowedMovIds) {
    for (const emp of db.emprestimos ?? []) {
      const prod = groupProducts.get(emp.produtoId);
      if (!prod || !colabMap.has(emp.colaboradorId)) continue;
      const atrasado = isEmprestimoAtrasado(emp, todayStr);
      const statusLabel =
        emp.status === 'Devolvido'
          ? `Devolvido${emp.dataDevolucao ? ` (${formatDateOnly(emp.dataDevolucao)})` : ''}`
          : atrasado
            ? `Atrasado (Prev. ${formatDateOnly(emp.dataPrevisao)})`
            : `Em aberto (Prev. ${formatDateOnly(emp.dataPrevisao)})`;

      pushEntry(emp.colaboradorId, {
        id: emp.id,
        dateIso: emp.dataRetirada,
        dateDisplay: formatDateOnly(emp.dataRetirada),
        sku: prod.sku,
        produtoNome: prod.nome,
        categoria: prod.categoria || 'Geral',
        unidade: prod.unidade,
        lote: prod.lote || '-',
        quantidade: Number(emp.quantidade || 0),
        sourceKind: 'Empréstimo',
        statusLabel,
        obs: [emp.obs, emp.condicaoDevolucao].filter(Boolean).join(' · ') || '-',
        motivo: 'ENTREGA',
        motivoDevolucao:
          emp.status === 'Devolvido'
            ? emp.condicaoDevolucao && emp.condicaoDevolucao.trim().length <= 16
              ? emp.condicaoDevolucao.trim().toUpperCase()
              : 'DEVOLUÇÃO'
            : '',
        caCompliance:
          group === 'epi' || group === 'epc'
            ? getCaComplianceStatus(prod, nowMs)
            : NON_CA_COMPLIANCE,
      });
    }
  }

  const results: ColaboradorMaterialReportGroup[] = [];
  for (const [colaboradorId, entries] of grouped.entries()) {
    const colaborador = colabMap.get(colaboradorId);
    if (!colaborador || !entries.length) continue;

    entries.sort((a, b) => {
      const tb = new Date(b.dateIso).getTime();
      const ta = new Date(a.dateIso).getTime();
      if (!Number.isNaN(tb) && !Number.isNaN(ta) && tb !== ta) return tb - ta;
      return b.dateIso.localeCompare(a.dateIso);
    });

    results.push({
      colaborador,
      entries,
      totalItens: entries.length,
      totalQuantidade: Math.round(entries.reduce((acc, e) => acc + e.quantidade, 0) * 1000) / 1000,
    });
  }

  return results.sort((a, b) =>
    a.colaborador.nome.localeCompare(b.colaborador.nome, 'pt-BR', { sensitivity: 'base' })
  );
}

export interface ColaboradorLoadBreakdown {
  epi: ColaboradorMaterialReportEntry[];
  epc: ColaboradorMaterialReportEntry[];
  ferramental: ColaboradorMaterialReportEntry[];
  outros: ColaboradorMaterialReportEntry[];
  totalRegistros: number;
}

export function buildColaboradorLoadBreakdown(
  db: Pick<WarehouseDB, 'produtos' | 'movimentacoes' | 'emprestimos'>,
  colaboradorId: string,
  opts?: { movimentacaoIds?: string[]; nowMs?: number }
): ColaboradorLoadBreakdown {
  const nowMs = opts?.nowMs ?? Date.now();
  const todayStr = todayISODate(nowMs);
  const allowedMovIds =
    opts?.movimentacaoIds && opts.movimentacaoIds.length > 0
      ? new Set(opts.movimentacaoIds)
      : null;

  const prodMap = new Map(db.produtos.map((p) => [p.id, p]));
  const result: ColaboradorLoadBreakdown = {
    epi: [],
    epc: [],
    ferramental: [],
    outros: [],
    totalRegistros: 0,
  };

  if (!colaboradorId) return result;

  const pushEntry = (prod: Produto, entry: ColaboradorMaterialReportEntry) => {
    const grp = classifyMaterialReportGroup(prod);
    if (grp === 'epi') result.epi.push(entry);
    else if (grp === 'epc') result.epc.push(entry);
    else if (grp === 'ferramental') result.ferramental.push(entry);
    else result.outros.push(entry);
    result.totalRegistros++;
  };

  for (const m of db.movimentacoes) {
    if (m.colaboradorId !== colaboradorId || m.tipo !== 'Saída') continue;
    if (allowedMovIds && !allowedMovIds.has(m.id)) continue;
    const prod = prodMap.get(m.produtoId);
    if (!prod) continue;
    const prodGroup = classifyMaterialReportGroup(prod);
    const isCaProd = prodGroup === 'epi' || prodGroup === 'epc';
    pushEntry(prod, {
      id: m.id,
      dateIso: m.data,
      dateDisplay: formatDateOnly(m.data),
      sku: prod.sku,
      produtoNome: prod.nome,
      categoria: prod.categoria || 'Geral',
      unidade: prod.unidade,
      lote: prod.lote || '-',
      quantidade: Number(m.quantidade || 0),
      sourceKind: 'Saída',
      statusLabel: 'Entregue',
      obs: m.obs || '-',
      motivo: m.motivo || 'ENTREGA',
      caCompliance: isCaProd ? getCaComplianceStatus(prod, nowMs) : NON_CA_COMPLIANCE,
    });
  }

  if (!allowedMovIds) {
    for (const emp of db.emprestimos ?? []) {
      if (emp.colaboradorId !== colaboradorId) continue;
      const prod = prodMap.get(emp.produtoId);
      if (!prod) continue;
      const prodGroup = classifyMaterialReportGroup(prod);
      const isCaProd = prodGroup === 'epi' || prodGroup === 'epc';
      const atrasado = isEmprestimoAtrasado(emp, todayStr);
      const statusLabel =
        emp.status === 'Devolvido'
          ? `Devolvido${emp.dataDevolucao ? ` (${formatDateOnly(emp.dataDevolucao)})` : ''}`
          : atrasado
            ? `Atrasado (Prev. ${formatDateOnly(emp.dataPrevisao)})`
            : `Em aberto (Prev. ${formatDateOnly(emp.dataPrevisao)})`;

      pushEntry(prod, {
        id: emp.id,
        dateIso: emp.dataRetirada,
        dateDisplay: formatDateOnly(emp.dataRetirada),
        sku: prod.sku,
        produtoNome: prod.nome,
        categoria: prod.categoria || 'Geral',
        unidade: prod.unidade,
        lote: prod.lote || '-',
        quantidade: Number(emp.quantidade || 0),
        sourceKind: 'Empréstimo',
        statusLabel,
        obs: [emp.obs, emp.condicaoDevolucao].filter(Boolean).join(' · ') || '-',
        motivo: 'ENTREGA',
        motivoDevolucao:
          emp.status === 'Devolvido'
            ? emp.condicaoDevolucao && emp.condicaoDevolucao.trim().length <= 16
              ? emp.condicaoDevolucao.trim().toUpperCase()
              : 'DEVOLUÇÃO'
            : '',
        caCompliance: isCaProd ? getCaComplianceStatus(prod, nowMs) : NON_CA_COMPLIANCE,
      });
    }
  }

  return result;
}

export function isEmprestimoAtrasado(emp: Emprestimo, todayStr: string = todayISODate()): boolean {
  if (emp.status === 'Devolvido') return false;
  if (!emp.dataPrevisao) return false;
  return emp.dataPrevisao < todayStr;
}

// --- Smart Code Generators (SKU, EAN-13, Matrícula) ---

export function computeEAN13CheckDigit(twelveDigits: string): string {
  const digits = twelveDigits.replace(/\D/g, '').padStart(12, '0').slice(0, 12);
  let sum = 0;
  for (let i = 0; i < 12; i++) {
    const n = Number(digits[i]);
    sum += i % 2 === 0 ? n : n * 3;
  }
  const mod = sum % 10;
  return String(mod === 0 ? 0 : 10 - mod);
}

export function isValidEAN13(code: string): boolean {
  if (!/^\d{13}$/.test(code)) return false;
  return computeEAN13CheckDigit(code.slice(0, 12)) === code[12];
}

export function generateEAN13(existingProdutos: Pick<Produto, 'codigoBarras'>[]): string {
  const used = new Set(existingProdutos.map((p) => (p.codigoBarras || '').trim()));
  let seq = existingProdutos.length + 101;
  for (let attempt = 0; attempt < 500; attempt++) {
    const base = `789100${String(seq + attempt).padStart(6, '0')}`;
    const candidate = base + computeEAN13CheckDigit(base);
    if (!used.has(candidate)) return candidate;
  }
  const rand = String(Math.floor(100000 + Math.random() * 899999));
  const base = `789100${rand}`;
  return base + computeEAN13CheckDigit(base);
}

export function generateNextSKU(
  categoria: string,
  existingProdutos: Pick<Produto, 'sku'>[]
): string {
  const cleanCat = normalizeText(categoria).replace(/[^a-z]/g, '').toUpperCase();
  const prefix = (cleanCat.slice(0, 3) || 'MAT').padEnd(3, 'X');
  const used = new Set(existingProdutos.map((p) => p.sku.trim().toUpperCase()));

  let maxNum = 0;
  const rx = new RegExp(`^${prefix}-?(\\d+)$`, 'i');
  for (const p of existingProdutos) {
    const m = rx.exec(p.sku.trim());
    if (m) {
      const n = Number(m[1]);
      if (n > maxNum) maxNum = n;
    }
  }

  let next = maxNum + 1;
  while (used.has(`${prefix}-${String(next).padStart(3, '0')}`)) {
    next++;
  }
  return `${prefix}-${String(next).padStart(3, '0')}`;
}

export function generateNextMatricula(
  existingColaboradores: Pick<Colaborador, 'matricula'>[]
): string {
  let maxNum = 1000;
  const used = new Set(existingColaboradores.map((c) => c.matricula.trim()));
  for (const c of existingColaboradores) {
    const digits = c.matricula.replace(/\D/g, '');
    if (digits) {
      const n = Number(digits);
      if (n > maxNum) maxNum = n;
    }
  }
  let next = maxNum + 1;
  while (used.has(String(next))) {
    next++;
  }
  return String(next);
}

// --- Universal QR / Barcode Resolver ---

export function resolveScannedCode(
  db: Pick<WarehouseDB, 'produtos' | 'colaboradores' | 'fornecedores'>,
  rawInput: string
): ScanMatch {
  // Strip invisible control characters often appended by USB/Bluetooth barcode scanners (\r, \n, \t, GS, etc.)
  let raw = rawInput.replace(/[\x00-\x1F\x7F]/g, '').trim();
  if (!raw) {
    return { kind: 'not_found', raw: '', normalizedCode: '' };
  }

  // Extract ?code= / ?sku= / ?ean= when a URL payload is scanned
  if (/^https?:\/\//i.test(raw)) {
    try {
      const parsedUrl = new URL(raw);
      const paramCode =
        parsedUrl.searchParams.get('code') ??
        parsedUrl.searchParams.get('sku') ??
        parsedUrl.searchParams.get('ean') ??
        parsedUrl.searchParams.get('matricula');
      if (paramCode && paramCode.trim()) {
        raw = paramCode.trim();
      }
    } catch {
      // Keep original string if URL parsing fails
    }
  }

  // Structured QR formats: R2T:PROD:<sku> | R2T:COLAB:<matricula> | R2T:FORN:<cnpjOrId> (plus legacy ESB: prefix)
  const upper = raw.toUpperCase();
  if (upper.startsWith('R2T:PROD:') || upper.startsWith('ESB:PROD:')) {
    const token = raw.slice(9).trim();
    const tLow = token.toLowerCase();
    const tDigits = token.replace(/\D/g, '');
    const tNoZeros = tDigits.replace(/^0+/, '');
    const prod = db.produtos.find((p) => {
      const bar = (p.codigoBarras ?? '').trim();
      const barNoZeros = bar.replace(/\D/g, '').replace(/^0+/, '');
      return (
        p.sku.trim().toLowerCase() === tLow ||
        (bar && bar.toLowerCase() === tLow) ||
        (tNoZeros.length >= 8 && barNoZeros === tNoZeros) ||
        p.id.trim().toLowerCase() === tLow
      );
    });
    if (prod) return { kind: 'produto', item: prod, raw };
    return { kind: 'not_found', raw, normalizedCode: token };
  }

  if (upper.startsWith('R2T:COLAB:') || upper.startsWith('ESB:COLAB:')) {
    const token = raw.slice(10).trim();
    const tLow = token.toLowerCase();
    const colab = db.colaboradores.find(
      (c) => c.matricula.trim().toLowerCase() === tLow || c.id.trim().toLowerCase() === tLow
    );
    if (colab) return { kind: 'colaborador', item: colab, raw };
    return { kind: 'not_found', raw, normalizedCode: token };
  }

  if (upper.startsWith('R2T:FORN:') || upper.startsWith('ESB:FORN:')) {
    const token = raw.slice(9).trim();
    const digits = token.replace(/\D/g, '');
    const forn = db.fornecedores.find(
      (f) =>
        f.id.trim().toLowerCase() === token.toLowerCase() ||
        (digits && f.cnpj.replace(/\D/g, '') === digits)
    );
    if (forn) return { kind: 'fornecedor', item: forn, raw };
    return { kind: 'not_found', raw, normalizedCode: token };
  }

  const low = raw.toLowerCase();
  const digits = raw.replace(/\D/g, '');
  const digitsNoZeros = digits.replace(/^0+/, '');

  // Match Product by EAN/barcode (including GTIN-14/UPC-A leading-zero equivalence), SKU, or ID
  const prod = db.produtos.find((p) => {
    const bar = (p.codigoBarras ?? '').trim();
    const barNoZeros = bar.replace(/\D/g, '').replace(/^0+/, '');
    return (
      p.sku.trim().toLowerCase() === low ||
      (bar && bar.toLowerCase() === low) ||
      (digitsNoZeros.length >= 8 && barNoZeros === digitsNoZeros) ||
      p.id.trim().toLowerCase() === low
    );
  });
  if (prod) return { kind: 'produto', item: prod, raw };

  // Match Collaborator by matricula or ID
  const colab = db.colaboradores.find(
    (c) => c.matricula.trim().toLowerCase() === low || c.id.trim().toLowerCase() === low
  );
  if (colab) return { kind: 'colaborador', item: colab, raw };

  // Match Supplier by CNPJ or ID
  const forn = db.fornecedores.find(
    (f) =>
      f.id.trim().toLowerCase() === low ||
      (digits.length >= 11 && f.cnpj.replace(/\D/g, '') === digits)
  );
  if (forn) return { kind: 'fornecedor', item: forn, raw };

  return { kind: 'not_found', raw, normalizedCode: raw };
}

// --- Audit Helper ---

export function appendAudit(
  auditLog: AuditEntry[],
  acao: string,
  entidade: AuditEntry['entidade'],
  detalhe: string,
  timestamp?: string
): AuditEntry[] {
  const entry: AuditEntry = {
    id: genId('AUD'),
    data: timestamp ?? new Date().toISOString(),
    acao,
    entidade,
    detalhe,
  };
  return [entry, ...auditLog].slice(0, 120);
}

// --- Dashboard Analytics ---

export function computeDashboardKPIs(db: WarehouseDB, nowMs: number = Date.now()) {
  const totalProdutos = db.produtos.length;
  const totalUnidades = db.produtos.reduce((acc, p) => acc + Number(p.estoque || 0), 0);
  const valorTotal = db.produtos.reduce(
    (acc, p) => acc + Number(p.estoque || 0) * Number(p.preco || 0),
    0
  );
  const baixoEstoque = db.produtos.filter(
    (p) => Number(p.estoque || 0) <= Number(p.minimo || 0)
  );
  const vencendoOuVencidos = db.produtos.filter((p) => {
    const st = getExpiryStatus(p.validade, nowMs);
    return st === 'vencido' || st === 'vencendo';
  });
  const todayStr = todayISODate(nowMs);
  const emprestimosAbertos = (db.emprestimos ?? []).filter((e) => e.status === 'Em aberto');
  const emprestimosAtrasados = emprestimosAbertos.filter((e) =>
    isEmprestimoAtrasado(e, todayStr)
  );
  const ultimasMovs = [...db.movimentacoes]
    .sort((a, b) => new Date(b.data).getTime() - new Date(a.data).getTime())
    .slice(0, 6);

  return {
    totalProdutos,
    totalUnidades,
    valorTotal,
    baixoEstoque,
    vencendoOuVencidos,
    emprestimosAbertos,
    emprestimosAtrasados,
    ultimasMovs,
    totalColaboradores: db.colaboradores.length,
    totalFornecedores: db.fornecedores.length,
    totalMovimentacoes: db.movimentacoes.length,
  };
}

export interface CategoryBreakdownItem {
  categoria: string;
  itens: number;
  unidades: number;
  valor: number;
  percentual: number;
}

export function computeCategoryBreakdown(produtos: Produto[]): CategoryBreakdownItem[] {
  const map = new Map<string, { itens: number; unidades: number; valor: number }>();
  let totalValor = 0;

  for (const p of produtos) {
    const cat = p.categoria || 'Geral';
    const val = Number(p.estoque || 0) * Number(p.preco || 0);
    totalValor += val;
    const prev = map.get(cat) ?? { itens: 0, unidades: 0, valor: 0 };
    map.set(cat, {
      itens: prev.itens + 1,
      unidades: prev.unidades + Number(p.estoque || 0),
      valor: prev.valor + val,
    });
  }

  return Array.from(map.entries())
    .map(([categoria, data]) => ({
      categoria,
      ...data,
      percentual: totalValor > 0 ? Math.round((data.valor / totalValor) * 1000) / 10 : 0,
    }))
    .sort((a, b) => b.valor - a.valor);
}

export interface PurchaseSuggestion {
  produto: Produto;
  faltante: number;
  sugerido: number;
  custoEstimado: number;
}

export function computePurchaseSuggestions(produtos: Produto[]): PurchaseSuggestion[] {
  return produtos
    .filter((p) => Number(p.estoque) <= Number(p.minimo))
    .map((produto) => {
      const est = Number(produto.estoque || 0);
      const min = Number(produto.minimo || 0);
      const faltante = Math.max(0, min - est);
      const alvo = Math.max(min * 2, min + 5);
      const sugerido = Math.max(1, Math.ceil(alvo - est));
      return {
        produto,
        faltante,
        sugerido,
        custoEstimado: Math.round(sugerido * Number(produto.preco || 0) * 100) / 100,
      };
    })
    .sort((a, b) => b.faltante - a.faltante);
}

// --- Filters ---

export function filterProdutos(
  produtos: Produto[],
  filter: ProdutosFilter,
  nowMs: number = Date.now()
): Produto[] {
  const q = normalizeText(filter.query);
  return produtos.filter((p) => {
    const matchQ =
      !q ||
      normalizeText(p.nome).includes(q) ||
      normalizeText(p.sku).includes(q) ||
      normalizeText(p.codigoBarras ?? '').includes(q) ||
      normalizeText(p.local).includes(q) ||
      normalizeText(p.lote ?? '').includes(q);
    const matchCat = !filter.categoria || p.categoria === filter.categoria;
    const critico = Number(p.estoque) <= Number(p.minimo);
    const expSt = getExpiryStatus(p.validade, nowMs);
    const matchEst =
      !filter.estoque ||
      (filter.estoque === 'critico'
        ? critico
        : filter.estoque === 'normal'
          ? !critico
          : expSt === 'vencido' || expSt === 'vencendo');
    return matchQ && matchCat && matchEst;
  });
}

export function filterColaboradores(
  colaboradores: Colaborador[],
  filter: ColaboradoresFilter
): Colaborador[] {
  const q = normalizeText(filter.query);
  return colaboradores.filter((c) => {
    const matchQ =
      !q ||
      normalizeText(c.nome).includes(q) ||
      normalizeText(c.matricula).includes(q) ||
      normalizeText(c.cargo).includes(q);
    const matchSetor = !filter.setor || c.setor === filter.setor;
    const matchStatus = !filter.status || c.status === filter.status;
    return matchQ && matchSetor && matchStatus;
  });
}

export function filterFornecedores(
  fornecedores: Fornecedor[],
  filter: FornecedoresFilter
): Fornecedor[] {
  const q = normalizeText(filter.query);
  return fornecedores.filter((f) => {
    const matchQ =
      !q ||
      normalizeText(f.nome).includes(q) ||
      normalizeText(f.cnpj).includes(q) ||
      normalizeText(f.contato).includes(q);
    const matchCat = !filter.categoria || f.categoria === filter.categoria;
    return matchQ && matchCat;
  });
}

export function filterMovimentacoes(
  db: Pick<WarehouseDB, 'movimentacoes' | 'produtos' | 'colaboradores' | 'fornecedores'>,
  filter: MovimentacoesFilter
): Movimentacao[] {
  const qObs = normalizeText(filter.query);
  const qMat = normalizeText(filter.materialNome);
  const qCol = normalizeText(filter.colaboradorNome);
  const qForn = normalizeText(filter.fornecedorNome);

  const prodMap = new Map(db.produtos.map((p) => [p.id, p]));
  const colMap = new Map(db.colaboradores.map((c) => [c.id, c]));
  const fornMap = new Map(db.fornecedores.map((fr) => [fr.id, fr]));

  return [...db.movimentacoes]
    .sort((a, b) => new Date(b.data).getTime() - new Date(a.data).getTime())
    .filter((m) => {
      const prod = prodMap.get(m.produtoId);
      const colab = colMap.get(m.colaboradorId);
      const forn = fornMap.get(m.fornecedorId);

      const prodStr = prod ? `${prod.nome} ${prod.sku} ${prod.codigoBarras ?? ''}` : '';
      const colabStr = colab ? `${colab.nome} ${colab.matricula} ${colab.setor}` : '';
      const fornStr = forn ? `${forn.nome} ${forn.cnpj}` : '';
      const dateStr = toLocalDateStr(m.data);

      const matchObs =
        !qObs ||
        normalizeText(m.obs).includes(qObs) ||
        normalizeText(prodStr).includes(qObs) ||
        normalizeText(colabStr).includes(qObs);
      const matchTipo = !filter.tipo || m.tipo === filter.tipo;
      const matchMat = !qMat || normalizeText(prodStr).includes(qMat);
      const matchCol = !qCol || normalizeText(colabStr).includes(qCol);
      const matchForn = !qForn || normalizeText(fornStr).includes(qForn);
      const matchStart = !filter.dataInicio || dateStr >= filter.dataInicio;
      const matchEnd = !filter.dataFim || dateStr <= filter.dataFim;

      return matchObs && matchTipo && matchMat && matchCol && matchForn && matchStart && matchEnd;
    });
}

// --- Movimentações (Create / Edit / Rollback) ---

export interface BatchMovimentacaoInput {
  tipo: TipoMovimentacao;
  colaboradorId: string;
  fornecedorId: string;
  obs: string;
  motivo?: string;
  items: CartItem[];
  timestamp?: string;
}

export type BatchMovimentacaoResult =
  | { ok: true; db: WarehouseDB; created: Movimentacao[] }
  | { ok: false; error: string };

export function applyBatchMovimentacao(
  db: WarehouseDB,
  input: BatchMovimentacaoInput
): BatchMovimentacaoResult {
  if (!input.colaboradorId) {
    return { ok: false, error: 'Selecione o colaborador responsável.' };
  }
  if (!input.items.length) {
    return { ok: false, error: 'Adicione pelo menos um material na lista.' };
  }

  const aggregated = new Map<string, number>();
  const itemMeta = new Map<
    string,
    { ca?: string; validadeCa?: string; categoria?: string; motivo?: string }
  >();
  for (const item of input.items) {
    const qtd = Number(item.quantidade);
    if (!Number.isFinite(qtd) || qtd <= 0) {
      return { ok: false, error: 'Informe uma quantidade maior que zero para todos os itens.' };
    }
    aggregated.set(item.produtoId, (aggregated.get(item.produtoId) ?? 0) + qtd);
    if (
      item.ca !== undefined ||
      item.validadeCa !== undefined ||
      item.categoria !== undefined ||
      item.motivo !== undefined
    ) {
      const prevMeta = itemMeta.get(item.produtoId) ?? {};
      itemMeta.set(item.produtoId, {
        ca: item.ca !== undefined ? item.ca.trim() : prevMeta.ca,
        validadeCa:
          item.validadeCa !== undefined ? item.validadeCa.trim() : prevMeta.validadeCa,
        categoria:
          item.categoria !== undefined && item.categoria.trim()
            ? item.categoria.trim()
            : prevMeta.categoria,
        motivo:
          item.motivo !== undefined && item.motivo.trim()
            ? item.motivo.trim()
            : prevMeta.motivo,
      });
    }
  }

  for (const [produtoId, totalQtd] of aggregated.entries()) {
    const prod = db.produtos.find((p) => p.id === produtoId);
    if (!prod) {
      return { ok: false, error: 'Material selecionado não foi encontrado no estoque.' };
    }
    if (input.tipo === 'Saída' && totalQtd > Number(prod.estoque)) {
      return {
        ok: false,
        error: `Saldo insuficiente para "${prod.nome}". Disponível: ${formatQuantity(prod.estoque)} ${prod.unidade}.`,
      };
    }
  }

  const now = input.timestamp ?? new Date().toISOString();
  const nextCategorias = [...db.categorias];
  const nextProdutos = db.produtos.map((p) => {
    const delta = aggregated.get(p.id);
    if (delta === undefined) return p;
    const novoEstoque =
      input.tipo === 'Entrada' ? Number(p.estoque) + delta : Number(p.estoque) - delta;
    const meta = itemMeta.get(p.id);
    const nextCat = meta?.categoria || p.categoria;
    if (nextCat && !nextCategorias.includes(nextCat)) {
      nextCategorias.push(nextCat);
    }
    const effectiveGroup = classifyMaterialReportGroup({ ...p, categoria: nextCat });
    const allowCa = effectiveGroup === 'epi' || effectiveGroup === 'epc';
    return {
      ...p,
      estoque: Math.round(novoEstoque * 1000) / 1000,
      ...(meta?.categoria ? { categoria: nextCat } : {}),
      ...(allowCa
        ? {
            ...(meta?.ca !== undefined ? { ca: meta.ca } : {}),
            ...(meta?.validadeCa !== undefined ? { validadeCa: meta.validadeCa } : {}),
          }
        : { ca: '', validadeCa: '' }),
    };
  });

  const batchMotivo = input.motivo?.trim();
  const created: Movimentacao[] = Array.from(aggregated.entries()).map(([produtoId, quantidade]) => {
    const metaMotivo = itemMeta.get(produtoId)?.motivo || batchMotivo;
    return {
      id: genId('M'),
      data: now,
      tipo: input.tipo,
      produtoId,
      quantidade,
      colaboradorId: input.colaboradorId,
      fornecedorId: input.tipo === 'Entrada' ? input.fornecedorId : '',
      obs: input.obs.trim(),
      ...(metaMotivo ? { motivo: metaMotivo } : {}),
    };
  });

  const colab = db.colaboradores.find((c) => c.id === input.colaboradorId);
  const auditLog = appendAudit(
    db.auditLog ?? [],
    `${input.tipo} em lote`,
    'Movimentação',
    `${created.length} ${created.length === 1 ? 'item' : 'itens'} · Resp.: ${colab?.nome ?? '-'} · Data: ${formatDate(now)}`
  );

  return {
    ok: true,
    created,
    db: {
      ...db,
      categorias: nextCategorias,
      produtos: nextProdutos,
      movimentacoes: [...db.movimentacoes, ...created],
      auditLog,
    },
  };
}

export interface UpdateMovimentacaoPatch {
  data: string;
  tipo: TipoMovimentacao;
  quantidade: number;
  colaboradorId: string;
  fornecedorId: string;
  obs: string;
}

export type UpdateMovimentacaoResult =
  | { ok: true; db: WarehouseDB }
  | { ok: false; error: string };

export function updateMovimentacao(
  db: WarehouseDB,
  movId: string,
  patch: UpdateMovimentacaoPatch
): UpdateMovimentacaoResult {
  const existing = db.movimentacoes.find((m) => m.id === movId);
  if (!existing) {
    return { ok: false, error: 'Movimentação não encontrada.' };
  }
  const newQtd = Number(patch.quantidade);
  if (!Number.isFinite(newQtd) || newQtd <= 0) {
    return { ok: false, error: 'Informe uma quantidade maior que zero.' };
  }
  if (!patch.colaboradorId) {
    return { ok: false, error: 'Selecione o colaborador responsável.' };
  }

  let nextProdutos = db.produtos;
  const prod = db.produtos.find((p) => p.id === existing.produtoId);
  if (prod && (existing.tipo !== patch.tipo || Number(existing.quantidade) !== newQtd)) {
    // Revert old movement effect, then apply new effect
    const reverted =
      existing.tipo === 'Entrada'
        ? Number(prod.estoque) - Number(existing.quantidade)
        : Number(prod.estoque) + Number(existing.quantidade);
    const updatedStock = patch.tipo === 'Entrada' ? reverted + newQtd : reverted - newQtd;
    if (updatedStock < 0) {
      return {
        ok: false,
        error: `Alteração deixaria o saldo de "${prod.nome}" negativo (${formatQuantity(updatedStock)} ${prod.unidade}).`,
      };
    }
    const rounded = Math.round(updatedStock * 1000) / 1000;
    nextProdutos = db.produtos.map((p) => (p.id === prod.id ? { ...p, estoque: rounded } : p));
  }

  const nextMov: Movimentacao = {
    ...existing,
    data: patch.data || existing.data,
    tipo: patch.tipo,
    quantidade: newQtd,
    colaboradorId: patch.colaboradorId,
    fornecedorId: patch.tipo === 'Entrada' ? patch.fornecedorId : '',
    obs: patch.obs.trim(),
  };

  const auditLog = appendAudit(
    db.auditLog ?? [],
    'Movimentação editada',
    'Movimentação',
    `${prod?.sku ?? existing.produtoId} · ${nextMov.tipo} ${formatQuantity(newQtd)} · Data: ${formatDate(nextMov.data)}`
  );

  return {
    ok: true,
    db: {
      ...db,
      produtos: nextProdutos,
      movimentacoes: db.movimentacoes.map((m) => (m.id === movId ? nextMov : m)),
      auditLog,
    },
  };
}

export function rollbackMovimentacao(db: WarehouseDB, movId: string): WarehouseDB {
  const mov = db.movimentacoes.find((m) => m.id === movId);
  if (!mov) return db;

  const prod = db.produtos.find((p) => p.id === mov.produtoId);
  const nextProdutos = db.produtos.map((p) => {
    if (p.id !== mov.produtoId) return p;
    const estornado =
      mov.tipo === 'Entrada'
        ? Math.max(0, Number(p.estoque) - Number(mov.quantidade))
        : Number(p.estoque) + Number(mov.quantidade);
    return { ...p, estoque: Math.round(estornado * 1000) / 1000 };
  });

  const auditLog = appendAudit(
    db.auditLog ?? [],
    'Movimentação estornada',
    'Movimentação',
    `${mov.tipo} de ${formatQuantity(mov.quantidade)} ${prod?.unidade ?? ''} (${prod?.nome ?? 'removido'})`
  );

  return {
    ...db,
    produtos: nextProdutos,
    movimentacoes: db.movimentacoes.filter((m) => m.id !== movId),
    auditLog,
  };
}

// --- Empréstimos / Cautela de Ferramentas ---

export interface CreateEmprestimoInput {
  produtoId: string;
  colaboradorId: string;
  quantidade: number;
  dataRetirada: string;
  dataPrevisao: string;
  baixarEstoque: boolean;
  obs: string;
}

export function createEmprestimo(
  db: WarehouseDB,
  input: CreateEmprestimoInput
): { ok: true; db: WarehouseDB; created: Emprestimo } | { ok: false; error: string } {
  const qtd = Number(input.quantidade);
  if (!input.produtoId) return { ok: false, error: 'Selecione o material / equipamento.' };
  if (!input.colaboradorId) return { ok: false, error: 'Selecione o colaborador.' };
  if (!Number.isFinite(qtd) || qtd <= 0) return { ok: false, error: 'Quantidade inválida.' };

  const prod = db.produtos.find((p) => p.id === input.produtoId);
  if (!prod) return { ok: false, error: 'Material não encontrado.' };
  if (input.baixarEstoque && qtd > Number(prod.estoque)) {
    return {
      ok: false,
      error: `Saldo insuficiente para "${prod.nome}". Disponível: ${formatQuantity(prod.estoque)} ${prod.unidade}.`,
    };
  }

  const created: Emprestimo = {
    id: genId('EMP'),
    produtoId: input.produtoId,
    colaboradorId: input.colaboradorId,
    quantidade: qtd,
    dataRetirada: input.dataRetirada || todayISODate(),
    dataPrevisao: input.dataPrevisao || todayISODate(),
    status: 'Em aberto',
    baixarEstoque: input.baixarEstoque,
    obs: input.obs.trim(),
  };

  const nextProdutos = input.baixarEstoque
    ? db.produtos.map((p) =>
        p.id === prod.id
          ? { ...p, estoque: Math.round((Number(p.estoque) - qtd) * 1000) / 1000 }
          : p
      )
    : db.produtos;

  const colab = db.colaboradores.find((c) => c.id === input.colaboradorId);
  const auditLog = appendAudit(
    db.auditLog ?? [],
    'Cautela aberta',
    'Empréstimo',
    `${formatQuantity(qtd)} ${prod.unidade} de ${prod.nome} para ${colab?.nome ?? '-'}`
  );

  return {
    ok: true,
    created,
    db: {
      ...db,
      produtos: nextProdutos,
      emprestimos: [created, ...(db.emprestimos ?? [])],
      auditLog,
    },
  };
}

export function devolverEmprestimo(
  db: WarehouseDB,
  empId: string,
  dataDevolucao: string,
  condicaoDevolucao: string
): WarehouseDB {
  const emp = (db.emprestimos ?? []).find((e) => e.id === empId);
  if (!emp || emp.status === 'Devolvido') return db;

  const prod = db.produtos.find((p) => p.id === emp.produtoId);
  const nextProdutos = emp.baixarEstoque
    ? db.produtos.map((p) =>
        p.id === emp.produtoId
          ? { ...p, estoque: Math.round((Number(p.estoque) + Number(emp.quantidade)) * 1000) / 1000 }
          : p
      )
    : db.produtos;

  const nextEmps = (db.emprestimos ?? []).map((e) =>
    e.id === empId
      ? {
          ...e,
          status: 'Devolvido' as const,
          dataDevolucao: dataDevolucao || todayISODate(),
          condicaoDevolucao: condicaoDevolucao.trim(),
        }
      : e
  );

  const auditLog = appendAudit(
    db.auditLog ?? [],
    'Devolução registrada',
    'Empréstimo',
    `${formatQuantity(emp.quantidade)} ${prod?.unidade ?? ''} de ${prod?.nome ?? 'material'}`
  );

  return {
    ...db,
    produtos: nextProdutos,
    emprestimos: nextEmps,
    auditLog,
  };
}

// --- Inventário / Conferência de Estoque ---

export interface InventarioCountItem {
  produtoId: string;
  contado: number;
}

export function applyInventarioAdjustments(
  db: WarehouseDB,
  counts: InventarioCountItem[],
  responsavelId: string,
  obs: string,
  timestamp?: string
): { ok: true; db: WarehouseDB; registro: InventarioRegistro; adjustedCount: number } | { ok: false; error: string } {
  if (!counts.length) {
    return { ok: false, error: 'Informe a contagem de pelo menos um material.' };
  }

  const now = timestamp ?? new Date().toISOString();
  const invId = genId('INV');
  const colab = db.colaboradores.find((c) => c.id === responsavelId);
  const countMap = new Map<string, number>();
  for (const c of counts) {
    const val = Number(c.contado);
    if (!Number.isFinite(val) || val < 0) {
      return { ok: false, error: 'Todas as quantidades contadas devem ser zero ou maiores.' };
    }
    countMap.set(c.produtoId, Math.round(val * 1000) / 1000);
  }

  let divergencias = 0;
  let impactoValor = 0;
  const createdMovs: Movimentacao[] = [];

  const nextProdutos = db.produtos.map((p) => {
    const contado = countMap.get(p.id);
    if (contado === undefined) return p;
    const diff = Math.round((contado - Number(p.estoque)) * 1000) / 1000;
    if (diff === 0) return p;

    divergencias++;
    impactoValor += diff * Number(p.preco || 0);
    createdMovs.push({
      id: genId('M'),
      data: now,
      tipo: diff > 0 ? 'Entrada' : 'Saída',
      produtoId: p.id,
      quantidade: Math.abs(diff),
      colaboradorId: responsavelId || db.colaboradores[0]?.id || '',
      fornecedorId: '',
      obs: `Ajuste Inventário ${invId}${obs.trim() ? ` - ${obs.trim()}` : ''} (Sistema: ${formatQuantity(p.estoque)} → Contado: ${formatQuantity(contado)})`,
    });
    return { ...p, estoque: contado };
  });

  const registro: InventarioRegistro = {
    id: invId,
    data: now,
    responsavel: colab?.nome ?? 'Almoxarifado',
    totalItens: countMap.size,
    divergencias,
    impactoValor: Math.round(impactoValor * 100) / 100,
    obs: obs.trim(),
  };

  const auditLog = appendAudit(
    db.auditLog ?? [],
    'Inventário aplicado',
    'Inventário',
    `${invId} · ${countMap.size} itens conferidos · ${divergencias} ${divergencias === 1 ? 'divergência' : 'divergências'}`
  );

  return {
    ok: true,
    registro,
    adjustedCount: divergencias,
    db: {
      ...db,
      produtos: nextProdutos,
      movimentacoes: [...db.movimentacoes, ...createdMovs],
      inventarios: [registro, ...(db.inventarios ?? [])],
      auditLog,
    },
  };
}

// --- Spreadsheet Import / Merge ---

export interface ImportFieldSpec {
  field: string;
  label: string;
  aliases: string[];
  required?: boolean;
}

export const IMPORT_FIELD_SPECS: Record<ImportTarget, ImportFieldSpec[]> = {
  produtos: [
    {
      field: 'sku',
      label: 'Código / SKU',
      required: true,
      aliases: [
        'sku',
        'codigo',
        'cod',
        'codmaterial',
        'codproduto',
        'codigomaterial',
        'codigodomaterial',
        'codigoproduto',
        'codigodoproduto',
        'codigointerno',
        'codinterno',
        'cdmaterial',
        'cdproduto',
        'referencia',
        'ref',
        'partnumber',
      ],
    },
    {
      field: 'codigoBarras',
      label: 'Código de barras / EAN',
      aliases: [
        'codigobarras',
        'codigodebarras',
        'ean',
        'ean13',
        'gtin',
        'barcode',
        'barras',
        'codbarras',
      ],
    },
    {
      field: 'nome',
      label: 'Nome / Descrição',
      required: true,
      aliases: [
        'nome',
        'material',
        'produto',
        'descricao',
        'nomematerial',
        'nomeproduto',
        'descricaomaterial',
        'descricaoproduto',
        'dsmaterial',
        'dsproduto',
        'nmmaterial',
        'nmproduto',
        'item',
      ],
    },
    {
      field: 'categoria',
      label: 'Categoria',
      aliases: ['categoria', 'grupo', 'tipo', 'familia', 'classe'],
    },
    {
      field: 'unidade',
      label: 'Unidade',
      aliases: ['unidade', 'un', 'medida', 'und', 'unid', 'um', 'unidademedida'],
    },
    {
      field: 'estoque',
      label: 'Estoque atual',
      aliases: [
        'estoque',
        'estoqueatual',
        'quantidade',
        'qtd',
        'saldo',
        'saldoatual',
        'qtdatual',
        'qtestoque',
      ],
    },
    {
      field: 'minimo',
      label: 'Estoque mínimo',
      aliases: ['minimo', 'estoqueminimo', 'qtdminima', 'saldominimo', 'qtminima'],
    },
    {
      field: 'preco',
      label: 'Preço unitário',
      aliases: ['preco', 'precounitario', 'valor', 'valorunitario', 'custo', 'custounitario'],
    },
    {
      field: 'local',
      label: 'Localização',
      aliases: ['local', 'localizacao', 'prateleira', 'endereco', 'almoxarifado', 'posicao'],
    },
    {
      field: 'lote',
      label: 'Lote',
      aliases: ['lote', 'batch', 'loteca'],
    },
    {
      field: 'validade',
      label: 'Validade do material',
      aliases: ['validade', 'vencimento', 'datavalidade', 'datadevalidade', 'datavencimento'],
    },
    {
      field: 'ca',
      label: 'CA (EPI / EPC)',
      aliases: ['ca', 'nrca', 'numca', 'numeroca', 'codigoca', 'certificadoaprovacao', 'certificado'],
    },
    {
      field: 'validadeCa',
      label: 'Validade do CA',
      aliases: [
        'validadeca',
        'validadedoca',
        'vencimentoca',
        'vencimentodoca',
        'dtvalidadeca',
        'datavalidadeca',
        'previsaoca',
      ],
    },
    {
      field: 'dataCadastro',
      label: 'Data de cadastro',
      aliases: ['datacadastro', 'datadecadastro', 'cadastro', 'criadoem', 'dtcadastro', 'data'],
    },
    {
      field: 'id',
      label: 'ID interno (opcional)',
      aliases: ['id', 'idproduto', 'idmaterial', 'uuid'],
    },
  ],
  colaboradores: [
    {
      field: 'matricula',
      label: 'Matrícula',
      required: true,
      aliases: [
        'matricula',
        'nrmatricula',
        'nummatricula',
        'numeromatricula',
        'matriculafuncional',
        'matriculafuncionario',
        'cracha',
        'mat',
        'chapa',
        're',
        'funcional',
        'registro',
        'codigocolaborador',
        'codcolaborador',
        'codigofuncionario',
        'codfuncionario',
        'cdfuncionario',
        'cdcolaborador',
        'codigo',
      ],
    },
    {
      field: 'nome',
      label: 'Nome completo',
      required: true,
      aliases: [
        'nome',
        'nomecompleto',
        'colaborador',
        'funcionario',
        'nomecolaborador',
        'nomefuncionario',
        'nmcolaborador',
        'nmfuncionario',
        'empregado',
      ],
    },
    {
      field: 'setor',
      label: 'Setor / Departamento',
      aliases: [
        'setor',
        'departamento',
        'area',
        'centrocusto',
        'lotacao',
        'secao',
        'divisao',
        'unidade',
      ],
    },
    {
      field: 'cargo',
      label: 'Cargo / Função',
      aliases: ['cargo', 'funcao', 'ocupacao', 'atividade', 'posto'],
    },
    {
      field: 'contato',
      label: 'Contato / Telefone',
      aliases: ['contato', 'telefone', 'telefonewhatsapp', 'celular', 'fone', 'whatsapp', 'ramal', 'email'],
    },
    {
      field: 'status',
      label: 'Status',
      aliases: ['status', 'situacao', 'ativo', 'estadocolaborador', 'stcolaborador'],
    },
    {
      field: 'dataCadastro',
      label: 'Data de cadastro',
      aliases: [
        'datacadastro',
        'datadecadastro',
        'cadastro',
        'admissao',
        'dataadmissao',
        'dtadmissao',
        'dtcadastro',
        'data',
      ],
    },
    {
      field: 'numBotina',
      label: 'Nº. Botina',
      aliases: [
        'numbotina',
        'nrbotina',
        'nbotina',
        'nobotina',
        'botina',
        'calcado',
        'numerobotina',
        'tamanhobotina',
        'tambotina',
      ],
    },
    {
      field: 'numCalca',
      label: 'Nº. Calça',
      aliases: [
        'numcalca',
        'nrcalca',
        'ncalca',
        'nocalca',
        'calca',
        'numerocalca',
        'tamanhocalca',
        'tamcalca',
      ],
    },
    {
      field: 'numCamisa',
      label: 'Nº. Camisa',
      aliases: [
        'numcamisa',
        'nrcamisa',
        'ncamisa',
        'nocamisa',
        'camisa',
        'numerocamisa',
        'tamanhocamisa',
        'tamcamisa',
      ],
    },
    {
      field: 'dataDemissao',
      label: 'Data Demissão',
      aliases: ['datademissao', 'demissao', 'dtdemissao', 'datadesligamento', 'desligamento'],
    },
    {
      field: 'id',
      label: 'ID interno (opcional)',
      aliases: ['id', 'idcolaborador', 'idfuncionario', 'uuid'],
    },
  ],
  fornecedores: [
    {
      field: 'cnpj',
      label: 'CNPJ / CPF',
      required: true,
      aliases: ['cnpj', 'cpfcnpj', 'cnpjcpf', 'documento', 'nrcnpj', 'inscricao'],
    },
    {
      field: 'nome',
      label: 'Razão social / Nome',
      required: true,
      aliases: [
        'nome',
        'razaosocial',
        'nomefantasia',
        'fornecedor',
        'empresa',
        'nomefornecedor',
        'nmfornecedor',
      ],
    },
    {
      field: 'categoria',
      label: 'Categoria',
      aliases: ['categoria', 'segmento', 'ramo', 'grupo'],
    },
    {
      field: 'contato',
      label: 'Pessoa de contato',
      aliases: ['contato', 'vendedor', 'responsavel', 'representante'],
    },
    {
      field: 'telefone',
      label: 'Telefone',
      aliases: ['telefone', 'fone', 'celular', 'whatsapp', 'telefonewhatsapp', 'tel'],
    },
    {
      field: 'email',
      label: 'E-mail',
      aliases: ['email', 'mail', 'correio'],
    },
    {
      field: 'site',
      label: 'Site / Loja online',
      aliases: ['site', 'website', 'url', 'loja', 'lojaonline'],
    },
    {
      field: 'dataCadastro',
      label: 'Data de cadastro',
      aliases: ['datacadastro', 'datadecadastro', 'cadastro', 'dtcadastro', 'data'],
    },
    {
      field: 'id',
      label: 'ID interno (opcional)',
      aliases: ['id', 'idfornecedor', 'uuid'],
    },
  ],
  movimentacoes: [
    {
      field: 'data',
      label: 'Data / Hora',
      aliases: [
        'data',
        'datahora',
        'datamovimentacao',
        'dtmovimentacao',
        'dataentrega',
        'dataretirada',
        'dtentrega',
        'emissao',
        'criadoem',
      ],
    },
    {
      field: 'tipo',
      label: 'Tipo (Entrada / Saída)',
      aliases: ['tipo', 'tipomovimentacao', 'movimento', 'operacao', 'natureza'],
    },
    {
      field: 'produtoSku',
      label: 'SKU / Cód. Material',
      aliases: ['sku', 'codmaterial', 'codproduto', 'codigomaterial', 'codigoproduto', 'codigo', 'cod'],
    },
    {
      field: 'produtoEan',
      label: 'EAN / Cód. Barras',
      aliases: ['codigobarras', 'codigodebarras', 'ean', 'ean13', 'gtin', 'barcode'],
    },
    {
      field: 'produtoNome',
      label: 'Material / EPI / EPC',
      required: true,
      aliases: [
        'material',
        'produto',
        'nomematerial',
        'nomeproduto',
        'descricaomaterial',
        'descricao',
        'epifornecido',
        'epcfornecido',
        'epi',
        'epc',
        'item',
        'nome',
      ],
    },
    {
      field: 'quantidade',
      label: 'Quantidade',
      aliases: ['quantidade', 'qtd', 'qtde', 'qt', 'quant'],
    },
    {
      field: 'colaboradorMatricula',
      label: 'Matrícula Colaborador',
      aliases: [
        'matricula',
        'nrmatricula',
        'nummatricula',
        'matriculacolaborador',
        'codcolaborador',
        'codigocolaborador',
        'mat',
        'chapa',
      ],
    },
    {
      field: 'colaboradorNome',
      label: 'Colaborador / Recebedor',
      aliases: [
        'colaborador',
        'funcionario',
        'nomecolaborador',
        'nomefuncionario',
        'destinatario',
        'recebedor',
        'solicitante',
      ],
    },
    {
      field: 'fornecedorCnpj',
      label: 'CNPJ Fornecedor',
      aliases: ['cnpjfornecedor', 'cnpj'],
    },
    {
      field: 'fornecedorNome',
      label: 'Fornecedor',
      aliases: ['fornecedor', 'nomefornecedor', 'razaosocial'],
    },
    {
      field: 'motivo',
      label: 'Motivo (FOR_001)',
      aliases: ['motivo', 'codigomotivo', 'justificativa', 'ocorrencia'],
    },
    {
      field: 'ca',
      label: 'CA (opcional)',
      aliases: ['ca', 'nrca', 'numca', 'numeroca', 'codigoca'],
    },
    {
      field: 'validadeCa',
      label: 'Validade do CA (opcional)',
      aliases: ['validadeca', 'validadedoca', 'vencimentoca', 'dtvalidadeca'],
    },
    {
      field: 'obs',
      label: 'Observação / OS / NF',
      aliases: ['obs', 'observacao', 'observacoes', 'historico', 'nota', 'nf', 'notafiscal', 'os', 'detalhe'],
    },
    {
      field: 'id',
      label: 'ID interno (opcional)',
      aliases: ['id', 'idmovimentacao', 'uuid'],
    },
  ],
};

function stripDbPrefix(normKey: string): string {
  return normKey.replace(/^(?:nr|nu|nm|no|ds|de|dt|vl|qt|st|fl|tb)/, '');
}

export function detectImportColumnMap(
  headers: string[],
  target: ImportTarget
): Record<string, string> {
  const specs = IMPORT_FIELD_SPECS[target];
  const map: Record<string, string> = {};
  const usedHeaders = new Set<string>();
  const normHeaders = headers.map((h) => ({
    raw: h,
    norm: normalizeKey(h),
    stripped: stripDbPrefix(normalizeKey(h)),
  }));

  // Pass 1: exact normalized alias priority match
  for (const spec of specs) {
    let matched = '';
    for (const alias of spec.aliases) {
      const hit = normHeaders.find(
        (h) => !usedHeaders.has(h.raw) && h.norm === alias
      );
      if (hit) {
        matched = hit.raw;
        break;
      }
    }
    if (matched) {
      map[spec.field] = matched;
      usedHeaders.add(matched);
    }
  }

  // Pass 2: prefix-stripped SQL/ERP headers (e.g. NR_MATRICULA, NM_COLABORADOR)
  for (const spec of specs) {
    if (map[spec.field]) continue;
    let matched = '';
    for (const alias of spec.aliases) {
      const hit = normHeaders.find(
        (h) => !usedHeaders.has(h.raw) && h.stripped && h.stripped === alias
      );
      if (hit) {
        matched = hit.raw;
        break;
      }
    }
    if (matched) {
      map[spec.field] = matched;
      usedHeaders.add(matched);
    }
  }

  return map;
}

function readMappedCell(
  row: Record<string, unknown>,
  normRow: Record<string, unknown>,
  columnName: string | undefined,
  aliases: string[],
  fallback = ''
): string {
  if (columnName !== undefined) {
    if (!columnName) return fallback;
    const val = row[columnName];
    if (val !== undefined && val !== null) {
      const s = String(val).trim();
      return s !== '' ? s : fallback;
    }
    return fallback;
  }

  for (const key of aliases) {
    const val = normRow[key];
    if (val !== undefined && val !== null && String(val).trim() !== '') {
      return String(val).trim();
    }
  }
  return fallback;
}

function mapImportedStatus(rawValue: string): 'Ativo' | 'Inativo' {
  const norm = normalizeText(rawValue);
  if (
    norm === 'inativo' ||
    norm === 'desligado' ||
    norm === 'demitido' ||
    norm === 'afastado' ||
    norm === 'bloqueado' ||
    norm === '0' ||
    norm === 'nao' ||
    norm === 'n' ||
    norm === 'false'
  ) {
    return 'Inativo';
  }
  return 'Ativo';
}

const IMPORTED_PRESENT_FIELDS = Symbol('importedPresentFields');

type TrackedImportRow<T> = T & { [IMPORTED_PRESENT_FIELDS]?: Set<string> };

function attachPresentFields<T extends object>(item: T, fields: Set<string>): T {
  Object.defineProperty(item, IMPORTED_PRESENT_FIELDS, {
    value: fields,
    enumerable: false,
    configurable: true,
  });
  return item;
}

function getPresentFields(item: object): Set<string> | undefined {
  return (item as TrackedImportRow<object>)[IMPORTED_PRESENT_FIELDS];
}

function mapImportedMovimentacaoTipo(rawValue: string): TipoMovimentacao {
  const norm = normalizeText(rawValue);
  if (
    norm === 'entrada' ||
    norm === 'compra' ||
    norm === 'devolucao' ||
    norm === 'estorno' ||
    norm === 'e' ||
    norm === 'in'
  ) {
    return 'Entrada';
  }
  return 'Saída';
}

export function mapImportedRows(
  rawList: Record<string, unknown>[],
  target: ImportTarget,
  columnMap?: Record<string, string>
): ImportedRow[] {
  const mapped: ImportedRow[] = [];
  if (!rawList.length) return mapped;

  const detectedMap =
    columnMap ??
    detectImportColumnMap(
      Array.from(
        new Set(
          rawList.flatMap((r) => (r && typeof r === 'object' ? Object.keys(r) : []))
        )
      ),
      target
    );

  const specs = Object.fromEntries(
    IMPORT_FIELD_SPECS[target].map((s) => [s.field, s.aliases])
  );

  rawList.forEach((row) => {
    if (!row || typeof row !== 'object') return;
    const norm: Record<string, unknown> = {};
    Object.keys(row).forEach((k) => {
      norm[normalizeKey(k)] = row[k];
    });

    const presentFields = new Set<string>();
    const hasMappedCell = (field: string): boolean => {
      const colName = detectedMap[field];
      if (colName !== undefined) {
        if (!colName) return false;
        const v = row[colName];
        return v !== undefined && v !== null && String(v).trim() !== '';
      }
      for (const alias of specs[field] ?? []) {
        const v = norm[alias];
        if (v !== undefined && v !== null && String(v).trim() !== '') return true;
      }
      return false;
    };

    const getField = (field: string, fallback = '') => {
      if (hasMappedCell(field)) presentFields.add(field);
      return readMappedCell(row, norm, detectedMap[field], specs[field] ?? [], fallback);
    };

    if (target === 'produtos') {
      const nome = getField('nome');
      if (!nome) return;
      const rawId = getField('id');
      const rawCad = getField('dataCadastro');
      const rawVal = getField('validade');
      const rawCa = getField('ca');
      const rawValCa = getField('validadeCa');
      const rawEstoque = getField('estoque', '0');
      const rawMinimo = getField('minimo', '5');
      const rawPreco = getField('preco', '0');
      const item: NewProdutoRow = {
        ...(rawId ? { id: rawId } : {}),
        sku: getField('sku'),
        codigoBarras: getField('codigoBarras'),
        nome,
        categoria: getField('categoria', 'Geral'),
        unidade: getField('unidade', 'UN'),
        estoque: Math.max(0, parseNumberBR(rawEstoque, 0)),
        minimo: Math.max(0, parseNumberBR(rawMinimo, 5)),
        preco: Math.max(0, parseNumberBR(rawPreco, 0)),
        local: getField('local'),
        lote: getField('lote'),
        validade: parseFlexibleDateToISO(rawVal),
        ...(rawCa ? { ca: rawCa } : {}),
        ...(rawValCa ? { validadeCa: parseFlexibleDateToISO(rawValCa) } : {}),
        dataCadastro: parseFlexibleDateToISO(rawCad),
      };
      mapped.push(attachPresentFields(item, presentFields));
    } else if (target === 'colaboradores') {
      const nome = getField('nome');
      if (!nome) return;
      const rawId = getField('id');
      const rawCad = getField('dataCadastro');
      const rawStatus = getField('status', 'Ativo');
      const rawBotina = getField('numBotina');
      const rawCalca = getField('numCalca');
      const rawCamisa = getField('numCamisa');
      const rawDemissao = getField('dataDemissao');
      const item: NewColaboradorRow = {
        ...(rawId ? { id: rawId } : {}),
        matricula: getField('matricula'),
        nome,
        setor: getField('setor', 'Operacional'),
        cargo: getField('cargo', 'Colaborador'),
        contato: getField('contato'),
        status: mapImportedStatus(rawStatus),
        dataCadastro: parseFlexibleDateToISO(rawCad),
        ...(rawBotina ? { numBotina: rawBotina } : {}),
        ...(rawCalca ? { numCalca: rawCalca } : {}),
        ...(rawCamisa ? { numCamisa: rawCamisa } : {}),
        ...(rawDemissao ? { dataDemissao: parseFlexibleDateToISO(rawDemissao) } : {}),
      };
      mapped.push(attachPresentFields(item, presentFields));
    } else if (target === 'fornecedores') {
      const nome = getField('nome');
      if (!nome) return;
      const rawId = getField('id');
      const rawCad = getField('dataCadastro');
      const rawSite = getField('site');
      const item: NewFornecedorRow = {
        ...(rawId ? { id: rawId } : {}),
        cnpj: getField('cnpj', 'Não informado'),
        nome,
        categoria: getField('categoria', 'Geral'),
        contato: getField('contato'),
        telefone: getField('telefone'),
        email: getField('email'),
        ...(rawSite ? { site: rawSite } : {}),
        dataCadastro: parseFlexibleDateToISO(rawCad),
      };
      mapped.push(attachPresentFields(item, presentFields));
    } else if (target === 'movimentacoes') {
      const produtoSku = getField('produtoSku');
      const produtoEan = getField('produtoEan');
      const produtoNome = getField('produtoNome');
      const produtoIdDirect =
        typeof row.produtoId === 'string' ? row.produtoId.trim() : '';
      if (!produtoNome && !produtoSku && !produtoEan && !produtoIdDirect) return;

      const rawId = getField('id');
      const rawData = getField('data');
      const rawTipo = getField('tipo', 'Saída');
      const rawQtd = getField('quantidade', '1');
      const rawColabMat = getField('colaboradorMatricula');
      const rawColabNome = getField('colaboradorNome');
      const colabIdDirect =
        typeof row.colaboradorId === 'string' ? row.colaboradorId.trim() : '';
      const rawFornCnpj = getField('fornecedorCnpj');
      const rawFornNome = getField('fornecedorNome');
      const fornIdDirect =
        typeof row.fornecedorId === 'string' ? row.fornecedorId.trim() : '';
      const rawMotivo = getField('motivo');
      const rawCa = getField('ca');
      const rawValCa = getField('validadeCa');
      const rawObs = getField('obs');

      const qtdNum = parseNumberBR(rawQtd, 1);
      const item: NewMovimentacaoImportRow = {
        ...(rawId ? { id: rawId } : {}),
        data: parseFlexibleDateTimeToISO(rawData) || new Date().toISOString(),
        tipo: mapImportedMovimentacaoTipo(rawTipo),
        ...(produtoIdDirect ? { produtoId: produtoIdDirect } : {}),
        ...(produtoSku ? { produtoSku } : {}),
        ...(produtoEan ? { produtoEan } : {}),
        ...(produtoNome ? { produtoNome } : {}),
        quantidade: qtdNum > 0 ? qtdNum : 1,
        ...(colabIdDirect ? { colaboradorId: colabIdDirect } : {}),
        ...(rawColabMat ? { colaboradorMatricula: rawColabMat } : {}),
        ...(rawColabNome ? { colaboradorNome: rawColabNome } : {}),
        ...(fornIdDirect ? { fornecedorId: fornIdDirect } : {}),
        ...(rawFornCnpj ? { fornecedorCnpj: rawFornCnpj } : {}),
        ...(rawFornNome ? { fornecedorNome: rawFornNome } : {}),
        ...(rawMotivo ? { motivo: rawMotivo } : {}),
        ...(rawCa ? { ca: rawCa } : {}),
        ...(rawValCa ? { validadeCa: parseFlexibleDateToISO(rawValCa) } : {}),
        obs: rawObs,
      };
      mapped.push(attachPresentFields(item, presentFields));
    }
  });

  return mapped;
}

function buildPartialUpdate<T extends object>(
  existing: T,
  incoming: Partial<T>,
  present: Set<string> | undefined
): Partial<T> {
  if (!present) return incoming;
  const patch: Record<string, unknown> = {};
  for (const key of Object.keys(incoming) as Array<keyof T & string>) {
    if (key === 'id') continue;
    if (present.has(key)) {
      const val = incoming[key];
      if (val !== undefined) patch[key] = val;
    } else if (existing[key] === undefined) {
      patch[key] = incoming[key];
    }
  }
  return patch as Partial<T>;
}

export function mergeImportedRows(
  db: WarehouseDB,
  target: ImportTarget,
  rows: ImportedRow[],
  upsert: boolean,
  opts?: { adjustStock?: boolean }
): { db: WarehouseDB; inseridos: number; atualizados: number; ignorados: number } {
  let inseridos = 0;
  let atualizados = 0;
  let ignorados = 0;

  const categorias = [...db.categorias];
  const setores = [...db.setores];

  if (target === 'produtos') {
    const produtos = [...db.produtos];
    (rows as NewProdutoRow[]).forEach((item) => {
      const present = getPresentFields(item);
      if (item.categoria && (!present || present.has('categoria')) && !categorias.includes(item.categoria)) {
        categorias.push(item.categoria);
      }
      const cleanSku = item.sku.trim().toLowerCase();
      const existingIdx = produtos.findIndex(
        (p) =>
          (item.id && p.id === item.id) ||
          (cleanSku !== '' && p.sku.trim().toLowerCase() === cleanSku)
      );
      if (existingIdx >= 0) {
        if (upsert) {
          const patch = buildPartialUpdate(produtos[existingIdx], item, present);
          produtos[existingIdx] = {
            ...produtos[existingIdx],
            ...patch,
            id: item.id || produtos[existingIdx].id,
            dataCadastro:
              (present?.has('dataCadastro') ? item.dataCadastro : undefined) ||
              item.dataCadastro ||
              produtos[existingIdx].dataCadastro,
          };
          atualizados++;
        } else {
          ignorados++;
        }
      } else {
        produtos.push({ ...item, id: item.id || genId('P') });
        inseridos++;
      }
    });
    return {
      db: { ...db, produtos, categorias },
      inseridos,
      atualizados,
      ignorados,
    };
  }

  if (target === 'colaboradores') {
    const colaboradores = [...db.colaboradores];
    (rows as NewColaboradorRow[]).forEach((item) => {
      const present = getPresentFields(item);
      if (item.setor && (!present || present.has('setor')) && !setores.includes(item.setor)) {
        setores.push(item.setor);
      }
      const cleanMat = item.matricula.trim().toLowerCase();
      const existingIdx = colaboradores.findIndex(
        (c) =>
          (item.id && c.id === item.id) ||
          (cleanMat !== '' && c.matricula.trim().toLowerCase() === cleanMat)
      );
      if (existingIdx >= 0) {
        if (upsert) {
          const patch = buildPartialUpdate(colaboradores[existingIdx], item, present);
          colaboradores[existingIdx] = {
            ...colaboradores[existingIdx],
            ...patch,
            id: item.id || colaboradores[existingIdx].id,
            dataCadastro:
              (present?.has('dataCadastro') ? item.dataCadastro : undefined) ||
              item.dataCadastro ||
              colaboradores[existingIdx].dataCadastro,
          };
          atualizados++;
        } else {
          ignorados++;
        }
      } else {
        colaboradores.push({ ...item, id: item.id || genId('C') });
        inseridos++;
      }
    });
    return {
      db: { ...db, colaboradores, setores },
      inseridos,
      atualizados,
      ignorados,
    };
  }

  if (target === 'fornecedores') {
    const fornecedores = [...db.fornecedores];
    (rows as NewFornecedorRow[]).forEach((item) => {
      const present = getPresentFields(item);
      if (item.categoria && (!present || present.has('categoria')) && !categorias.includes(item.categoria)) {
        categorias.push(item.categoria);
      }
      const cleanCnpj = item.cnpj.replace(/\D/g, '');
      const existingIdx = fornecedores.findIndex(
        (f) =>
          (item.id && f.id === item.id) ||
          (cleanCnpj !== '' && f.cnpj.replace(/\D/g, '') === cleanCnpj)
      );
      if (existingIdx >= 0) {
        if (upsert) {
          const patch = buildPartialUpdate(fornecedores[existingIdx], item, present);
          fornecedores[existingIdx] = {
            ...fornecedores[existingIdx],
            ...patch,
            id: item.id || fornecedores[existingIdx].id,
            dataCadastro:
              (present?.has('dataCadastro') ? item.dataCadastro : undefined) ||
              item.dataCadastro ||
              fornecedores[existingIdx].dataCadastro,
          };
          atualizados++;
        } else {
          ignorados++;
        }
      } else {
        fornecedores.push({ ...item, id: item.id || genId('F') });
        inseridos++;
      }
    });

    return {
      db: { ...db, fornecedores, categorias },
      inseridos,
      atualizados,
      ignorados,
    };
  }

  // target === 'movimentacoes'
  const produtos = [...db.produtos];
  const movimentacoes = [...db.movimentacoes];
  const adjustStock = Boolean(opts?.adjustStock);

  const findProdutoIdx = (row: NewMovimentacaoImportRow): number => {
    if (row.produtoId) {
      const byId = produtos.findIndex((p) => p.id === row.produtoId);
      if (byId >= 0) return byId;
    }
    if (row.produtoSku) {
      const skuLow = row.produtoSku.trim().toLowerCase();
      const bySku = produtos.findIndex((p) => p.sku.trim().toLowerCase() === skuLow);
      if (bySku >= 0) return bySku;
    }
    if (row.produtoEan) {
      const eanNorm = row.produtoEan.replace(/\D/g, '').replace(/^0+/, '');
      const byEan = produtos.findIndex((p) => {
        const bar = (p.codigoBarras ?? '').trim();
        return (
          bar === row.produtoEan?.trim() ||
          (eanNorm.length >= 6 && bar.replace(/\D/g, '').replace(/^0+/, '') === eanNorm)
        );
      });
      if (byEan >= 0) return byEan;
    }
    if (row.produtoNome) {
      const normName = normalizeText(row.produtoNome);
      const byName = produtos.findIndex((p) => normalizeText(p.nome) === normName);
      if (byName >= 0) return byName;
    }
    return -1;
  };

  const findColaboradorId = (row: NewMovimentacaoImportRow): string => {
    if (row.colaboradorId && db.colaboradores.some((c) => c.id === row.colaboradorId)) {
      return row.colaboradorId;
    }
    if (row.colaboradorMatricula) {
      const matTrim = row.colaboradorMatricula.trim().toLowerCase();
      const exact = db.colaboradores.find((c) => c.matricula.trim().toLowerCase() === matTrim);
      if (exact) return exact.id;
      const matNoZero = matTrim.replace(/^0+/, '');
      if (matNoZero) {
        const noZeroHit = db.colaboradores.find(
          (c) => c.matricula.trim().toLowerCase().replace(/^0+/, '') === matNoZero
        );
        if (noZeroHit) return noZeroHit.id;
      }
    }
    if (row.colaboradorNome) {
      const normName = normalizeText(row.colaboradorNome);
      const byName = db.colaboradores.find((c) => normalizeText(c.nome) === normName);
      if (byName) return byName.id;
    }
    return '';
  };

  const findFornecedorId = (row: NewMovimentacaoImportRow): string => {
    if (row.fornecedorId && db.fornecedores.some((f) => f.id === row.fornecedorId)) {
      return row.fornecedorId;
    }
    if (row.fornecedorCnpj) {
      const clean = row.fornecedorCnpj.replace(/\D/g, '');
      const byCnpj = db.fornecedores.find((f) => f.cnpj.replace(/\D/g, '') === clean);
      if (byCnpj) return byCnpj.id;
    }
    if (row.fornecedorNome) {
      const normName = normalizeText(row.fornecedorNome);
      const byName = db.fornecedores.find((f) => normalizeText(f.nome) === normName);
      if (byName) return byName.id;
    }
    return '';
  };

  (rows as NewMovimentacaoImportRow[]).forEach((row) => {
    const prodIdx = findProdutoIdx(row);
    if (prodIdx < 0) {
      ignorados++;
      return;
    }
    const prod = produtos[prodIdx];
    const colabId = findColaboradorId(row);
    const fornId = row.tipo === 'Entrada' ? findFornecedorId(row) : '';

    // Enrich product CA / Validade CA if imported movement carries them and product lacks them
    if ((row.ca && !prod.ca) || (row.validadeCa && !prod.validadeCa)) {
      produtos[prodIdx] = {
        ...prod,
        ...(row.ca && !prod.ca ? { ca: row.ca } : {}),
        ...(row.validadeCa && !prod.validadeCa ? { validadeCa: row.validadeCa } : {}),
      };
    }

    const existingIdx = row.id ? movimentacoes.findIndex((m) => m.id === row.id) : -1;
    const movRecord: Movimentacao = {
      id: row.id || genId('M'),
      data: row.data || new Date().toISOString(),
      tipo: row.tipo,
      produtoId: prod.id,
      quantidade: Number(row.quantidade || 1),
      colaboradorId: colabId,
      fornecedorId: fornId,
      obs: row.obs || '',
      ...(row.motivo ? { motivo: row.motivo } : {}),
    };

    if (existingIdx >= 0) {
      if (upsert) {
        movimentacoes[existingIdx] = movRecord;
        atualizados++;
      } else {
        ignorados++;
      }
      return;
    }

    movimentacoes.push(movRecord);
    if (adjustStock) {
      const delta = row.tipo === 'Entrada' ? movRecord.quantidade : -movRecord.quantidade;
      const nextEst = Math.max(0, Math.round((Number(produtos[prodIdx].estoque) + delta) * 1000) / 1000);
      produtos[prodIdx] = { ...produtos[prodIdx], estoque: nextEst };
    }
    inseridos++;
  });

  return {
    db: { ...db, produtos, movimentacoes },
    inseridos,
    atualizados,
    ignorados,
  };
}

export function suggestImportTargetForSheet(
  sheetName: string,
  headers: string[]
): ImportTarget | null {
  const s = normalizeText(sheetName);
  if (s.includes('mov') || s.includes('saida') || s.includes('entrada') || s.includes('historico') || s.includes('entrega')) {
    return 'movimentacoes';
  }
  if (s.includes('colab') || s.includes('func') || s.includes('equipe') || s.includes('empregad')) {
    return 'colaboradores';
  }
  if (s.includes('fornec') || s.includes('parceir')) {
    return 'fornecedores';
  }
  if (s.includes('prod') || s.includes('materi') || s.includes('estoq') || s.includes('epi') || s.includes('epc')) {
    return 'produtos';
  }

  const normHeaders = new Set(headers.map((h) => normalizeKey(h)));
  const hasMovColab =
    normHeaders.has('colaborador') ||
    normHeaders.has('nomecolaborador') ||
    normHeaders.has('funcionario') ||
    normHeaders.has('nomefuncionario') ||
    normHeaders.has('recebedor') ||
    normHeaders.has('matricula') ||
    normHeaders.has('nrmatricula');
  const hasMovItem =
    normHeaders.has('quantidade') ||
    normHeaders.has('qtd') ||
    normHeaders.has('qtde') ||
    normHeaders.has('epifornecido') ||
    normHeaders.has('dataentrega') ||
    normHeaders.has('datamovimentacao');

  if (hasMovItem && (hasMovColab || normHeaders.has('tipo'))) {
    return 'movimentacoes';
  }
  if (
    (normHeaders.has('matricula') || normHeaders.has('nrmatricula')) &&
    (normHeaders.has('cargo') || normHeaders.has('setor') || normHeaders.has('nbotina') || normHeaders.has('numbotina')) &&
    !normHeaders.has('quantidade') &&
    !normHeaders.has('qtd')
  ) {
    return 'colaboradores';
  }
  if (normHeaders.has('cnpj') || normHeaders.has('razaosocial')) {
    return 'fornecedores';
  }
  if (normHeaders.has('sku') || normHeaders.has('estoque') || normHeaders.has('minimo') || normHeaders.has('codigobarras')) {
    return 'produtos';
  }
  return null;
}

export function normalizeOriginalJsonDatabase(parsed: unknown): Partial<WarehouseDB> | null {
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
  const rootObj = parsed as Record<string, unknown>;
  const container =
    rootObj.data && typeof rootObj.data === 'object' && !Array.isArray(rootObj.data)
      ? (rootObj.data as Record<string, unknown>)
      : rootObj;

  const pickArray = (keys: string[]): Record<string, unknown>[] | null => {
    for (const k of keys) {
      const val = container[k];
      if (Array.isArray(val)) {
        return val.filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'));
      }
    }
    return null;
  };

  const rawProdutos = pickArray(['produtos', 'materiais', 'items', 'itens', 'estoque']);
  const rawColabs = pickArray(['colaboradores', 'funcionarios', 'equipe', 'empregados']);
  const rawForns = pickArray(['fornecedores', 'parceiros']);
  const rawMovs = pickArray(['movimentacoes', 'movimentos', 'saidas', 'entregas', 'historico']);
  const rawEmps = pickArray(['emprestimos', 'cautelas']);

  if (!rawProdutos && !rawColabs && !rawForns && !rawMovs) return null;

  const isAlreadyCanonical =
    Array.isArray(container.produtos) &&
    Array.isArray(container.colaboradores) &&
    (container.produtos.length === 0 || 'sku' in (container.produtos[0] as object));

  if (isAlreadyCanonical) {
    return container as Partial<WarehouseDB>;
  }

  let built: WarehouseDB = {
    produtos: [],
    colaboradores: [],
    fornecedores: [],
    movimentacoes: [],
    emprestimos: (rawEmps as unknown as Emprestimo[]) ?? [],
    inventarios: Array.isArray(container.inventarios)
      ? (container.inventarios as InventarioRegistro[])
      : [],
    auditLog: Array.isArray(container.auditLog) ? (container.auditLog as AuditEntry[]) : [],
    categorias: Array.isArray(container.categorias)
      ? (container.categorias as string[])
      : ['Geral', 'EPIs', 'EPCs', 'Ferramentas', 'Escritório'],
    setores: Array.isArray(container.setores)
      ? (container.setores as string[])
      : ['Manutenção', 'Produção', 'Logística', 'Administrativo'],
    empresa:
      container.empresa && typeof container.empresa === 'object'
        ? {
            nome: String((container.empresa as Record<string, unknown>).nome ?? ''),
            cnpj: String((container.empresa as Record<string, unknown>).cnpj ?? ''),
          }
        : { nome: '', cnpj: '' },
  };

  if (rawProdutos) {
    built = mergeImportedRows(built, 'produtos', mapImportedRows(rawProdutos, 'produtos'), true).db;
  }
  if (rawColabs) {
    built = mergeImportedRows(
      built,
      'colaboradores',
      mapImportedRows(rawColabs, 'colaboradores'),
      true
    ).db;
  }
  if (rawForns) {
    built = mergeImportedRows(
      built,
      'fornecedores',
      mapImportedRows(rawForns, 'fornecedores'),
      true
    ).db;
  }
  if (rawMovs) {
    built = mergeImportedRows(
      built,
      'movimentacoes',
      mapImportedRows(rawMovs, 'movimentacoes'),
      true
    ).db;
  }

  return built;
}

// --- CSV Exports ---

function csvCell(val: unknown): string {
  const s = String(val ?? '').replace(/"/g, '""');
  return `"${s}"`;
}

export function buildProdutosCSV(produtos: Produto[]): string {
  const includeCaCols = produtos.some((p) => {
    const grp = classifyMaterialReportGroup(p);
    return grp === 'epi' || grp === 'epc';
  });
  const header = includeCaCols
    ? 'SKU;Código de Barras;Nome;Categoria;Unidade;Estoque Atual;Estoque Mínimo;Preço Unitário;Localização;Lote;Validade;CA;Validade do CA;Previsão Vencimento CA;Data de Cadastro'
    : 'SKU;Código de Barras;Nome;Categoria;Unidade;Estoque Atual;Estoque Mínimo;Preço Unitário;Localização;Lote;Validade;Data de Cadastro';
  const lines = produtos.map((p) => {
    const grp = classifyMaterialReportGroup(p);
    const isEpiOrEpc = grp === 'epi' || grp === 'epc';
    const caInfo = isEpiOrEpc ? getCaComplianceStatus(p) : null;
    const baseCols = [
      csvCell(p.sku),
      csvCell(p.codigoBarras || ''),
      csvCell(p.nome),
      csvCell(p.categoria),
      csvCell(p.unidade),
      String(p.estoque).replace('.', ','),
      String(p.minimo).replace('.', ','),
      csvCell(Number(p.preco || 0).toFixed(2).replace('.', ',')),
      csvCell(p.local || ''),
      csvCell(p.lote || ''),
      csvCell(formatDateOnly(p.validade)),
    ];
    if (includeCaCols) {
      baseCols.push(
        csvCell(isEpiOrEpc ? caInfo?.ca || '' : ''),
        csvCell(isEpiOrEpc && caInfo?.validadeCa ? formatDateOnly(caInfo.validadeCa) : ''),
        csvCell(isEpiOrEpc && caInfo?.validadeCa ? caInfo.previsaoLabel : '')
      );
    }
    baseCols.push(csvCell(formatDateOnly(p.dataCadastro)));
    return baseCols.join(';');
  });
  return '\uFEFF' + [header, ...lines].join('\n');
}

export function buildMovimentacoesCSV(
  movs: Movimentacao[],
  db: Pick<WarehouseDB, 'produtos' | 'colaboradores' | 'fornecedores'>
): string {
  const prodMap = new Map(db.produtos.map((p) => [p.id, p]));
  const includeCaCols = movs.some((m) => {
    const prod = prodMap.get(m.produtoId);
    const grp = prod ? classifyMaterialReportGroup(prod) : null;
    return grp === 'epi' || grp === 'epc';
  });
  const header = includeCaCols
    ? 'Data;Tipo;SKU;Material;Categoria;CA;Validade do CA;Previsão Vencimento CA;Quantidade;Unidade;Colaborador;Setor;Fornecedor;Observação'
    : 'Data;Tipo;SKU;Material;Categoria;Quantidade;Unidade;Colaborador;Setor;Fornecedor;Observação';
  const lines = movs.map((m) => {
    const prod = prodMap.get(m.produtoId);
    const col = db.colaboradores.find((c) => c.id === m.colaboradorId);
    const forn = db.fornecedores.find((f) => f.id === m.fornecedorId);
    const grp = prod ? classifyMaterialReportGroup(prod) : null;
    const isEpiOrEpc = grp === 'epi' || grp === 'epc';
    const caInfo = prod && isEpiOrEpc ? getCaComplianceStatus(prod) : null;
    const rowCols = [
      csvCell(formatDate(m.data)),
      csvCell(m.tipo),
      csvCell(prod ? prod.sku : '-'),
      csvCell(prod ? prod.nome : 'Material Removido'),
      csvCell(prod ? prod.categoria : '-'),
    ];
    if (includeCaCols) {
      rowCols.push(
        csvCell(caInfo?.ca || ''),
        csvCell(caInfo?.validadeCa ? formatDateOnly(caInfo.validadeCa) : ''),
        csvCell(caInfo?.validadeCa ? caInfo.previsaoLabel : '')
      );
    }
    rowCols.push(
      String(m.quantidade).replace('.', ','),
      csvCell(prod ? prod.unidade : ''),
      csvCell(col ? col.nome : '-'),
      csvCell(col ? col.setor : '-'),
      csvCell(forn ? forn.nome : '-'),
      csvCell(m.obs || '')
    );
    return rowCols.join(';');
  });
  return '\uFEFF' + [header, ...lines].join('\n');
}

export function buildColaboradoresCSV(colaboradores: Colaborador[]): string {
  const header =
    'Matrícula;Nome Completo;Setor;Cargo;Contato;Data de Cadastro;Status;Nº. Botina;Nº. Calça;Nº. Camisa;Data Demissão';
  const lines = colaboradores.map((c) =>
    [
      csvCell(c.matricula),
      csvCell(c.nome),
      csvCell(c.setor),
      csvCell(c.cargo),
      csvCell(c.contato || '-'),
      csvCell(formatDateOnly(c.dataCadastro)),
      csvCell(c.status),
      csvCell(c.numBotina || ''),
      csvCell(c.numCalca || ''),
      csvCell(c.numCamisa || ''),
      csvCell(c.dataDemissao ? formatDateOnly(c.dataDemissao) : ''),
    ].join(';')
  );
  return '\uFEFF' + [header, ...lines].join('\n');
}

export function triggerFileDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
