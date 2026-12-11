import { RefreshCw, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import type {
  Colaborador,
  ColaboradorStatus,
  Fornecedor,
  Produto,
} from '../types/warehouse';
import { UNIDADES_MEDIDA } from '../utils/seed';
import {
  classifyMaterialReportGroup,
  generateEAN13,
  generateNextMatricula,
  generateNextSKU,
  getProdutoCA,
  todayISODate,
} from '../utils/warehouseLogic';

interface ProdutoModalProps {
  initial?: Produto | null;
  presetCode?: string;
  presetName?: string;
  presetLookupSource?: string;
  presetCategoria?: string;
  existingProdutos: Produto[];
  categorias: string[];
  onSave: (data: Omit<Produto, 'id'>, existingId?: string) => void;
  onClose: () => void;
}

export function ProdutoModal({
  initial,
  presetCode,
  presetName,
  presetLookupSource,
  presetCategoria,
  existingProdutos,
  categorias,
  onSave,
  onClose,
}: ProdutoModalProps) {
  const trimmedPreset = (presetCode ?? '').trim();
  const isPresetBarcode = Boolean(trimmedPreset && /^\d{8,14}$/.test(trimmedPreset));
  const isPresetUrl = Boolean(trimmedPreset && /^https?:\/\//i.test(trimmedPreset));
  const initialCategoria =
    initial?.categoria ??
    (presetCategoria && categorias.includes(presetCategoria)
      ? presetCategoria
      : categorias[0] ?? 'Geral');

  const [sku, setSku] = useState(
    initial?.sku ??
      (isPresetBarcode || isPresetUrl
        ? generateNextSKU(initialCategoria, existingProdutos)
        : trimmedPreset)
  );
  const [codigoBarras, setCodigoBarras] = useState(
    initial?.codigoBarras ?? (isPresetBarcode ? trimmedPreset : '')
  );
  const [nome, setNome] = useState(initial?.nome ?? presetName ?? '');
  const [categoria, setCategoria] = useState(initialCategoria);
  const [unidade, setUnidade] = useState(initial?.unidade ?? 'UN');
  const [estoque, setEstoque] = useState(String(initial?.estoque ?? 0));
  const [minimo, setMinimo] = useState(String(initial?.minimo ?? 5));
  const [preco, setPreco] = useState(String(initial?.preco ?? 0));
  const [local, setLocal] = useState(initial?.local ?? '');
  const [lote, setLote] = useState(initial?.lote ?? '');
  const [validade, setValidade] = useState(initial?.validade ?? '');
  const [ca, setCa] = useState(initial ? initial.ca || getProdutoCA(initial) : '');
  const [validadeCa, setValidadeCa] = useState(initial?.validadeCa ?? '');
  const [dataCadastro, setDataCadastro] = useState(initial?.dataCadastro || todayISODate());

  const modalGroup = classifyMaterialReportGroup({ categoria, sku, nome });
  const isEpiOrEpc = modalGroup === 'epi' || modalGroup === 'epc';

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!sku.trim() || !nome.trim()) return;
    onSave(
      {
        sku: sku.trim(),
        codigoBarras: codigoBarras.trim(),
        nome: nome.trim(),
        categoria,
        unidade,
        estoque: Math.max(0, Number(estoque) || 0),
        minimo: Math.max(0, Number(minimo) || 0),
        preco: Math.max(0, Number(preco) || 0),
        local: local.trim(),
        lote: lote.trim(),
        validade: validade.trim(),
        ca: isEpiOrEpc ? ca.trim() : '',
        validadeCa: isEpiOrEpc ? validadeCa.trim() : '',
        dataCadastro: dataCadastro || todayISODate(),
      },
      initial?.id
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="produto-modal-title"
      className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-xl border border-slate-200 shadow-2xl w-full max-w-xl max-h-[92vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
          <h3 id="produto-modal-title" className="font-display font-semibold text-base text-slate-900">
            {initial ? 'Editar material' : 'Novo material'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela"
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto">
          {!initial && (presetName || presetCode) && (
            <div className="px-3.5 py-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">
              {presetName ? (
                <span>
                  Nome preenchido via{' '}
                  <strong>{presetLookupSource || 'site do fornecedor'}</strong>. Confira e preencha
                  os demais dados abaixo.
                </span>
              ) : (
                <span>
                  Código <strong className="font-mono">{presetCode}</strong> inserido. Preencha o
                  nome e as demais informações do material.
                </span>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label htmlFor="prod-sku" className="text-xs font-medium text-slate-600">
                  Código / SKU *
                </label>
                <button
                  type="button"
                  onClick={() => setSku(generateNextSKU(categoria, existingProdutos))}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-600 hover:text-blue-700"
                >
                  <RefreshCw className="w-3 h-3" />
                  Gerar SKU
                </button>
              </div>
              <input
                id="prod-sku"
                type="text"
                required
                value={sku}
                onChange={(e) => setSku(e.target.value)}
                placeholder="Ex: EPI-005"
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label htmlFor="prod-ean" className="text-xs font-medium text-slate-600">
                  Código de barras (EAN-13)
                </label>
                <button
                  type="button"
                  onClick={() => setCodigoBarras(generateEAN13(existingProdutos))}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-600 hover:text-blue-700"
                >
                  <RefreshCw className="w-3 h-3" />
                  Gerar EAN-13
                </button>
              </div>
              <input
                id="prod-ean"
                type="text"
                value={codigoBarras}
                onChange={(e) => setCodigoBarras(e.target.value)}
                placeholder="Ex: 7891000001076"
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label htmlFor="prod-nome" className="block text-xs font-medium text-slate-600 mb-1">
                Nome / Descrição do material *
              </label>
              <input
                id="prod-nome"
                type="text"
                required
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                placeholder="Ex: Óculos de Proteção Incolor"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div>
              <label htmlFor="prod-cat" className="block text-xs font-medium text-slate-600 mb-1">
                Categoria *
              </label>
              <select
                id="prod-cat"
                value={categoria}
                onChange={(e) => setCategoria(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                {categorias.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label htmlFor="prod-un" className="block text-xs font-medium text-slate-600 mb-1">
                Unidade
              </label>
              <select
                id="prod-un"
                value={unidade}
                onChange={(e) => setUnidade(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                {UNIDADES_MEDIDA.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="prod-est" className="block text-xs font-medium text-slate-600 mb-1">
                {initial ? 'Saldo atual *' : 'Qtd inicial *'}
              </label>
              <input
                id="prod-est"
                type="number"
                min="0"
                step="any"
                required
                value={estoque}
                onChange={(e) => setEstoque(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div>
              <label htmlFor="prod-min" className="block text-xs font-medium text-slate-600 mb-1">
                Estoque mín. *
              </label>
              <input
                id="prod-min"
                type="number"
                min="0"
                step="any"
                required
                value={minimo}
                onChange={(e) => setMinimo(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="prod-preco" className="block text-xs font-medium text-slate-600 mb-1">
                Preço unitário (R$)
              </label>
              <input
                id="prod-preco"
                type="number"
                min="0"
                step="0.01"
                value={preco}
                onChange={(e) => setPreco(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div>
              <label htmlFor="prod-local" className="block text-xs font-medium text-slate-600 mb-1">
                Localização (prateleira)
              </label>
              <input
                id="prod-local"
                type="text"
                value={local}
                onChange={(e) => setLocal(e.target.value)}
                placeholder="Ex: A1-P03"
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          {isEpiOrEpc && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label htmlFor="prod-ca" className="text-xs font-medium text-slate-600">
                    CA — Certificado de Aprovação *
                  </label>
                  <span className="text-[10px] font-medium text-rose-700">
                    Obrigatório p/ relatório EPI/EPC
                  </span>
                </div>
                <input
                  id="prod-ca"
                  type="text"
                  value={ca}
                  onChange={(e) => setCa(e.target.value)}
                  placeholder="Ex: 35842"
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label htmlFor="prod-validade-ca" className="block text-xs font-medium text-slate-600 mb-1">
                  Validade do CA *
                </label>
                <input
                  id="prod-validade-ca"
                  type="date"
                  value={validadeCa}
                  onChange={(e) => setValidadeCa(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-100">
            <div>
              <label htmlFor="prod-lote" className="block text-xs font-medium text-slate-600 mb-1">
                Lote / Patrimônio
              </label>
              <input
                id="prod-lote"
                type="text"
                value={lote}
                onChange={(e) => setLote(e.target.value)}
                placeholder="Opcional"
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div>
              <label htmlFor="prod-validade" className="block text-xs font-medium text-slate-600 mb-1">
                Validade do material
              </label>
              <input
                id="prod-validade"
                type="date"
                value={validade}
                onChange={(e) => setValidade(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div>
              <label htmlFor="prod-cadastro" className="block text-xs font-medium text-slate-600 mb-1">
                Data de cadastro *
              </label>
              <input
                id="prod-cadastro"
                type="date"
                required
                value={dataCadastro}
                onChange={(e) => setDataCadastro(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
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
              Salvar material
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface ColaboradorModalProps {
  initial?: Colaborador | null;
  existingColaboradores: Colaborador[];
  setores: string[];
  onSave: (data: Omit<Colaborador, 'id'>, existingId?: string) => void;
  onClose: () => void;
}

export function ColaboradorModal({
  initial,
  existingColaboradores,
  setores,
  onSave,
  onClose,
}: ColaboradorModalProps) {
  const [matricula, setMatricula] = useState(initial?.matricula ?? '');
  const [nome, setNome] = useState(initial?.nome ?? '');
  const [setor, setSetor] = useState(initial?.setor ?? setores[0] ?? 'Operacional');
  const [cargo, setCargo] = useState(initial?.cargo ?? '');
  const [contato, setContato] = useState(initial?.contato ?? '');
  const [status, setStatus] = useState<ColaboradorStatus>(initial?.status ?? 'Ativo');
  const [dataCadastro, setDataCadastro] = useState(initial?.dataCadastro || todayISODate());
  const [numBotina, setNumBotina] = useState(initial?.numBotina ?? '');
  const [numCalca, setNumCalca] = useState(initial?.numCalca ?? '');
  const [numCamisa, setNumCamisa] = useState(initial?.numCamisa ?? '');
  const [dataDemissao, setDataDemissao] = useState(initial?.dataDemissao ?? '');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!matricula.trim() || !nome.trim() || !cargo.trim()) return;
    onSave(
      {
        matricula: matricula.trim(),
        nome: nome.trim(),
        setor,
        cargo: cargo.trim(),
        contato: contato.trim(),
        status,
        dataCadastro: dataCadastro || todayISODate(),
        numBotina: numBotina.trim(),
        numCalca: numCalca.trim(),
        numCamisa: numCamisa.trim(),
        dataDemissao: dataDemissao.trim(),
      },
      initial?.id
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="colab-modal-title"
      className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-xl border border-slate-200 shadow-2xl w-full max-w-lg max-h-[92vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
          <h3 id="colab-modal-title" className="font-display font-semibold text-base text-slate-900">
            {initial ? 'Editar colaborador' : 'Novo colaborador'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela"
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label htmlFor="col-mat" className="text-xs font-medium text-slate-600">
                  Matrícula *
                </label>
                <button
                  type="button"
                  onClick={() => setMatricula(generateNextMatricula(existingColaboradores))}
                  className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-blue-600 hover:text-blue-700"
                >
                  <RefreshCw className="w-2.5 h-2.5" />
                  Gerar
                </button>
              </div>
              <input
                id="col-mat"
                type="text"
                required
                value={matricula}
                onChange={(e) => setMatricula(e.target.value)}
                placeholder="1001"
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="col-nome" className="block text-xs font-medium text-slate-600 mb-1">
                Nome completo *
              </label>
              <input
                id="col-nome"
                type="text"
                required
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                placeholder="Nome do colaborador"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="col-setor" className="block text-xs font-medium text-slate-600 mb-1">
                Setor *
              </label>
              <select
                id="col-setor"
                value={setor}
                onChange={(e) => setSetor(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                {setores.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="col-cargo" className="block text-xs font-medium text-slate-600 mb-1">
                Cargo *
              </label>
              <input
                id="col-cargo"
                type="text"
                required
                value={cargo}
                onChange={(e) => setCargo(e.target.value)}
                placeholder="Ex: Técnico Mecânico"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label htmlFor="col-contato" className="block text-xs font-medium text-slate-600 mb-1">
                Telefone / E-mail
              </label>
              <input
                id="col-contato"
                type="text"
                value={contato}
                onChange={(e) => setContato(e.target.value)}
                placeholder="(11) 99999-9999"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div>
              <label htmlFor="col-status" className="block text-xs font-medium text-slate-600 mb-1">
                Status
              </label>
              <select
                id="col-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as ColaboradorStatus)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="Ativo">Ativo</option>
                <option value="Inativo">Inativo</option>
              </select>
            </div>
            <div>
              <label htmlFor="col-cadastro" className="block text-xs font-medium text-slate-600 mb-1">
                Data de cadastro *
              </label>
              <input
                id="col-cadastro"
                type="date"
                required
                value={dataCadastro}
                onChange={(e) => setDataCadastro(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-slate-100">
            <div>
              <label htmlFor="col-botina" className="block text-xs font-medium text-slate-600 mb-1">
                Nº. Botina
              </label>
              <input
                id="col-botina"
                type="text"
                value={numBotina}
                onChange={(e) => setNumBotina(e.target.value)}
                placeholder="Ex: 40"
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div>
              <label htmlFor="col-calca" className="block text-xs font-medium text-slate-600 mb-1">
                Nº. Calça
              </label>
              <input
                id="col-calca"
                type="text"
                value={numCalca}
                onChange={(e) => setNumCalca(e.target.value)}
                placeholder="Ex: 42"
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div>
              <label htmlFor="col-camisa" className="block text-xs font-medium text-slate-600 mb-1">
                Nº. Camisa
              </label>
              <input
                id="col-camisa"
                type="text"
                value={numCamisa}
                onChange={(e) => setNumCamisa(e.target.value)}
                placeholder="Ex: M / G"
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div>
              <label htmlFor="col-demissao" className="block text-xs font-medium text-slate-600 mb-1">
                Data Demissão
              </label>
              <input
                id="col-demissao"
                type="date"
                value={dataDemissao}
                onChange={(e) => setDataDemissao(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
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
              Salvar colaborador
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface FornecedorModalProps {
  initial?: Fornecedor | null;
  categorias: string[];
  onSave: (data: Omit<Fornecedor, 'id'>, existingId?: string) => void;
  onClose: () => void;
}

export function FornecedorModal({
  initial,
  categorias,
  onSave,
  onClose,
}: FornecedorModalProps) {
  const [cnpj, setCnpj] = useState(initial?.cnpj ?? '');
  const [nome, setNome] = useState(initial?.nome ?? '');
  const [categoria, setCategoria] = useState(initial?.categoria ?? categorias[0] ?? 'Geral');
  const [contato, setContato] = useState(initial?.contato ?? '');
  const [telefone, setTelefone] = useState(initial?.telefone ?? '');
  const [email, setEmail] = useState(initial?.email ?? '');
  const [site, setSite] = useState(initial?.site ?? '');
  const [dataCadastro, setDataCadastro] = useState(initial?.dataCadastro || todayISODate());

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!cnpj.trim() || !nome.trim()) return;
    onSave(
      {
        cnpj: cnpj.trim(),
        nome: nome.trim(),
        categoria,
        contato: contato.trim(),
        telefone: telefone.trim(),
        email: email.trim(),
        site: site.trim() || undefined,
        dataCadastro: dataCadastro || todayISODate(),
      },
      initial?.id
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="forn-modal-title"
      className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-xl border border-slate-200 shadow-2xl w-full max-w-lg max-h-[92vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
          <h3 id="forn-modal-title" className="font-display font-semibold text-base text-slate-900">
            {initial ? 'Editar fornecedor' : 'Novo fornecedor'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela"
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="forn-cnpj" className="block text-xs font-medium text-slate-600 mb-1">
                CNPJ / CPF *
              </label>
              <input
                id="forn-cnpj"
                type="text"
                required
                value={cnpj}
                onChange={(e) => setCnpj(e.target.value)}
                placeholder="00.000.000/0001-00"
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div>
              <label htmlFor="forn-cat" className="block text-xs font-medium text-slate-600 mb-1">
                Categoria principal
              </label>
              <select
                id="forn-cat"
                value={categoria}
                onChange={(e) => setCategoria(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                {categorias.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="forn-nome" className="block text-xs font-medium text-slate-600 mb-1">
              Razão social / Nome fantasia *
            </label>
            <input
              id="forn-nome"
              type="text"
              required
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              placeholder="Nome da empresa fornecedora"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="forn-contato" className="block text-xs font-medium text-slate-600 mb-1">
                Pessoa de contato
              </label>
              <input
                id="forn-contato"
                type="text"
                value={contato}
                onChange={(e) => setContato(e.target.value)}
                placeholder="Nome do vendedor"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div>
              <label htmlFor="forn-tel" className="block text-xs font-medium text-slate-600 mb-1">
                Telefone
              </label>
              <input
                id="forn-tel"
                type="text"
                value={telefone}
                onChange={(e) => setTelefone(e.target.value)}
                placeholder="(11) 3333-4444"
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label htmlFor="forn-email" className="block text-xs font-medium text-slate-600 mb-1">
                E-mail
              </label>
              <input
                id="forn-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="vendas@fornecedor.com.br"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div>
              <label htmlFor="forn-cadastro" className="block text-xs font-medium text-slate-600 mb-1">
                Data de cadastro *
              </label>
              <input
                id="forn-cadastro"
                type="date"
                required
                value={dataCadastro}
                onChange={(e) => setDataCadastro(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          <div>
            <label htmlFor="forn-site" className="block text-xs font-medium text-slate-600 mb-1">
              Site / Loja online (opcional — usado na busca de códigos bipados)
            </label>
            <input
              id="forn-site"
              type="text"
              value={site}
              onChange={(e) => setSite(e.target.value)}
              placeholder="Ex: https://www.fornecedor.com.br ou site.com/busca?q={codigo}"
              className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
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
              Salvar fornecedor
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
