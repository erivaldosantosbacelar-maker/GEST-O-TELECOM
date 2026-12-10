import {
  ArrowDownLeft,
  ArrowUpRight,
  Download,
  Edit2,
  FileText,
  Layers,
  Package,
  QrCode,
  RotateCcw,
  Trash2,
  Truck,
  User,
} from 'lucide-react';
import type {
  Movimentacao,
  MovimentacoesFilter,
  WarehouseDB,
} from '../types/warehouse';
import {
  classifyMaterialReportGroup,
  filterMovimentacoes,
  formatDate,
  formatDateOnly,
  formatQuantity,
  getCaComplianceStatus,
} from '../utils/warehouseLogic';

interface MovimentacoesViewProps {
  db: WarehouseDB;
  filter: MovimentacoesFilter;
  onFilterChange: <K extends keyof MovimentacoesFilter>(
    key: K,
    value: MovimentacoesFilter[K]
  ) => void;
  onClearFilters: () => void;
  onOpenNew: () => void;
  onOpenScanner: () => void;
  onEdit: (mov: Movimentacao) => void;
  onDelete: (mov: Movimentacao) => void;
  onGeneratePDF: (list: Movimentacao[]) => void;
  onExportCSV: (list: Movimentacao[]) => void;
}

export function MovimentacoesView({
  db,
  filter,
  onFilterChange,
  onClearFilters,
  onOpenNew,
  onOpenScanner,
  onEdit,
  onDelete,
  onGeneratePDF,
  onExportCSV,
}: MovimentacoesViewProps) {
  const list = filterMovimentacoes(db, filter);
  const prodMap = new Map(db.produtos.map((p) => [p.id, p]));
  const colMap = new Map(db.colaboradores.map((c) => [c.id, c]));
  const fornMap = new Map(db.fornecedores.map((f) => [f.id, f]));

  const hasFilter = Boolean(
    filter.query ||
      filter.tipo ||
      filter.materialNome ||
      filter.colaboradorNome ||
      filter.fornecedorNome ||
      filter.dataInicio ||
      filter.dataFim
  );

  return (
    <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
      <div className="p-5 border-b border-slate-200 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-baseline gap-2.5">
            <h2 className="font-display font-semibold text-base text-slate-900">
              Histórico de movimentações (Kardex)
            </h2>
            <span
              data-testid="movimentacoes-count"
              className="text-xs font-mono text-slate-500 tabular-nums"
            >
              {list.length} de {db.movimentacoes.length}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onOpenScanner}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
            >
              <QrCode className="w-3.5 h-3.5 text-[#6b1024]" />
              QR Code
            </button>
            <button
              type="button"
              onClick={() => onGeneratePDF(list)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg transition-colors whitespace-nowrap"
            >
              <FileText className="w-3.5 h-3.5" />
              Gerar PDF (c/ Assinatura)
            </button>
            <button
              type="button"
              onClick={() => onExportCSV(list)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Exportar CSV
            </button>
            {hasFilter && (
              <button
                type="button"
                onClick={onClearFilters}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-600 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Limpar filtros
              </button>
            )}
            <button
              type="button"
              onClick={onOpenNew}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap"
            >
              <Layers className="w-3.5 h-3.5" />
              Lançar materiais
            </button>
          </div>
        </div>

        {/* Dedicated entity name filters */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <div className="relative">
            <Package className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              list="dl-materiais"
              type="text"
              aria-label="Filtrar movimentações por nome ou SKU do material"
              value={filter.materialNome}
              onChange={(e) => onFilterChange('materialNome', e.target.value)}
              placeholder="Filtrar por material ou SKU..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <datalist id="dl-materiais">
              {db.produtos.map((p) => (
                <option key={p.id} value={p.nome} />
              ))}
            </datalist>
          </div>

          <div className="relative">
            <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              list="dl-colaboradores"
              type="text"
              aria-label="Filtrar movimentações por nome do colaborador"
              value={filter.colaboradorNome}
              onChange={(e) => onFilterChange('colaboradorNome', e.target.value)}
              placeholder="Filtrar por nome do colaborador..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <datalist id="dl-colaboradores">
              {db.colaboradores.map((c) => (
                <option key={c.id} value={c.nome} />
              ))}
            </datalist>
          </div>

          <div className="relative sm:col-span-2 lg:col-span-1">
            <Truck className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              list="dl-fornecedores"
              type="text"
              aria-label="Filtrar movimentações por nome do fornecedor"
              value={filter.fornecedorNome}
              onChange={(e) => onFilterChange('fornecedorNome', e.target.value)}
              placeholder="Filtrar por nome do fornecedor..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <datalist id="dl-fornecedores">
              {db.fornecedores.map((f) => (
                <option key={f.id} value={f.nome} />
              ))}
            </datalist>
          </div>
        </div>

        {/* Secondary filters: type, date range, note */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <select
            aria-label="Filtrar por tipo de movimentação"
            value={filter.tipo}
            onChange={(e) =>
              onFilterChange('tipo', e.target.value as MovimentacoesFilter['tipo'])
            }
            className="px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="">Todos os tipos</option>
            <option value="Entrada">Somente entradas</option>
            <option value="Saída">Somente saídas</option>
          </select>

          <label className="flex items-center gap-2 bg-white border border-slate-200 rounded-lg px-3 py-1.5 text-sm focus-within:ring-2 focus-within:ring-blue-500">
            <span className="text-xs text-slate-400 shrink-0">De</span>
            <input
              type="date"
              aria-label="Data inicial"
              value={filter.dataInicio}
              onChange={(e) => onFilterChange('dataInicio', e.target.value)}
              className="w-full bg-transparent text-sm focus:outline-none font-mono"
            />
          </label>

          <label className="flex items-center gap-2 bg-white border border-slate-200 rounded-lg px-3 py-1.5 text-sm focus-within:ring-2 focus-within:ring-blue-500">
            <span className="text-xs text-slate-400 shrink-0">Até</span>
            <input
              type="date"
              aria-label="Data final"
              value={filter.dataFim}
              onChange={(e) => onFilterChange('dataFim', e.target.value)}
              className="w-full bg-transparent text-sm focus:outline-none font-mono"
            />
          </label>

          <input
            type="text"
            aria-label="Filtrar por NF, OS ou observação"
            value={filter.query}
            onChange={(e) => onFilterChange('query', e.target.value)}
            placeholder="NF, OS ou observação..."
            className="px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
              <th className="px-5 py-3">Data / Hora</th>
              <th className="px-4 py-3">Tipo</th>
              <th className="px-4 py-3">Material</th>
              <th className="px-4 py-3 text-right">Qtd</th>
              <th className="px-4 py-3">Colaborador</th>
              <th className="px-4 py-3">Fornecedor / Obs</th>
              <th className="px-5 py-3 text-right">Ações</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {list.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-5 py-12 text-center">
                  <p className="text-sm text-slate-500">
                    {hasFilter
                      ? 'Nenhuma movimentação encontrada para os filtros selecionados.'
                      : 'Nenhuma movimentação registrada ainda.'}
                  </p>
                  {hasFilter && (
                    <button
                      type="button"
                      onClick={onClearFilters}
                      className="mt-2.5 text-xs font-semibold text-blue-600 hover:underline"
                    >
                      Limpar filtros
                    </button>
                  )}
                </td>
              </tr>
            ) : (
              list.map((m) => {
                const prod = prodMap.get(m.produtoId);
                const colab = colMap.get(m.colaboradorId);
                const forn = fornMap.get(m.fornecedorId);
                const isEntrada = m.tipo === 'Entrada';
                return (
                  <tr key={m.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="px-5 py-3 font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap">
                      {formatDate(m.data)}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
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
                      {prod && (() => {
                        const grp = classifyMaterialReportGroup(prod);
                        const caInfo = getCaComplianceStatus(prod);
                        const showCa = grp === 'epi' || grp === 'epc' || Boolean(caInfo.ca || caInfo.validadeCa);
                        return (
                          <span className="text-xs font-mono text-slate-400 block mt-0.5">
                            {prod.sku} · {prod.categoria}
                            {showCa && (
                              <>
                                {' · '}
                                {caInfo.ca ? `CA ${caInfo.ca}` : 'Sem CA'}
                                {' · '}
                                {caInfo.validadeCa
                                  ? `Val. CA ${formatDateOnly(caInfo.validadeCa)} (${caInfo.previsaoLabel})`
                                  : 'Sem val. CA'}
                              </>
                            )}
                          </span>
                        );
                      })()}
                    </td>
                    <td
                      className={`px-4 py-3 text-right font-mono text-xs font-semibold tabular-nums whitespace-nowrap ${
                        isEntrada ? 'text-emerald-700' : 'text-amber-700'
                      }`}
                    >
                      {isEntrada ? '+' : '-'}
                      {formatQuantity(m.quantidade)} {prod?.unidade ?? ''}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span className="text-slate-800 block leading-snug">
                        {colab ? colab.nome : '-'}
                      </span>
                      {colab && (
                        <span className="text-xs text-slate-400">{colab.setor}</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500 max-w-xs">
                      {forn && (
                        <span className="font-medium text-slate-700 block">
                          {forn.nome}
                        </span>
                      )}
                      <span className="block truncate" title={m.obs || '-'}>
                        {m.obs || '-'}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onEdit(m)}
                          aria-label={`Editar movimentação de ${prod ? prod.nome : m.id}`}
                          title="Editar data, quantidade ou observação"
                          className="p-1.5 text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded-md transition-colors"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onGeneratePDF([m])}
                          aria-label={`Gerar PDF da movimentação de ${prod ? prod.nome : m.id}`}
                          title="Emitir comprovante PDF individual"
                          className="p-1.5 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-md transition-colors"
                        >
                          <FileText className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDelete(m)}
                          aria-label={`Estornar e excluir movimentação de ${prod ? prod.nome : m.id}`}
                          title="Estornar saldo e excluir"
                          className="p-1.5 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-md transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
