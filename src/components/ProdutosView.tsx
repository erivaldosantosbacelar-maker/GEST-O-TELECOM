import {
  Download,
  Edit2,
  FileSpreadsheet,
  FileText,
  History,
  Plus,
  QrCode,
  RotateCcw,
  Search,
  Trash2,
} from 'lucide-react';
import { useState } from 'react';
import type {
  Colaborador,
  MaterialReportGroup,
  Produto,
  ProdutosFilter,
} from '../types/warehouse';
import {
  classifyMaterialReportGroup,
  filterProdutos,
  formatCurrency,
  formatDateOnly,
  formatQuantity,
  getCaComplianceStatus,
  getExpiryStatus,
} from '../utils/warehouseLogic';

interface ProdutosViewProps {
  produtos: Produto[];
  colaboradores?: Colaborador[];
  categorias: string[];
  filter: ProdutosFilter;
  onFilterChange: <K extends keyof ProdutosFilter>(key: K, value: ProdutosFilter[K]) => void;
  onClearFilters: () => void;
  onNew: () => void;
  onEdit: (produto: Produto) => void;
  onDelete: (produto: Produto) => void;
  onViewHistory: (produtoNome: string) => void;
  onOpenCode: (produto: Produto) => void;
  onOpenScanner: () => void;
  onImport: () => void;
  onExportCSV: (list: Produto[]) => void;
  onExportGroupPDF: (group: MaterialReportGroup, colaboradorId?: string) => void;
}

export function ProdutosView({
  produtos,
  colaboradores = [],
  categorias,
  filter,
  onFilterChange,
  onClearFilters,
  onNew,
  onEdit,
  onDelete,
  onViewHistory,
  onOpenCode,
  onOpenScanner,
  onImport,
  onExportCSV,
  onExportGroupPDF,
}: ProdutosViewProps) {
  const [reportColabId, setReportColabId] = useState('');
  const list = filterProdutos(produtos, filter);
  const hasFilter = Boolean(filter.query || filter.categoria || filter.estoque);
  const sortedColabs = [...colaboradores].sort((a, b) =>
    a.nome.localeCompare(b.nome, 'pt-BR', { sensitivity: 'base' })
  );

  return (
    <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
      {/* Toolbar & Filters */}
      <div className="p-5 border-b border-slate-200 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-baseline gap-2.5">
            <h2 className="font-display font-semibold text-base text-slate-900">
              Catálogo de materiais
            </h2>
            <span
              data-testid="produtos-count"
              className="text-xs font-mono text-slate-500 tabular-nums"
            >
              {list.length} de {produtos.length}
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
              onClick={() => onExportCSV(list)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Exportar CSV
            </button>
            <button
              type="button"
              onClick={onImport}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
              Importar
            </button>
            <button
              type="button"
              onClick={onNew}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Novo material
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-3 border-t border-slate-100">
          <span className="text-xs font-medium text-slate-500">
            Relatórios PDF por colaborador (EPI e EPC incluem CA e Validade do CA):
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Selecionar colaborador para relatório PDF"
              value={reportColabId}
              onChange={(e) => setReportColabId(e.target.value)}
              className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 max-w-[220px]"
            >
              <option value="">Todos os colaboradores</option>
              {sortedColabs.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nome} ({c.matricula})
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => onExportGroupPDF('epi', reportColabId || undefined)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg transition-colors whitespace-nowrap"
            >
              <FileText className="w-3.5 h-3.5" />
              Relatório PDF EPI
            </button>
            <button
              type="button"
              onClick={() => onExportGroupPDF('epc', reportColabId || undefined)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg transition-colors whitespace-nowrap"
            >
              <FileText className="w-3.5 h-3.5" />
              Relatório PDF EPC
            </button>
            <button
              type="button"
              onClick={() => onExportGroupPDF('ferramental', reportColabId || undefined)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg transition-colors whitespace-nowrap"
            >
              <FileText className="w-3.5 h-3.5" />
              Relatório PDF Ferramental
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="relative lg:col-span-2">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              aria-label="Filtrar materiais por nome, SKU, código de barras ou localização"
              value={filter.query}
              onChange={(e) => onFilterChange('query', e.target.value)}
              placeholder="Filtrar por nome, SKU, código de barras, lote ou local..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            />
          </div>

          <select
            aria-label="Filtrar por categoria"
            value={filter.categoria}
            onChange={(e) => onFilterChange('categoria', e.target.value)}
            className="px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="">Todas as categorias</option>
            {categorias.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <div className="flex gap-2">
            <select
              aria-label="Filtrar por nível de estoque ou validade"
              value={filter.estoque}
              onChange={(e) =>
                onFilterChange('estoque', e.target.value as ProdutosFilter['estoque'])
              }
              className="flex-1 min-w-0 px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="">Todo o estoque</option>
              <option value="critico">Estoque crítico</option>
              <option value="normal">Estoque normal</option>
              <option value="vencendo">Validade próxima / vencido</option>
            </select>

            {hasFilter && (
              <button
                type="button"
                onClick={onClearFilters}
                aria-label="Limpar filtros de materiais"
                title="Limpar filtros"
                className="px-2.5 py-2 text-slate-600 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors shrink-0"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Data Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
              <th className="px-5 py-3">SKU / EAN</th>
              <th className="px-4 py-3">Material</th>
              <th className="px-4 py-3">Categoria</th>
              <th className="px-4 py-3">Local</th>
              <th className="px-4 py-3">Cadastro</th>
              <th className="px-4 py-3 text-right">Saldo</th>
              <th className="px-4 py-3 text-right">Preço unit.</th>
              <th className="px-5 py-3 text-right">Ações</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {list.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-5 py-12 text-center">
                  <p className="text-sm text-slate-500">
                    {hasFilter
                      ? 'Nenhum material encontrado com os filtros aplicados.'
                      : 'Nenhum material cadastrado ainda.'}
                  </p>
                  {hasFilter ? (
                    <button
                      type="button"
                      onClick={onClearFilters}
                      className="mt-2.5 text-xs font-semibold text-blue-600 hover:underline"
                    >
                      Limpar filtros
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={onNew}
                      className="mt-2.5 inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:underline"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Cadastrar primeiro material
                    </button>
                  )}
                </td>
              </tr>
            ) : (
              list.map((p) => {
                const critico = Number(p.estoque) <= Number(p.minimo);
                const expStatus = getExpiryStatus(p.validade);
                const group = classifyMaterialReportGroup(p);
                const showCa = group === 'epi' || group === 'epc' || Boolean(p.ca || p.validadeCa);
                const caInfo = showCa ? getCaComplianceStatus(p) : null;
                return (
                  <tr key={p.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="px-5 py-3 font-mono text-xs whitespace-nowrap">
                      <span className="text-slate-700 font-medium block">{p.sku}</span>
                      {p.codigoBarras && (
                        <span className="text-[11px] text-slate-400 tabular-nums">
                          {p.codigoBarras}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span className="font-medium text-slate-900 block leading-snug">
                        {p.nome}
                      </span>
                      {(p.lote || p.validade || caInfo) && (
                        <span className="text-[11px] text-slate-400 font-mono block mt-0.5">
                          {caInfo && (
                            <span
                              className={
                                caInfo.statusKind === 'vencido' || caInfo.statusKind === 'sem_ca'
                                  ? 'text-rose-600 font-semibold'
                                  : caInfo.statusKind === 'vencendo' || caInfo.statusKind === 'sem_validade'
                                    ? 'text-amber-700 font-semibold'
                                    : 'text-emerald-700 font-medium'
                              }
                            >
                              {caInfo.ca ? `CA ${caInfo.ca}` : 'Sem CA'}
                              {caInfo.validadeCa
                                ? ` · Val. CA ${formatDateOnly(caInfo.validadeCa)} (${caInfo.previsaoLabel})`
                                : ' · Sem validade CA'}
                            </span>
                          )}
                          {caInfo && (p.lote || p.validade) ? ' · ' : ''}
                          {p.lote ? `Lote ${p.lote}` : ''}
                          {p.lote && p.validade ? ' · ' : ''}
                          {p.validade && (
                            <span
                              className={
                                expStatus === 'vencido'
                                  ? 'text-rose-600 font-semibold'
                                  : expStatus === 'vencendo'
                                    ? 'text-amber-700 font-semibold'
                                    : ''
                              }
                            >
                              {expStatus === 'vencido'
                                ? `Vencido ${formatDateOnly(p.validade)}`
                                : `Val. ${formatDateOnly(p.validade)}`}
                            </span>
                          )}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600 whitespace-nowrap">
                      {p.categoria}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-500 whitespace-nowrap">
                      {p.local || '-'}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap">
                      {formatDateOnly(p.dataCadastro)}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <span
                        className={`font-mono text-xs font-semibold tabular-nums ${
                          critico ? 'text-rose-600' : 'text-emerald-700'
                        }`}
                      >
                        {formatQuantity(p.estoque)} {p.unidade}
                      </span>
                      <span className="block text-[11px] font-mono text-slate-400 tabular-nums">
                        {critico ? 'Crítico · ' : ''}Mín: {formatQuantity(p.minimo)}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                      {formatCurrency(p.preco)}
                    </td>
                    <td className="px-5 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onOpenCode(p)}
                          aria-label={`Gerar QR Code e código de barras de ${p.nome}`}
                          title="QR Code / Código de barras"
                          className="p-1.5 text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded-md transition-colors"
                        >
                          <QrCode className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onViewHistory(p.nome)}
                          aria-label={`Ver histórico de ${p.nome}`}
                          title="Ver movimentações deste material"
                          className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors"
                        >
                          <History className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onEdit(p)}
                          aria-label={`Editar ${p.nome}`}
                          title="Editar (inclui data de cadastro)"
                          className="p-1.5 text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded-md transition-colors"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDelete(p)}
                          aria-label={`Excluir ${p.nome}`}
                          title="Excluir"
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
