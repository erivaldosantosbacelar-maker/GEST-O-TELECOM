import {
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  FileText,
  Plus,
} from 'lucide-react';
import { useState } from 'react';
import type { RouteId, WarehouseDB } from '../types/warehouse';
import {
  computeCategoryBreakdown,
  computeDashboardKPIs,
  formatCurrency,
  formatDate,
  formatDateOnly,
  formatQuantity,
  getExpiryStatus,
} from '../utils/warehouseLogic';

interface DashboardViewProps {
  db: WarehouseDB;
  onNavigate: (route: RouteId) => void;
  onOpenMovimentacao: (preset?: {
    colaboradorId?: string;
    produtoId?: string;
    tipo?: 'Entrada' | 'Saída';
  }) => void;
  onFilterCriticalProdutos: () => void;
  onFilterExpiringProdutos: () => void;
  onExportReposicaoPDF: () => void;
}

export function DashboardView({
  db,
  onNavigate,
  onOpenMovimentacao,
  onFilterCriticalProdutos,
  onFilterExpiringProdutos,
  onExportReposicaoPDF,
}: DashboardViewProps) {
  const [alertTab, setAlertTab] = useState<'estoque' | 'validade'>('estoque');
  const kpis = computeDashboardKPIs(db);
  const categories = computeCategoryBreakdown(db.produtos);
  const prodMap = new Map(db.produtos.map((p) => [p.id, p]));
  const colMap = new Map(db.colaboradores.map((c) => [c.id, c]));

  return (
    <div className="space-y-6">
      {/* KPI Strip — single-elevation hairline-divided grid */}
      <section
        aria-label="Indicadores do almoxarifado"
        className="bg-white border border-slate-200 rounded-xl grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200"
      >
        <div className="p-5 sm:p-6">
          <p className="text-xs font-medium text-slate-500">Materiais cadastrados</p>
          <p className="mt-2 text-3xl font-display font-bold text-slate-900 tabular-nums tracking-tight">
            {kpis.totalProdutos}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 font-mono tabular-nums">
            {formatQuantity(kpis.totalUnidades)} unidades em estoque
          </p>
        </div>

        <div className="p-5 sm:p-6">
          <p className="text-xs font-medium text-slate-500">Valor em estoque</p>
          <p className="mt-2 text-3xl font-display font-bold text-slate-900 tabular-nums tracking-tight">
            {formatCurrency(kpis.valorTotal)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500">Custo total inventariado</p>
        </div>

        <div className="p-5 sm:p-6">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-slate-500">Alertas de reposição</p>
            {kpis.baixoEstoque.length > 0 && (
              <button
                type="button"
                onClick={onFilterCriticalProdutos}
                className="text-xs font-medium text-rose-700 hover:underline whitespace-nowrap"
              >
                Ver itens
              </button>
            )}
          </div>
          <p
            className={`mt-2 text-3xl font-display font-bold tabular-nums tracking-tight ${
              kpis.baixoEstoque.length > 0 ? 'text-rose-600' : 'text-slate-900'
            }`}
          >
            {kpis.baixoEstoque.length}
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            {kpis.vencendoOuVencidos.length > 0 ? (
              <button
                type="button"
                onClick={onFilterExpiringProdutos}
                className="text-amber-700 hover:underline font-medium"
              >
                {kpis.vencendoOuVencidos.length}{' '}
                {kpis.vencendoOuVencidos.length === 1 ? 'item vencendo' : 'itens vencendo'}
              </button>
            ) : kpis.baixoEstoque.length > 0 ? (
              'Abaixo ou no nível mínimo'
            ) : (
              'Todos acima do mínimo'
            )}
          </p>
        </div>

        <div className="p-5 sm:p-6">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-slate-500">Cautelas / Empréstimos</p>
            <button
              type="button"
              onClick={() => onNavigate('emprestimos')}
              className="text-xs font-medium text-blue-600 hover:underline whitespace-nowrap"
            >
              Abrir
            </button>
          </div>
          <p
            className={`mt-2 text-3xl font-display font-bold tabular-nums tracking-tight ${
              kpis.emprestimosAtrasados.length > 0 ? 'text-rose-600' : 'text-slate-900'
            }`}
          >
            {kpis.emprestimosAbertos.length}{' '}
            <span className="text-sm font-normal tracking-normal text-slate-400">
              em aberto
            </span>
          </p>
          <p className="mt-1.5 text-xs text-slate-500 font-mono tabular-nums">
            {kpis.emprestimosAtrasados.length > 0
              ? `${kpis.emprestimosAtrasados.length} em atraso · ${kpis.totalColaboradores} colab.`
              : `${kpis.totalColaboradores} colab. · ${kpis.totalFornecedores} forn.`}
          </p>
        </div>
      </section>

      {/* Main 2-column split */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
        {/* Recent Movements Table */}
        <section className="lg:col-span-2 bg-white border border-slate-200 rounded-xl flex flex-col overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
            <div>
              <h2 className="font-display font-semibold text-base text-slate-900">
                Últimas movimentações
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Entradas e saídas mais recentes do almoxarifado
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('movimentacoes')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700 hover:underline whitespace-nowrap shrink-0"
            >
              Filtrar e gerar PDF
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="overflow-x-auto flex-1">
            <table className="w-full text-sm text-left">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="px-6 py-3">Tipo</th>
                  <th className="px-4 py-3">Material</th>
                  <th className="px-4 py-3 text-right">Quantidade</th>
                  <th className="px-4 py-3">Colaborador</th>
                  <th className="px-6 py-3 text-right">Data</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {kpis.ultimasMovs.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-6 py-12 text-center">
                      <p className="text-sm text-slate-500">
                        Nenhuma movimentação registrada ainda.
                      </p>
                      <button
                        type="button"
                        onClick={() => onOpenMovimentacao()}
                        className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 hover:underline"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Registrar primeira movimentação
                      </button>
                    </td>
                  </tr>
                ) : (
                  kpis.ultimasMovs.map((m) => {
                    const prod = prodMap.get(m.produtoId);
                    const colab = colMap.get(m.colaboradorId);
                    const isEntrada = m.tipo === 'Entrada';
                    return (
                      <tr key={m.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="px-6 py-3 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1 text-xs font-semibold ${
                              isEntrada ? 'text-emerald-700' : 'text-amber-700'
                            }`}
                          >
                            {isEntrada ? (
                              <ArrowDownLeft className="w-3.5 h-3.5" />
                            ) : (
                              <ArrowUpRight className="w-3.5 h-3.5" />
                            )}
                            {m.tipo}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <span className="font-medium text-slate-900 block leading-snug">
                            {prod ? prod.nome : 'Material removido'}
                          </span>
                          {prod && (
                            <span className="text-xs font-mono text-slate-400">
                              {prod.sku}
                            </span>
                          )}
                        </td>
                        <td
                          className={`px-4 py-3 text-right font-mono text-xs font-semibold tabular-nums whitespace-nowrap ${
                            isEntrada ? 'text-emerald-700' : 'text-amber-700'
                          }`}
                        >
                          {isEntrada ? '+' : '-'}
                          {formatQuantity(m.quantidade)} {prod?.unidade ?? ''}
                        </td>
                        <td className="px-4 py-3 text-slate-700 text-sm whitespace-nowrap">
                          {colab ? colab.nome : '-'}
                        </td>
                        <td className="px-6 py-3 text-right font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap">
                          {formatDate(m.data)}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* Critical Stock & Expiry Panel */}
        <section className="bg-white border border-slate-200 rounded-xl flex flex-col overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display font-semibold text-base text-slate-900">
                Alertas operacionais
              </h2>
              {alertTab === 'estoque' && kpis.baixoEstoque.length > 0 && (
                <button
                  type="button"
                  onClick={onExportReposicaoPDF}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:underline whitespace-nowrap"
                >
                  <FileText className="w-3.5 h-3.5" />
                  Pedido PDF
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => setAlertTab('estoque')}
                className={`py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  alertTab === 'estoque'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Críticos ({kpis.baixoEstoque.length})
              </button>
              <button
                type="button"
                onClick={() => setAlertTab('validade')}
                className={`py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  alertTab === 'validade'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Validade ({kpis.vencendoOuVencidos.length})
              </button>
            </div>
          </div>

          <div className="flex-1 divide-y divide-slate-100 overflow-y-auto">
            {alertTab === 'estoque' ? (
              kpis.baixoEstoque.length === 0 ? (
                <div className="px-6 py-12 text-center">
                  <CheckCircle2 className="w-8 h-8 mx-auto text-emerald-600 mb-2.5" />
                  <p className="text-sm font-medium text-slate-700">Estoque saudável</p>
                  <p className="text-xs text-slate-500 mt-1">
                    Todos os materiais estão acima do nível mínimo.
                  </p>
                </div>
              ) : (
                kpis.baixoEstoque.map((p) => (
                  <div
                    key={p.id}
                    className="px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50/70 transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 truncate">
                        {p.nome}
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5 font-mono tabular-nums">
                        {p.sku} · Mín: {formatQuantity(p.minimo)} {p.unidade}
                      </p>
                    </div>
                    <div className="text-right shrink-0 flex items-center gap-3">
                      <span className="font-mono text-sm font-semibold text-rose-600 tabular-nums whitespace-nowrap">
                        {formatQuantity(p.estoque)} {p.unidade}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          onOpenMovimentacao({ produtoId: p.id, tipo: 'Entrada' })
                        }
                        aria-label={`Repor estoque de ${p.nome}`}
                        className="text-xs font-medium text-blue-600 hover:text-blue-700 hover:underline whitespace-nowrap"
                      >
                        Repor
                      </button>
                    </div>
                  </div>
                ))
              )
            ) : kpis.vencendoOuVencidos.length === 0 ? (
              <div className="px-6 py-12 text-center">
                <CheckCircle2 className="w-8 h-8 mx-auto text-emerald-600 mb-2.5" />
                <p className="text-sm font-medium text-slate-700">Validades em dia</p>
                <p className="text-xs text-slate-500 mt-1">
                  Nenhum lote vencido ou próximo do vencimento (30 dias).
                </p>
              </div>
            ) : (
              kpis.vencendoOuVencidos.map((p) => {
                const st = getExpiryStatus(p.validade);
                return (
                  <div
                    key={p.id}
                    className="px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50/70 transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 truncate">{p.nome}</p>
                      <p className="text-xs text-slate-500 mt-0.5 font-mono">
                        {p.sku}
                        {p.lote ? ` · Lote ${p.lote}` : ''}
                      </p>
                    </div>
                    <span
                      className={`font-mono text-xs font-semibold tabular-nums whitespace-nowrap ${
                        st === 'vencido' ? 'text-rose-600' : 'text-amber-700'
                      }`}
                    >
                      {st === 'vencido' ? 'Venc. ' : ''}
                      {formatDateOnly(p.validade)}
                    </span>
                  </div>
                );
              })
            )}
          </div>
        </section>
      </div>

      {/* Category Value Breakdown (Curva ABC por categoria) */}
      {categories.length > 0 && (
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex items-baseline justify-between gap-4">
            <div>
              <h2 className="font-display font-semibold text-base text-slate-900">
                Valor de estoque por categoria
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Participação financeira de cada grupo de materiais no inventário total
              </p>
            </div>
            <span className="text-xs font-mono text-slate-500 tabular-nums">
              {formatCurrency(kpis.valorTotal)}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-3.5">
            {categories.map((cat) => (
              <div key={cat.categoria} className="space-y-1.5">
                <div className="flex items-baseline justify-between gap-2 text-xs">
                  <span className="font-medium text-slate-800 truncate">
                    {cat.categoria}
                    <span className="text-slate-400 font-normal ml-1.5">
                      · {cat.itens} {cat.itens === 1 ? 'item' : 'itens'} ({formatQuantity(cat.unidades)} un)
                    </span>
                  </span>
                  <span className="font-mono text-slate-700 tabular-nums shrink-0">
                    {formatCurrency(cat.valor)}{' '}
                    <span className="text-slate-400">({cat.percentual}%)</span>
                  </span>
                </div>
                <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-blue-600 rounded-full transition-all duration-300"
                    style={{ width: `${Math.max(2, cat.percentual)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
