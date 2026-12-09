import {
  CheckCircle2,
  FileText,
  Plus,
  Search,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import type { Emprestimo, WarehouseDB } from '../types/warehouse';
import { generateCautelaPDF } from '../utils/pdfGenerator';
import {
  formatDateOnly,
  formatQuantity,
  isEmprestimoAtrasado,
  normalizeText,
  todayISODate,
} from '../utils/warehouseLogic';

type StatusFilter = '' | 'aberto' | 'atrasado' | 'devolvido';

interface EmprestimosViewProps {
  db: WarehouseDB;
  onCreate: (payload: {
    produtoId: string;
    colaboradorId: string;
    quantidade: number;
    dataRetirada: string;
    dataPrevisao: string;
    baixarEstoque: boolean;
    obs: string;
  }) => boolean;
  onDevolver: (empId: string, dataDevolucao: string, condicao: string) => void;
  onDelete: (emp: Emprestimo) => void;
  onNotify: (text: string, type?: 'success' | 'error' | 'info') => void;
}

export function EmprestimosView({
  db,
  onCreate,
  onDevolver,
  onDelete,
  onNotify,
}: EmprestimosViewProps) {
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('');
  const [newOpen, setNewOpen] = useState(false);
  const [returningEmp, setReturningEmp] = useState<Emprestimo | null>(null);

  // New loan form state
  const [produtoId, setProdutoId] = useState('');
  const [colaboradorId, setColaboradorId] = useState('');
  const [quantidade, setQuantidade] = useState('1');
  const [dataRetirada, setDataRetirada] = useState(() => todayISODate());
  const [dataPrevisao, setDataPrevisao] = useState(() => {
    const d = new Date(Date.now() + 86400000 * 3);
    return todayISODate(d.getTime());
  });
  const [baixarEstoque, setBaixarEstoque] = useState(true);
  const [obs, setObs] = useState('');

  // Return modal state
  const [dataDevolucao, setDataDevolucao] = useState(() => todayISODate());
  const [condicao, setCondicao] = useState('');

  const prodMap = useMemo(() => new Map(db.produtos.map((p) => [p.id, p])), [db.produtos]);
  const colMap = useMemo(() => new Map(db.colaboradores.map((c) => [c.id, c])), [db.colaboradores]);
  const activeColabs = useMemo(
    () => db.colaboradores.filter((c) => c.status === 'Ativo'),
    [db.colaboradores]
  );

  const emprestimos = db.emprestimos ?? [];
  const todayStr = todayISODate();

  const counts = useMemo(() => {
    let abertos = 0;
    let atrasados = 0;
    let devolvidos = 0;
    for (const e of emprestimos) {
      if (e.status === 'Devolvido') {
        devolvidos++;
      } else {
        abertos++;
        if (isEmprestimoAtrasado(e, todayStr)) atrasados++;
      }
    }
    return { total: emprestimos.length, abertos, atrasados, devolvidos };
  }, [emprestimos, todayStr]);

  const list = useMemo(() => {
    const q = normalizeText(query);
    return emprestimos.filter((e) => {
      const atrasado = isEmprestimoAtrasado(e, todayStr);
      if (statusFilter === 'aberto' && e.status !== 'Em aberto') return false;
      if (statusFilter === 'atrasado' && !atrasado) return false;
      if (statusFilter === 'devolvido' && e.status !== 'Devolvido') return false;

      if (!q) return true;
      const prod = prodMap.get(e.produtoId);
      const col = colMap.get(e.colaboradorId);
      return (
        normalizeText(e.id).includes(q) ||
        normalizeText(e.obs).includes(q) ||
        normalizeText(prod?.nome ?? '').includes(q) ||
        normalizeText(prod?.sku ?? '').includes(q) ||
        normalizeText(col?.nome ?? '').includes(q) ||
        normalizeText(col?.matricula ?? '').includes(q)
      );
    });
  }, [emprestimos, query, statusFilter, todayStr, prodMap, colMap]);

  const handleOpenNew = () => {
    setProdutoId(db.produtos[0]?.id ?? '');
    setColaboradorId(activeColabs[0]?.id ?? '');
    setQuantidade('1');
    setDataRetirada(todayISODate());
    setDataPrevisao(todayISODate(Date.now() + 86400000 * 3));
    setBaixarEstoque(true);
    setObs('');
    setNewOpen(true);
  };

  const handleCreateSubmit = (e: FormEvent) => {
    e.preventDefault();
    const ok = onCreate({
      produtoId,
      colaboradorId,
      quantidade: Number(quantidade),
      dataRetirada,
      dataPrevisao,
      baixarEstoque,
      obs,
    });
    if (ok) setNewOpen(false);
  };

  const handleReturnSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!returningEmp) return;
    onDevolver(returningEmp.id, dataDevolucao, condicao);
    setReturningEmp(null);
    setCondicao('');
  };

  return (
    <div className="space-y-6">
      {/* Compact KPI Strip */}
      <section className="bg-white border border-slate-200 rounded-xl grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 divide-x divide-slate-200">
        <div className="p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500">Total de cautelas</p>
          <p className="mt-1.5 text-2xl font-display font-bold text-slate-900 tabular-nums">
            {counts.total}
          </p>
        </div>
        <div className="p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500">Em aberto</p>
          <p className="mt-1.5 text-2xl font-display font-bold text-amber-700 tabular-nums">
            {counts.abertos}
          </p>
        </div>
        <div className="p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500">Em atraso</p>
          <p
            className={`mt-1.5 text-2xl font-display font-bold tabular-nums ${
              counts.atrasados > 0 ? 'text-rose-600' : 'text-slate-900'
            }`}
          >
            {counts.atrasados}
          </p>
        </div>
        <div className="p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500">Devolvidos</p>
          <p className="mt-1.5 text-2xl font-display font-bold text-emerald-700 tabular-nums">
            {counts.devolvidos}
          </p>
        </div>
      </section>

      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-5 border-b border-slate-200 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-display font-semibold text-base text-slate-900">
                Cautela e empréstimo de ferramentas
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Controle retiradas com previsão de devolução, baixa automática e termo PDF
              </p>
            </div>
            <button
              type="button"
              onClick={handleOpenNew}
              disabled={db.produtos.length === 0 || activeColabs.length === 0}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-40 rounded-lg transition-colors whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Novo empréstimo
            </button>
          </div>

          <div className="flex flex-col md:flex-row md:items-center gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                aria-label="Filtrar empréstimos por material, colaborador ou OS"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filtrar por material, colaborador, matrícula ou OS..."
                className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
              {(
                [
                  { id: '', label: 'Todos' },
                  { id: 'aberto', label: 'Em aberto' },
                  { id: 'atrasado', label: 'Atrasados' },
                  { id: 'devolvido', label: 'Devolvidos' },
                ] as Array<{ id: StatusFilter; label: string }>
              ).map((tab) => (
                <button
                  key={tab.id || 'all'}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    statusFilter === tab.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                <th className="px-5 py-3">Status</th>
                <th className="px-4 py-3">Material / Equipamento</th>
                <th className="px-4 py-3 text-right">Qtd</th>
                <th className="px-4 py-3">Colaborador</th>
                <th className="px-4 py-3">Retirada</th>
                <th className="px-4 py-3">Prev. / Devolução</th>
                <th className="px-5 py-3 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {list.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-12 text-center text-sm text-slate-500">
                    Nenhum empréstimo encontrado para os filtros aplicados.
                  </td>
                </tr>
              ) : (
                list.map((e) => {
                  const prod = prodMap.get(e.produtoId);
                  const col = colMap.get(e.colaboradorId);
                  const atrasado = isEmprestimoAtrasado(e, todayStr);
                  return (
                    <tr key={e.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="px-5 py-3 whitespace-nowrap">
                        <span
                          className={`text-xs font-semibold ${
                            e.status === 'Devolvido'
                              ? 'text-emerald-700'
                              : atrasado
                                ? 'text-rose-600'
                                : 'text-amber-700'
                          }`}
                        >
                          {e.status === 'Devolvido'
                            ? 'Devolvido'
                            : atrasado
                              ? 'Atrasado'
                              : 'Em aberto'}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span className="font-medium text-slate-900 block leading-snug">
                          {prod ? prod.nome : 'Material removido'}
                        </span>
                        <span className="text-xs font-mono text-slate-400">
                          {prod?.sku ?? e.id}
                          {e.obs ? ` · ${e.obs}` : ''}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs font-semibold tabular-nums whitespace-nowrap text-slate-800">
                        {formatQuantity(e.quantidade)} {prod?.unidade ?? ''}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span className="text-slate-800 block leading-snug">
                          {col ? col.nome : '-'}
                        </span>
                        {col && <span className="text-xs text-slate-400">{col.setor}</span>}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap">
                        {formatDateOnly(e.dataRetirada)}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs tabular-nums whitespace-nowrap">
                        <span className={atrasado ? 'text-rose-600 font-semibold' : 'text-slate-600'}>
                          {e.status === 'Devolvido' && e.dataDevolucao
                            ? formatDateOnly(e.dataDevolucao)
                            : formatDateOnly(e.dataPrevisao)}
                        </span>
                        {e.condicaoDevolucao && (
                          <span className="block text-[11px] font-sans text-slate-400 truncate max-w-[180px]">
                            {e.condicaoDevolucao}
                          </span>
                        )}
                      </td>
                      <td className="px-5 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          {e.status === 'Em aberto' && (
                            <button
                              type="button"
                              onClick={() => {
                                setReturningEmp(e);
                                setDataDevolucao(todayISODate());
                                setCondicao('');
                              }}
                              aria-label={`Registrar devolução de ${prod?.nome ?? e.id}`}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded-md transition-colors mr-1"
                            >
                              <Undo2 className="w-3.5 h-3.5" />
                              Devolver
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              generateCautelaPDF(e, db);
                              onNotify('Termo de cautela PDF gerado.', 'info');
                            }}
                            aria-label={`Gerar termo PDF da cautela ${e.id}`}
                            title="Emitir termo de cautela PDF"
                            className="p-1.5 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-md transition-colors"
                          >
                            <FileText className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDelete(e)}
                            aria-label={`Excluir cautela ${e.id}`}
                            title="Excluir registro"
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

      {/* New Loan Modal */}
      {newOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="new-emp-title"
          className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4"
          onClick={() => setNewOpen(false)}
        >
          <div
            className="bg-white rounded-xl border border-slate-200 shadow-2xl w-full max-w-lg overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <h3 id="new-emp-title" className="font-display font-semibold text-base text-slate-900">
                Novo empréstimo (cautela)
              </h3>
              <button
                type="button"
                onClick={() => setNewOpen(false)}
                aria-label="Fechar janela"
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreateSubmit} className="p-6 space-y-4">
              <div>
                <label htmlFor="emp-prod" className="block text-xs font-medium text-slate-600 mb-1">
                  Material / Ferramenta *
                </label>
                <select
                  id="emp-prod"
                  required
                  value={produtoId}
                  onChange={(e) => setProdutoId(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  {db.produtos.map((p) => (
                    <option key={p.id} value={p.id}>
                      [{p.sku}] {p.nome} (Saldo: {formatQuantity(p.estoque)} {p.unidade})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label htmlFor="emp-colab" className="block text-xs font-medium text-slate-600 mb-1">
                    Colaborador *
                  </label>
                  <select
                    id="emp-colab"
                    required
                    value={colaboradorId}
                    onChange={(e) => setColaboradorId(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    {activeColabs.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nome} ({c.setor})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="emp-qtd" className="block text-xs font-medium text-slate-600 mb-1">
                    Quantidade *
                  </label>
                  <input
                    id="emp-qtd"
                    type="number"
                    min="0.01"
                    step="any"
                    required
                    value={quantidade}
                    onChange={(e) => setQuantidade(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="emp-ret" className="block text-xs font-medium text-slate-600 mb-1">
                    Data de retirada *
                  </label>
                  <input
                    id="emp-ret"
                    type="date"
                    required
                    value={dataRetirada}
                    onChange={(e) => setDataRetirada(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label htmlFor="emp-prev" className="block text-xs font-medium text-slate-600 mb-1">
                    Previsão de devolução *
                  </label>
                  <input
                    id="emp-prev"
                    type="date"
                    required
                    value={dataPrevisao}
                    onChange={(e) => setDataPrevisao(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="emp-obs" className="block text-xs font-medium text-slate-600 mb-1">
                  Observação / OS / Obra
                </label>
                <input
                  id="emp-obs"
                  type="text"
                  value={obs}
                  onChange={(e) => setObs(e.target.value)}
                  placeholder="Ex: OS #910 — Manutenção elétrica"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-600 select-none">
                <input
                  type="checkbox"
                  checked={baixarEstoque}
                  onChange={(e) => setBaixarEstoque(e.target.checked)}
                  className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                />
                Baixar do estoque agora e devolver automaticamente quando retornar
              </label>

              <div className="pt-4 border-t border-slate-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setNewOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg"
                >
                  Registrar cautela
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Return Modal */}
      {returningEmp && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="ret-emp-title"
          className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4"
          onClick={() => setReturningEmp(null)}
        >
          <div
            className="bg-white rounded-xl border border-slate-200 shadow-2xl w-full max-w-md overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <h3 id="ret-emp-title" className="font-display font-semibold text-base text-slate-900">
                Registrar devolução
              </h3>
              <button
                type="button"
                onClick={() => setReturningEmp(null)}
                aria-label="Fechar janela"
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleReturnSubmit} className="p-6 space-y-4">
              <p className="text-sm text-slate-600">
                Confirmar devolução de{' '}
                <span className="font-semibold text-slate-900">
                  {formatQuantity(returningEmp.quantidade)}{' '}
                  {prodMap.get(returningEmp.produtoId)?.unidade ?? ''}{' '}
                  {prodMap.get(returningEmp.produtoId)?.nome ?? 'material'}
                </span>
                {returningEmp.baixarEstoque
                  ? '. O saldo será retornado ao estoque automaticamente.'
                  : '.'}
              </p>

              <div>
                <label htmlFor="ret-data" className="block text-xs font-medium text-slate-600 mb-1">
                  Data de devolução *
                </label>
                <input
                  id="ret-data"
                  type="date"
                  required
                  value={dataDevolucao}
                  onChange={(e) => setDataDevolucao(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label htmlFor="ret-cond" className="block text-xs font-medium text-slate-600 mb-1">
                  Condição do material na devolução
                </label>
                <input
                  id="ret-cond"
                  type="text"
                  value={condicao}
                  onChange={(e) => setCondicao(e.target.value)}
                  placeholder="Ex: Bom estado, funcionando normalmente..."
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div className="pt-4 border-t border-slate-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setReturningEmp(null)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  Confirmar devolução
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
