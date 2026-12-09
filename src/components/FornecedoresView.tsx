import {
  Edit2,
  FileSpreadsheet,
  History,
  Plus,
  QrCode,
  RotateCcw,
  Search,
  Trash2,
} from 'lucide-react';
import type { Fornecedor, FornecedoresFilter } from '../types/warehouse';
import { filterFornecedores, formatDateOnly } from '../utils/warehouseLogic';

interface FornecedoresViewProps {
  fornecedores: Fornecedor[];
  categorias: string[];
  filter: FornecedoresFilter;
  onFilterChange: <K extends keyof FornecedoresFilter>(
    key: K,
    value: FornecedoresFilter[K]
  ) => void;
  onClearFilters: () => void;
  onNew: () => void;
  onEdit: (fornecedor: Fornecedor) => void;
  onDelete: (fornecedor: Fornecedor) => void;
  onViewHistory: (fornecedorNome: string) => void;
  onOpenCode: (fornecedor: Fornecedor) => void;
  onImport: () => void;
}

export function FornecedoresView({
  fornecedores,
  categorias,
  filter,
  onFilterChange,
  onClearFilters,
  onNew,
  onEdit,
  onDelete,
  onViewHistory,
  onOpenCode,
  onImport,
}: FornecedoresViewProps) {
  const list = filterFornecedores(fornecedores, filter);
  const hasFilter = Boolean(filter.query || filter.categoria);

  return (
    <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
      <div className="p-5 border-b border-slate-200 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-baseline gap-2.5">
            <h2 className="font-display font-semibold text-base text-slate-900">
              Fornecedores cadastrados
            </h2>
            <span
              data-testid="fornecedores-count"
              className="text-xs font-mono text-slate-500 tabular-nums"
            >
              {list.length} de {fornecedores.length}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onImport}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
              Importar planilha
            </button>
            <button
              type="button"
              onClick={onNew}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Novo fornecedor
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="relative sm:col-span-2">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              aria-label="Filtrar fornecedores por razão social, CNPJ ou vendedor"
              value={filter.query}
              onChange={(e) => onFilterChange('query', e.target.value)}
              placeholder="Filtrar por razão social, CNPJ ou vendedor..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            />
          </div>

          <div className="flex gap-2">
            <select
              aria-label="Filtrar fornecedores por categoria"
              value={filter.categoria}
              onChange={(e) => onFilterChange('categoria', e.target.value)}
              className="flex-1 min-w-0 px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="">Todas as categorias</option>
              {categorias.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>

            {hasFilter && (
              <button
                type="button"
                onClick={onClearFilters}
                aria-label="Limpar filtros de fornecedores"
                title="Limpar filtros"
                className="px-2.5 py-2 text-slate-600 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors shrink-0"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
              <th className="px-5 py-3">CNPJ</th>
              <th className="px-4 py-3">Fornecedor</th>
              <th className="px-4 py-3">Categoria</th>
              <th className="px-4 py-3">Contato</th>
              <th className="px-4 py-3">Telefone / E-mail</th>
              <th className="px-4 py-3">Cadastro</th>
              <th className="px-5 py-3 text-right">Ações</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {list.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-5 py-12 text-center">
                  <p className="text-sm text-slate-500">
                    {hasFilter
                      ? 'Nenhum fornecedor encontrado com os filtros aplicados.'
                      : 'Nenhum fornecedor cadastrado ainda.'}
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
                      Cadastrar primeiro fornecedor
                    </button>
                  )}
                </td>
              </tr>
            ) : (
              list.map((f) => (
                <tr key={f.id} className="hover:bg-slate-50/80 transition-colors">
                  <td className="px-5 py-3 font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                    {f.cnpj}
                  </td>
                  <td className="px-4 py-3 font-medium text-slate-900">
                    <div>{f.nome}</div>
                    {f.site && (
                      <div className="text-[11px] font-mono text-slate-400 truncate max-w-[220px]">
                        {f.site}
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600 whitespace-nowrap">
                    {f.categoria}
                  </td>
                  <td className="px-4 py-3 text-sm text-slate-600 whitespace-nowrap">
                    {f.contato || '-'}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-500">
                    <div className="font-mono tabular-nums">{f.telefone || '-'}</div>
                    {f.email && <div className="text-slate-400">{f.email}</div>}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap">
                    {formatDateOnly(f.dataCadastro)}
                  </td>
                  <td className="px-5 py-3 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onOpenCode(f)}
                        aria-label={`Gerar QR Code de ${f.nome}`}
                        title="Gerar QR Code"
                        className="p-1.5 text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded-md transition-colors"
                      >
                        <QrCode className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onViewHistory(f.nome)}
                        aria-label={`Ver entradas de ${f.nome}`}
                        title="Ver entradas deste fornecedor"
                        className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors"
                      >
                        <History className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onEdit(f)}
                        aria-label={`Editar ${f.nome}`}
                        title="Editar"
                        className="p-1.5 text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded-md transition-colors"
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDelete(f)}
                        aria-label={`Excluir ${f.nome}`}
                        title="Excluir"
                        className="p-1.5 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-md transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
