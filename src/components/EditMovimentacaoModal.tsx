import { ArrowDownLeft, ArrowUpRight, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import type {
  Colaborador,
  Fornecedor,
  Movimentacao,
  Produto,
  TipoMovimentacao,
} from '../types/warehouse';
import {
  formatQuantity,
  fromDateTimeLocalInput,
  toDateTimeLocalInput,
} from '../utils/warehouseLogic';

interface EditMovimentacaoModalProps {
  mov: Movimentacao;
  produto?: Produto;
  colaboradores: Colaborador[];
  fornecedores: Fornecedor[];
  onSave: (
    movId: string,
    patch: {
      data: string;
      tipo: TipoMovimentacao;
      quantidade: number;
      colaboradorId: string;
      fornecedorId: string;
      obs: string;
    }
  ) => boolean;
  onClose: () => void;
}

export function EditMovimentacaoModal({
  mov,
  produto,
  colaboradores,
  fornecedores,
  onSave,
  onClose,
}: EditMovimentacaoModalProps) {
  const [dataLocal, setDataLocal] = useState(() => toDateTimeLocalInput(mov.data));
  const [tipo, setTipo] = useState<TipoMovimentacao>(mov.tipo);
  const [quantidade, setQuantidade] = useState(String(mov.quantidade));
  const [colaboradorId, setColaboradorId] = useState(mov.colaboradorId);
  const [fornecedorId, setFornecedorId] = useState(mov.fornecedorId);
  const [obs, setObs] = useState(mov.obs);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const ok = onSave(mov.id, {
      data: fromDateTimeLocalInput(dataLocal, mov.data),
      tipo,
      quantidade: Number(quantidade),
      colaboradorId,
      fornecedorId: tipo === 'Entrada' ? fornecedorId : '',
      obs,
    });
    if (ok) onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-mov-title"
      className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-xl border border-slate-200 shadow-2xl w-full max-w-lg max-h-[92vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
          <div>
            <h3 id="edit-mov-title" className="font-display font-semibold text-base text-slate-900">
              Editar movimentação
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {produto ? `[${produto.sku}] ${produto.nome}` : 'Material removido'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela de edição"
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto">
          <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setTipo('Saída')}
              aria-pressed={tipo === 'Saída'}
              className={`py-2 px-3 rounded-md text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors ${
                tipo === 'Saída'
                  ? 'bg-white text-amber-800 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ArrowUpRight className="w-3.5 h-3.5" />
              Saída
            </button>
            <button
              type="button"
              onClick={() => setTipo('Entrada')}
              aria-pressed={tipo === 'Entrada'}
              className={`py-2 px-3 rounded-md text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors ${
                tipo === 'Entrada'
                  ? 'bg-white text-emerald-800 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ArrowDownLeft className="w-3.5 h-3.5" />
              Entrada
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="edit-mov-data"
                className="block text-xs font-medium text-slate-600 mb-1"
              >
                Data e hora da movimentação *
              </label>
              <input
                id="edit-mov-data"
                type="datetime-local"
                required
                value={dataLocal}
                onChange={(e) => setDataLocal(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label
                htmlFor="edit-mov-qtd"
                className="block text-xs font-medium text-slate-600 mb-1"
              >
                Quantidade ({produto?.unidade ?? 'UN'}) *
              </label>
              <input
                id="edit-mov-qtd"
                type="number"
                min="0.01"
                step="any"
                required
                value={quantidade}
                onChange={(e) => setQuantidade(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              {produto && (
                <p className="text-[11px] font-mono text-slate-400 mt-1 tabular-nums">
                  Saldo atual: {formatQuantity(produto.estoque)} {produto.unidade} (ajustado automaticamente)
                </p>
              )}
            </div>
          </div>

          <div>
            <label
              htmlFor="edit-mov-colab"
              className="block text-xs font-medium text-slate-600 mb-1"
            >
              Colaborador responsável *
            </label>
            <select
              id="edit-mov-colab"
              required
              value={colaboradorId}
              onChange={(e) => setColaboradorId(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="">Selecione...</option>
              {colaboradores.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nome} ({c.setor})
                </option>
              ))}
            </select>
          </div>

          {tipo === 'Entrada' && (
            <div>
              <label
                htmlFor="edit-mov-forn"
                className="block text-xs font-medium text-slate-600 mb-1"
              >
                Fornecedor
              </label>
              <select
                id="edit-mov-forn"
                value={fornecedorId}
                onChange={(e) => setFornecedorId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="">Sem fornecedor / Devolução interna</option>
                {fornecedores.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.nome}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label
              htmlFor="edit-mov-obs"
              className="block text-xs font-medium text-slate-600 mb-1"
            >
              Observação / NF / OS
            </label>
            <input
              id="edit-mov-obs"
              type="text"
              value={obs}
              onChange={(e) => setObs(e.target.value)}
              placeholder="Nota fiscal, ordem de serviço ou motivo..."
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div className="pt-4 border-t border-slate-200 flex justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg"
            >
              Salvar alterações
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
