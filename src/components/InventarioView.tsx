import {
  CheckCircle2,
  FileText,
  RotateCcw,
  ScanLine,
  Search,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import type { ScanMatch, WarehouseDB } from '../types/warehouse';
import { generateInventarioPDF } from '../utils/pdfGenerator';
import {
  formatCurrency,
  formatDate,
  formatQuantity,
  normalizeText,
} from '../utils/warehouseLogic';
import type { InventarioCountItem } from '../utils/warehouseLogic';
import { ScannerModal } from './ScannerModal';

type CountFilter = 'todos' | 'pendentes' | 'conferidos' | 'divergentes';

interface InventarioViewProps {
  db: WarehouseDB;
  onApplyAdjustments: (
    counts: InventarioCountItem[],
    responsavelId: string,
    obs: string
  ) => boolean;
  onNotify: (text: string, type?: 'success' | 'error' | 'info') => void;
}

export function InventarioView({
  db,
  onApplyAdjustments,
  onNotify,
}: InventarioViewProps) {
  const [counts, setCounts] = useState<Record<string, string>>({});
  const [query, setQuery] = useState('');
  const [categoria, setCategoria] = useState('');
  const [statusFilter, setStatusFilter] = useState<CountFilter>('todos');
  const [responsavelId, setResponsavelId] = useState(db.colaboradores[0]?.id ?? '');
  const [obs, setObs] = useState('');
  const [scannerOpen, setScannerOpen] = useState(false);

  const summary = useMemo(() => {
    let conferidos = 0;
    let divergentes = 0;
    let impacto = 0;
    for (const p of db.produtos) {
      const raw = counts[p.id];
      if (raw === undefined || raw.trim() === '') continue;
      const val = Number(raw);
      if (!Number.isFinite(val) || val < 0) continue;
      conferidos++;
      const diff = val - Number(p.estoque);
      if (diff !== 0) {
        divergentes++;
        impacto += diff * Number(p.preco || 0);
      }
    }
    return {
      total: db.produtos.length,
      conferidos,
      pendentes: db.produtos.length - conferidos,
      divergentes,
      impacto,
    };
  }, [db.produtos, counts]);

  const rows = useMemo(() => {
    const q = normalizeText(query);
    return db.produtos.filter((p) => {
      if (categoria && p.categoria !== categoria) return false;
      if (
        q &&
        !normalizeText(p.nome).includes(q) &&
        !normalizeText(p.sku).includes(q) &&
        !normalizeText(p.codigoBarras ?? '').includes(q) &&
        !normalizeText(p.local).includes(q)
      ) {
        return false;
      }
      const raw = counts[p.id];
      const hasVal = raw !== undefined && raw.trim() !== '' && Number.isFinite(Number(raw));
      if (statusFilter === 'pendentes') return !hasVal;
      if (statusFilter === 'conferidos') return hasVal;
      if (statusFilter === 'divergentes') return hasVal && Number(raw) !== Number(p.estoque);
      return true;
    });
  }, [db.produtos, query, categoria, statusFilter, counts]);

  const handleScanPick = (raw: string, match: ScanMatch) => {
    if (match.kind !== 'produto') {
      onNotify(`Código "${raw}" não corresponde a um material cadastrado.`, 'error');
      return;
    }
    setCounts((prev) => {
      const current = prev[match.item.id];
      const nextVal = current !== undefined && current !== '' ? Number(current) + 1 : 1;
      return { ...prev, [match.item.id]: String(nextVal) };
    });
    onNotify(`Contado +1: ${match.item.sku} — ${match.item.nome}`, 'info');
  };

  const handleApply = () => {
    const payload: InventarioCountItem[] = [];
    for (const p of db.produtos) {
      const raw = counts[p.id];
      if (raw === undefined || raw.trim() === '') continue;
      const val = Number(raw);
      if (Number.isFinite(val) && val >= 0) {
        payload.push({ produtoId: p.id, contado: val });
      }
    }
    if (!payload.length) {
      onNotify('Preencha a contagem de pelo menos um material.', 'error');
      return;
    }
    const ok = onApplyAdjustments(payload, responsavelId, obs);
    if (ok) {
      setCounts({});
      setObs('');
    }
  };

  const handleExportPdf = () => {
    const col = db.colaboradores.find((c) => c.id === responsavelId);
    generateInventarioPDF(
      db.produtos.map((produto) => {
        const raw = counts[produto.id];
        const parsed = raw !== undefined && raw.trim() !== '' ? Number(raw) : null;
        return { produto, contado: parsed !== null && Number.isFinite(parsed) ? parsed : null };
      }),
      col?.nome ?? 'Almoxarifado',
      obs,
      db.empresa
    );
    onNotify('Relatório PDF de inventário gerado.', 'info');
  };

  return (
    <div className="space-y-6">
      {/* KPI strip */}
      <section className="bg-white border border-slate-200 rounded-xl grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 divide-x divide-slate-200">
        <div className="p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500">Conferidos</p>
          <p className="mt-1.5 text-2xl font-display font-bold text-slate-900 tabular-nums">
            {summary.conferidos}
            <span className="text-sm font-normal text-slate-400"> / {summary.total}</span>
          </p>
        </div>
        <div className="p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500">Pendentes</p>
          <p className="mt-1.5 text-2xl font-display font-bold text-slate-700 tabular-nums">
            {summary.pendentes}
          </p>
        </div>
        <div className="p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500">Divergências</p>
          <p
            className={`mt-1.5 text-2xl font-display font-bold tabular-nums ${
              summary.divergentes > 0 ? 'text-amber-700' : 'text-emerald-700'
            }`}
          >
            {summary.divergentes}
          </p>
        </div>
        <div className="p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500">Impacto financeiro</p>
          <p
            className={`mt-1.5 text-2xl font-display font-bold tabular-nums ${
              summary.impacto < 0
                ? 'text-rose-600'
                : summary.impacto > 0
                  ? 'text-emerald-700'
                  : 'text-slate-900'
            }`}
          >
            {summary.impacto > 0 ? '+' : ''}
            {formatCurrency(summary.impacto)}
          </p>
        </div>
      </section>

      {/* Main Count Table */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-5 border-b border-slate-200 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
              <h2 className="font-display font-semibold text-base text-slate-900">
                Conferência física de estoque
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Escaneie códigos (+1 rápido) ou informe as quantidades físicas para gerar ajustes automáticos
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setScannerOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg whitespace-nowrap"
              >
                <ScanLine className="w-3.5 h-3.5 text-blue-600" />
                Contar c/ Scanner
              </button>
              <button
                type="button"
                onClick={handleExportPdf}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg whitespace-nowrap"
              >
                <FileText className="w-3.5 h-3.5 text-rose-600" />
                PDF conferência
              </button>
              {summary.conferidos > 0 && (
                <button
                  type="button"
                  onClick={() => setCounts({})}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-600 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Zerar contagem
                </button>
              )}
              <button
                type="button"
                onClick={handleApply}
                disabled={summary.conferidos === 0}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-40 rounded-lg whitespace-nowrap"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                Aplicar ajustes
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            <div className="md:col-span-4 relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                aria-label="Buscar material para inventário"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="SKU, código de barras, nome ou local..."
                className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <select
              aria-label="Filtrar categoria no inventário"
              value={categoria}
              onChange={(e) => setCategoria(e.target.value)}
              className="md:col-span-2 px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="">Todas categorias</option>
              {db.categorias.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>

            <select
              aria-label="Filtrar status da contagem"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as CountFilter)}
              className="md:col-span-2 px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="todos">Todos os itens</option>
              <option value="pendentes">Pendentes</option>
              <option value="conferidos">Conferidos</option>
              <option value="divergentes">Com divergência</option>
            </select>

            <select
              aria-label="Responsável pelo inventário"
              value={responsavelId}
              onChange={(e) => setResponsavelId(e.target.value)}
              className="md:col-span-2 px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="">Resp. (Almoxarifado)</option>
              {db.colaboradores.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nome}
                </option>
              ))}
            </select>

            <input
              type="text"
              aria-label="Observação do inventário"
              value={obs}
              onChange={(e) => setObs(e.target.value)}
              placeholder="Obs. (ex: Contagem mensal)"
              className="md:col-span-2 px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                <th className="px-5 py-3">SKU</th>
                <th className="px-4 py-3">Material</th>
                <th className="px-4 py-3">Local</th>
                <th className="px-4 py-3 text-right">Sistema</th>
                <th className="px-4 py-3 text-right w-40">Qtd contada</th>
                <th className="px-4 py-3 text-right">Diferença</th>
                <th className="px-5 py-3 text-right">Impacto (R$)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-10 text-center text-sm text-slate-500">
                    Nenhum material encontrado para este filtro.
                  </td>
                </tr>
              ) : (
                rows.map((p) => {
                  const raw = counts[p.id] ?? '';
                  const hasVal = raw.trim() !== '' && Number.isFinite(Number(raw));
                  const diff = hasVal ? Math.round((Number(raw) - Number(p.estoque)) * 1000) / 1000 : null;
                  const impact = diff !== null ? diff * Number(p.preco || 0) : null;
                  return (
                    <tr key={p.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="px-5 py-3 font-mono text-xs text-slate-600 whitespace-nowrap">
                        {p.sku}
                      </td>
                      <td className="px-4 py-3">
                        <span className="font-medium text-slate-900 block leading-snug">
                          {p.nome}
                        </span>
                        <span className="text-xs text-slate-400">{p.categoria}</span>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-500 whitespace-nowrap">
                        {p.local || '-'}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                        {formatQuantity(p.estoque)} {p.unidade}
                      </td>
                      <td className="px-4 py-2 text-right">
                        <div className="inline-flex items-center gap-1 justify-end">
                          <input
                            type="number"
                            min="0"
                            step="any"
                            aria-label={`Quantidade contada de ${p.nome}`}
                            value={raw}
                            onChange={(e) =>
                              setCounts((prev) => ({ ...prev, [p.id]: e.target.value }))
                            }
                            placeholder="-"
                            className="w-24 px-2.5 py-1.5 text-right text-sm font-mono border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setCounts((prev) => ({ ...prev, [p.id]: String(p.estoque) }))
                            }
                            title="Confirmar igual ao sistema"
                            aria-label={`Confirmar saldo de ${p.nome} igual ao sistema`}
                            className="px-2 py-1.5 text-[11px] font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-md whitespace-nowrap"
                          >
                            OK
                          </button>
                        </div>
                      </td>
                      <td
                        className={`px-4 py-3 text-right font-mono text-xs font-semibold tabular-nums whitespace-nowrap ${
                          diff === null
                            ? 'text-slate-300'
                            : diff === 0
                              ? 'text-emerald-700'
                              : diff > 0
                                ? 'text-blue-700'
                                : 'text-rose-600'
                        }`}
                      >
                        {diff === null
                          ? 'Pendente'
                          : diff === 0
                            ? 'Exato'
                            : `${diff > 0 ? '+' : ''}${formatQuantity(diff)} ${p.unidade}`}
                      </td>
                      <td
                        className={`px-5 py-3 text-right font-mono text-xs tabular-nums whitespace-nowrap ${
                          impact === null || impact === 0
                            ? 'text-slate-400'
                            : impact > 0
                              ? 'text-emerald-700 font-semibold'
                              : 'text-rose-600 font-semibold'
                        }`}
                      >
                        {impact === null
                          ? '-'
                          : `${impact > 0 ? '+' : ''}${formatCurrency(impact)}`}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Past Inventory History */}
      {(db.inventarios ?? []).length > 0 && (
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200">
            <h3 className="font-display font-semibold text-sm text-slate-900">
              Inventários anteriores aplicados
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-slate-500 font-medium">
                  <th className="px-5 py-2.5">Código</th>
                  <th className="px-4 py-2.5">Data</th>
                  <th className="px-4 py-2.5">Responsável</th>
                  <th className="px-4 py-2.5 text-right">Conferidos</th>
                  <th className="px-4 py-2.5 text-right">Divergências</th>
                  <th className="px-4 py-2.5 text-right">Impacto</th>
                  <th className="px-5 py-2.5">Obs</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(db.inventarios ?? []).map((inv) => (
                  <tr key={inv.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-2.5 font-mono text-slate-600">{inv.id}</td>
                    <td className="px-4 py-2.5 font-mono text-slate-500 tabular-nums whitespace-nowrap">
                      {formatDate(inv.data)}
                    </td>
                    <td className="px-4 py-2.5 text-slate-700">{inv.responsavel}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums">{inv.totalItens}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums">{inv.divergencias}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                      {formatCurrency(inv.impactoValor)}
                    </td>
                    <td className="px-5 py-2.5 text-slate-500">{inv.obs || '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {scannerOpen && (
        <ScannerModal
          db={db}
          title="Escanear item para contagem"
          subtitle="Cada leitura soma +1 unidade na quantidade contada do material"
          onPickCode={handleScanPick}
          onClose={() => setScannerOpen(false)}
        />
      )}
    </div>
  );
}
