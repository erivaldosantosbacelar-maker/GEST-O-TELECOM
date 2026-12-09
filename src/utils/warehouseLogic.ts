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
  Movimentacao,
  MovimentacoesFilter,
  NewColaboradorRow,
  NewFornecedorRow,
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
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const br = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s);
  if (br) {
    const day = br[1].padStart(2, '0');
    const month = br[2].padStart(2, '0');
    return `${br[3]}-${month}-${day}`;
  }
  const d = new Date(s);
  if (!Number.isNaN(d.getTime())) return toLocalDateStr(d.toISOString());
  return '';
}

export function formatQuantity(val: number): string {
  if (!Number.isFinite(val)) return '0';
  return Number.isInteger(val)
    ? String(val)
    : val.toLocaleString('pt-BR', { maximumFractionDigits: 2 });
}

export type ExpiryStatus = 'vencido' | 'vencendo' | 'ok' | 'none';

export function getExpiryStatus(validade?: string, nowMs: number = Date.now()): ExpiryStatus {
  if (!validade || !/^\d{4}-\d{2}-\d{2}$/.test(validade)) return 'none';
  const [y, m, d] = validade.split('-').map(Number);
  const expMs = new Date(y, m - 1, d, 23, 59, 59).getTime();
  const diffDays = Math.ceil((expMs - nowMs) / 86400000);
  if (diffDays < 0) return 'vencido';
  if (diffDays <= 30) return 'vencendo';
  return 'ok';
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
  for (const item of input.items) {
    const qtd = Number(item.quantidade);
    if (!Number.isFinite(qtd) || qtd <= 0) {
      return { ok: false, error: 'Informe uma quantidade maior que zero para todos os itens.' };
    }
    aggregated.set(item.produtoId, (aggregated.get(item.produtoId) ?? 0) + qtd);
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
  const nextProdutos = db.produtos.map((p) => {
    const delta = aggregated.get(p.id);
    if (delta === undefined) return p;
    const novoEstoque =
      input.tipo === 'Entrada' ? Number(p.estoque) + delta : Number(p.estoque) - delta;
    return { ...p, estoque: Math.round(novoEstoque * 1000) / 1000 };
  });

  const created: Movimentacao[] = Array.from(aggregated.entries()).map(([produtoId, quantidade]) => ({
    id: genId('M'),
    data: now,
    tipo: input.tipo,
    produtoId,
    quantidade,
    colaboradorId: input.colaboradorId,
    fornecedorId: input.tipo === 'Entrada' ? input.fornecedorId : '',
    obs: input.obs.trim(),
  }));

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

function getCol(rowMap: Record<string, unknown>, aliases: string[], fallback = ''): string {
  for (const key of aliases) {
    const val = rowMap[key];
    if (val !== undefined && val !== null && String(val).trim() !== '') {
      return String(val).trim();
    }
  }
  return fallback;
}

export function mapImportedRows(
  rawList: Record<string, unknown>[],
  target: ImportTarget
): ImportedRow[] {
  const mapped: ImportedRow[] = [];
  const today = todayISODate();

  rawList.forEach((row, idx) => {
    if (!row || typeof row !== 'object') return;
    const norm: Record<string, unknown> = {};
    Object.keys(row).forEach((k) => {
      norm[normalizeKey(k)] = row[k];
    });

    if (target === 'produtos') {
      const nome = getCol(norm, ['nome', 'material', 'produto', 'descricao', 'item']);
      if (!nome) return;
      const rawCad = getCol(norm, ['datacadastro', 'cadastro', 'data', 'criadoem'], '');
      const rawVal = getCol(norm, ['validade', 'vencimento', 'datavalidade'], '');
      const item: NewProdutoRow = {
        sku: getCol(
          norm,
          ['sku', 'codigo', 'cod', 'referencia'],
          `MAT-${String(idx + 1).padStart(3, '0')}`
        ),
        codigoBarras: getCol(norm, ['codigobarras', 'ean', 'ean13', 'barcode', 'gtin'], ''),
        nome,
        categoria: getCol(norm, ['categoria', 'grupo', 'tipo'], 'Geral'),
        unidade: getCol(norm, ['unidade', 'un', 'medida', 'und'], 'UN').toUpperCase(),
        estoque: Math.max(0, parseNumberBR(getCol(norm, ['estoque', 'quantidade', 'qtd', 'saldo'], '0'))),
        minimo: Math.max(0, parseNumberBR(getCol(norm, ['minimo', 'estoqueminimo', 'qtdminima'], '5'), 5)),
        preco: Math.max(0, parseNumberBR(getCol(norm, ['preco', 'precounitario', 'valor', 'custo'], '0'))),
        local: getCol(norm, ['local', 'localizacao', 'prateleira', 'endereco'], ''),
        lote: getCol(norm, ['lote', 'batch'], ''),
        validade: parseFlexibleDateToISO(rawVal),
        dataCadastro: parseFlexibleDateToISO(rawCad) || today,
      };
      mapped.push(item);
    } else if (target === 'colaboradores') {
      const nome = getCol(norm, ['nome', 'colaborador', 'funcionario', 'nomecompleto']);
      if (!nome) return;
      const rawStatus = normalizeText(getCol(norm, ['status', 'situacao'], 'Ativo'));
      const rawCad = getCol(norm, ['datacadastro', 'cadastro', 'admissao', 'data'], '');
      const item: NewColaboradorRow = {
        matricula: getCol(norm, ['matricula', 'registro', 'codigo', 'id'], String(1000 + idx)),
        nome,
        setor: getCol(norm, ['setor', 'departamento', 'area', 'centrocusto'], 'Operacional'),
        cargo: getCol(norm, ['cargo', 'funcao'], 'Colaborador'),
        contato: getCol(norm, ['contato', 'telefone', 'celular', 'email'], ''),
        status: rawStatus === 'inativo' ? 'Inativo' : 'Ativo',
        dataCadastro: parseFlexibleDateToISO(rawCad) || today,
      };
      mapped.push(item);
    } else if (target === 'fornecedores') {
      const nome = getCol(norm, ['nome', 'razaosocial', 'nomefantasia', 'fornecedor', 'empresa']);
      if (!nome) return;
      const rawCad = getCol(norm, ['datacadastro', 'cadastro', 'data'], '');
      const item: NewFornecedorRow = {
        cnpj: getCol(norm, ['cnpj', 'cpfcnpj', 'documento'], 'Não informado'),
        nome,
        categoria: getCol(norm, ['categoria', 'segmento', 'ramo'], 'Geral'),
        contato: getCol(norm, ['contato', 'vendedor', 'responsavel'], ''),
        telefone: getCol(norm, ['telefone', 'fone', 'celular', 'whatsapp'], ''),
        email: getCol(norm, ['email', 'mail'], ''),
        dataCadastro: parseFlexibleDateToISO(rawCad) || today,
      };
      mapped.push(item);
    }
  });

  return mapped;
}

export function mergeImportedRows(
  db: WarehouseDB,
  target: ImportTarget,
  rows: ImportedRow[],
  upsert: boolean
): { db: WarehouseDB; inseridos: number; atualizados: number; ignorados: number } {
  let inseridos = 0;
  let atualizados = 0;
  let ignorados = 0;

  const categorias = [...db.categorias];
  const setores = [...db.setores];

  if (target === 'produtos') {
    const produtos = [...db.produtos];
    (rows as NewProdutoRow[]).forEach((item) => {
      if (item.categoria && !categorias.includes(item.categoria)) {
        categorias.push(item.categoria);
      }
      const existingIdx = produtos.findIndex(
        (p) => p.sku.toLowerCase() === item.sku.toLowerCase()
      );
      if (existingIdx >= 0) {
        if (upsert) {
          produtos[existingIdx] = { ...produtos[existingIdx], ...item };
          atualizados++;
        } else {
          ignorados++;
        }
      } else {
        produtos.push({ id: genId('P'), ...item });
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
      if (item.setor && !setores.includes(item.setor)) {
        setores.push(item.setor);
      }
      const existingIdx = colaboradores.findIndex(
        (c) => c.matricula.toLowerCase() === item.matricula.toLowerCase()
      );
      if (existingIdx >= 0) {
        if (upsert) {
          colaboradores[existingIdx] = { ...colaboradores[existingIdx], ...item };
          atualizados++;
        } else {
          ignorados++;
        }
      } else {
        colaboradores.push({ id: genId('C'), ...item });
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

  const fornecedores = [...db.fornecedores];
  (rows as NewFornecedorRow[]).forEach((item) => {
    if (item.categoria && !categorias.includes(item.categoria)) {
      categorias.push(item.categoria);
    }
    const cleanCnpj = item.cnpj.replace(/\D/g, '');
    const existingIdx = cleanCnpj
      ? fornecedores.findIndex((f) => f.cnpj.replace(/\D/g, '') === cleanCnpj)
      : -1;
    if (existingIdx >= 0) {
      if (upsert) {
        fornecedores[existingIdx] = { ...fornecedores[existingIdx], ...item };
        atualizados++;
      } else {
        ignorados++;
      }
    } else {
      fornecedores.push({ id: genId('F'), ...item });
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

// --- CSV Exports ---

function csvCell(val: unknown): string {
  const s = String(val ?? '').replace(/"/g, '""');
  return `"${s}"`;
}

export function buildProdutosCSV(produtos: Produto[]): string {
  const header =
    'SKU;Código de Barras;Nome;Categoria;Unidade;Estoque Atual;Estoque Mínimo;Preço Unitário;Localização;Lote;Validade;Data de Cadastro';
  const lines = produtos.map((p) =>
    [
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
      csvCell(formatDateOnly(p.dataCadastro)),
    ].join(';')
  );
  return '\uFEFF' + [header, ...lines].join('\n');
}

export function buildMovimentacoesCSV(
  movs: Movimentacao[],
  db: Pick<WarehouseDB, 'produtos' | 'colaboradores' | 'fornecedores'>
): string {
  const header = 'Data;Tipo;SKU;Material;Quantidade;Unidade;Colaborador;Setor;Fornecedor;Observação';
  const lines = movs.map((m) => {
    const prod = db.produtos.find((p) => p.id === m.produtoId);
    const col = db.colaboradores.find((c) => c.id === m.colaboradorId);
    const forn = db.fornecedores.find((f) => f.id === m.fornecedorId);
    return [
      csvCell(formatDate(m.data)),
      csvCell(m.tipo),
      csvCell(prod ? prod.sku : '-'),
      csvCell(prod ? prod.nome : 'Material Removido'),
      String(m.quantidade).replace('.', ','),
      csvCell(prod ? prod.unidade : ''),
      csvCell(col ? col.nome : '-'),
      csvCell(col ? col.setor : '-'),
      csvCell(forn ? forn.nome : '-'),
      csvCell(m.obs || ''),
    ].join(';');
  });
  return '\uFEFF' + [header, ...lines].join('\n');
}

export function buildColaboradoresCSV(colaboradores: Colaborador[]): string {
  const header = 'Matrícula;Nome Completo;Setor;Cargo;Contato;Data de Cadastro;Status';
  const lines = colaboradores.map((c) =>
    [
      csvCell(c.matricula),
      csvCell(c.nome),
      csvCell(c.setor),
      csvCell(c.cargo),
      csvCell(c.contato || '-'),
      csvCell(formatDateOnly(c.dataCadastro)),
      csvCell(c.status),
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
