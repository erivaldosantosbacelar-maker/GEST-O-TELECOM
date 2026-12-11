import {
  Edit2,
  FileSpreadsheet,
  FileText,
  History,
  PackagePlus,
  QrCode,
  RotateCcw,
  Search,
  Trash2,
  UserPlus,
} from 'lucide-react';
import type {
  Colaborador,
  ColaboradoresFilter,
  MaterialReportGroup,
} from '../types/warehouse';
import { filterColaboradores, formatDateOnly } from '../utils/warehouseLogic';

interface ColaboradoresViewProps {
  colaboradores: Colaborador[];
  setores: string[];
  filter: ColaboradoresFilter;
  onFilterChange: <K extends keyof ColaboradoresFilter>(
    key: K,
    value: ColaboradoresFilter[K]
  ) => void;
  onClearFilters: () => void;
  onNew: () => void;
  onEdit: (colaborador: Colaborador) => void;
  onDelete: (colaborador: Colaborador) => void;
  onLaunchMaterials: (colaboradorId: string) => void;
  onViewHistory: (colaboradorNome: string) => void;
  onOpenCode: (colaborador: Colaborador) => void;
  onExportPDF: (list: Colaborador[]) => void;
  onExportGroupPDF: (group: MaterialReportGroup, list: Colaborador[]) => void;
  onExportCSV: (list: Colaborador[]) => void;
  onImport: () => void;
}

export function ColaboradoresView({
  colaboradores,
  setores,
  filter,
  onFilterChange,
  onClearFilters,
  onNew,
  onEdit,
  onDelete,
  onLaunchMaterials,
  onViewHistory,
  onOpenCode,
  onExportPDF,
  onExportGroupPDF,
  onExportCSV,
  onImport,
}: ColaboradoresViewProps) {
  const list = filterColaboradores(colaboradores, filter);
  const hasFilter = Boolean(filter.query || filter.setor || filter.status);

  return (
    <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
      <div className="p-5 border-b border-slate-200 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-baseline gap-2.5">
            <h2 className="font-display font-semibold text-base text-slate-900">
              Equipe e colaboradores
            </h2>
            <span
              data-testid="colaboradores-count"
              className="text-xs font-mono text-slate-500 tabular-nums"
            >
              {list.length} de {colaboradores.length}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onExportPDF(list)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg transition-colors whitespace-nowrap"
            >
              <FileText className="w-3.5 h-3.5" />
              Relatório PDF
            </button>
            <button
              type="button"
              onClick={() => onExportCSV(list)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
              Exportar CSV
            </button>
            <button
              type="button"
              onClick={onImport}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-blue-600" />
              Importar planilha
            </button>
            <button
              type="button"
              onClick={onNew}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap"
            >
              <UserPlus className="w-3.5 h-3.5" />
              Novo colaborador
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-3 border-t border-slate-100">
          <span className="text-xs font-medium text-slate-500">
            Relatórios PDF por colaborador (EPI e EPC incluem CA e Validade do CA):
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onExportGroupPDF('epi', list)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg transition-colors whitespace-nowrap"
            >
              <FileText className="w-3.5 h-3.5" />
              Relatório PDF EPI
            </button>
            <button
              type="button"
              onClick={() => onExportGroupPDF('epc', list)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg transition-colors whitespace-nowrap"
            >
              <FileText className="w-3.5 h-3.5" />
              Relatório PDF EPC
            </button>
            <button
              type="button"
              onClick={() => onExportGroupPDF('ferramental', list)}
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
              aria-label="Filtrar colaboradores por nome, matrícula ou cargo"
              value={filter.query}
              onChange={(e) => onFilterChange('query', e.target.value)}
              placeholder="Filtrar por nome do colaborador, matrícula ou cargo..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            />
          </div>

          <select
            aria-label="Filtrar por setor"
            value={filter.setor}
            onChange={(e) => onFilterChange('setor', e.target.value)}
            className="px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="">Todos os setores</option>
            {setores.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          <div className="flex gap-2">
            <select
              aria-label="Filtrar por status"
              value={filter.status}
              onChange={(e) =>
                onFilterChange('status', e.target.value as ColaboradoresFilter['status'])
              }
              className="flex-1 min-w-0 px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="">Todos os status</option>
              <option value="Ativo">Ativo</option>
              <option value="Inativo">Inativo</option>
            </select>

            {hasFilter && (
              <button
                type="button"
                onClick={onClearFilters}
                aria-label="Limpar filtros de colaboradores"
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
              <th className="px-5 py-3">Matrícula</th>
              <th className="px-4 py-3">Nome completo</th>
              <th className="px-4 py-3">Setor</th>
              <th className="px-4 py-3">Cargo</th>
              <th className="px-4 py-3">Contato</th>
              <th className="px-4 py-3">Cadastro</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-5 py-3 text-right">Ações</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {list.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-5 py-12 text-center">
                  <p className="text-sm text-slate-500">
                    {hasFilter
                      ? 'Nenhum colaborador encontrado com os filtros aplicados.'
                      : 'Nenhum colaborador cadastrado ainda.'}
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
                      <UserPlus className="w-3.5 h-3.5" />
                      Cadastrar primeiro colaborador
                    </button>
                  )}
                </td>
              </tr>
            ) : (
              list.map((c) => (
                <tr key={c.id} className="hover:bg-slate-50/80 transition-colors">
                  <td className="px-5 py-3 font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                    {c.matricula}
                  </td>
                  <td className="px-4 py-3 font-medium text-slate-900 whitespace-nowrap">
                    <div>{c.nome}</div>
                    {(c.numBotina || c.numCalca || c.numCamisa || c.dataDemissao) && (
                      <div className="text-[11px] font-normal font-mono text-slate-500 mt-0.5">
                        {[
                          c.numBotina ? `Botina ${c.numBotina}` : '',
                          c.numCalca ? `Calça ${c.numCalca}` : '',
                          c.numCamisa ? `Camisa ${c.numCamisa}` : '',
                          c.dataDemissao ? `Dem. ${formatDateOnly(c.dataDemissao)}` : '',
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600 whitespace-nowrap">
                    {c.setor}
                  </td>
                  <td className="px-4 py-3 text-sm text-slate-600 whitespace-nowrap">
                    {c.cargo}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-500 whitespace-nowrap">
                    {c.contato || '-'}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap">
                    {formatDateOnly(c.dataCadastro)}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    <span
                      className={`text-xs font-semibold ${
                        c.status === 'Ativo' ? 'text-emerald-700' : 'text-slate-400'
                      }`}
                    >
                      {c.status}
                    </span>
                  </td>
                  <td className="px-5 py-3 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onLaunchMaterials(c.id)}
                        disabled={c.status === 'Inativo'}
                        aria-label={`Lançar materiais para ${c.nome}`}
                        title={
                          c.status === 'Inativo'
                            ? 'Colaborador inativo'
                            : 'Lançar vários materiais para este colaborador'
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 disabled:opacity-40 rounded-md transition-colors mr-1"
                      >
                        <PackagePlus className="w-3.5 h-3.5" />
                        Lançar
                      </button>
                      <button
                        type="button"
                        onClick={() => onExportGroupPDF('epi', [c])}
                        aria-label={`Relatório PDF EPI de ${c.nome}`}
                        title={`Relatório PDF de EPI (com CA e Validade do CA) de ${c.nome}`}
                        className="inline-flex items-center gap-1 px-2 py-1.5 text-[11px] font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 rounded-md transition-colors"
                      >
                        <FileText className="w-3 h-3" />
                        EPI
                      </button>
                      <button
                        type="button"
                        onClick={() => onExportGroupPDF('epc', [c])}
                        aria-label={`Relatório PDF EPC de ${c.nome}`}
                        title={`Relatório PDF de EPC (com CA e Validade do CA) de ${c.nome}`}
                        className="inline-flex items-center gap-1 px-2 py-1.5 text-[11px] font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 rounded-md transition-colors"
                      >
                        <FileText className="w-3 h-3" />
                        EPC
                      </button>
                      <button
                        type="button"
                        onClick={() => onExportGroupPDF('ferramental', [c])}
                        aria-label={`Relatório PDF Ferramental de ${c.nome}`}
                        title={`Relatório PDF de Ferramental de ${c.nome}`}
                        className="inline-flex items-center gap-1 px-2 py-1.5 text-[11px] font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 rounded-md transition-colors mr-1"
                      >
                        <FileText className="w-3 h-3" />
                        Ferram.
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenCode(c)}
                        aria-label={`Gerar crachá QR de ${c.nome}`}
                        title="Crachá QR Code"
                        className="p-1.5 text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded-md transition-colors"
                      >
                        <QrCode className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onViewHistory(c.nome)}
                        aria-label={`Ver histórico de ${c.nome}`}
                        title="Ver retiradas e gerar PDF"
                        className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors"
                      >
                        <History className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onEdit(c)}
                        aria-label={`Editar ${c.nome}`}
                        title="Editar"
                        className="p-1.5 text-slate-500 hover:text-blue-600 hover:bg-blue-50 rounded-md transition-colors"
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDelete(c)}
                        aria-label={`Excluir ${c.nome}`}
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
