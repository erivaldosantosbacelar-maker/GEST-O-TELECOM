import {
  ArrowDownLeft,
  ArrowUpRight,
  CheckCircle2,
  FileText,
  Plus,
  ScanLine,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import type {
  CartItem,
  Colaborador,
  Fornecedor,
  MaterialReportGroup,
  Movimentacao,
  Produto,
  ScanMatch,
  TipoMovimentacao,
  WarehouseDB,
} from '../types/warehouse';
import {
  buildColaboradorLoadBreakdown,
  classifyMaterialReportGroup,
  formatQuantity,
  fromDateTimeLocalInput,
  getProdutoCA,
  getProdutoValidadeCA,
  normalizeText,
  SESMET_MOTIVOS_FOR001,
  toDateTimeLocalInput,
} from '../utils/warehouseLogic';
import { ScannerModal } from './ScannerModal';

interface MovimentacaoModalProps {
  db: WarehouseDB;
  produtos: Produto[];
  colaboradores: Colaborador[];
  fornecedores: Fornecedor[];
  initialColaboradorId?: string;
  initialProdutoId?: string;
  initialTipo?: TipoMovimentacao;
  onSubmit: (
    payload: {
      tipo: TipoMovimentacao;
      colaboradorId: string;
      fornecedorId: string;
      obs: string;
      motivo?: string;
      items: CartItem[];
      timestamp?: string;
    },
    generatePdf: boolean
  ) => Movimentacao[] | null;
  onExportCategoryPDF: (
    group: MaterialReportGroup,
    colaboradorId: string,
    movimentacaoIds?: string[]
  ) => void;
  onExportComprovantePDF: (movs: Movimentacao[], colaboradorId: string) => void;
  onNotify: (text: string, type?: 'success' | 'error' | 'info') => void;
  onClose: () => void;
}

export function MovimentacaoModal({
  db,
  produtos,
  colaboradores,
  fornecedores,
  initialColaboradorId = '',
  initialProdutoId = '',
  initialTipo = 'Saída',
  onSubmit,
  onExportCategoryPDF,
  onExportComprovantePDF,
  onNotify,
  onClose,
}: MovimentacaoModalProps) {
  const [tipo, setTipo] = useState<TipoMovimentacao>(initialTipo);
  const [dataLocal, setDataLocal] = useState(() => toDateTimeLocalInput());
  const [colaboradorId, setColaboradorId] = useState(initialColaboradorId);
  const [fornecedorId, setFornecedorId] = useState('');
  const [obs, setObs] = useState('');
  const [motivo, setMotivo] = useState(() =>
    initialTipo === 'Entrada' ? 'DEVOLUÇÃO' : 'ENTREGA'
  );

  const [colabSearch, setColabSearch] = useState('');
  const [fornSearch, setFornSearch] = useState('');
  const [prodSearch, setProdSearch] = useState('');

  const [selectedProdId, setSelectedProdId] = useState(initialProdutoId);
  const [qtyInput, setQtyInput] = useState('1');
  const [cart, setCart] = useState<CartItem[]>([]);
  const [pdfRequested, setPdfRequested] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [launchedMovs, setLaunchedMovs] = useState<Movimentacao[] | null>(null);
  const [reportScope, setReportScope] = useState<'launch' | 'full'>('launch');

  useEffect(() => {
    if (scannerOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, scannerOpen]);

  const activeColabs = useMemo(
    () => colaboradores.filter((c) => c.status === 'Ativo'),
    [colaboradores]
  );

  const filteredColabs = useMemo(() => {
    const q = normalizeText(colabSearch);
    if (!q) return activeColabs;
    return activeColabs.filter(
      (c) =>
        normalizeText(c.nome).includes(q) ||
        normalizeText(c.matricula).includes(q) ||
        normalizeText(c.setor).includes(q)
    );
  }, [activeColabs, colabSearch]);

  const filteredForns = useMemo(() => {
    const q = normalizeText(fornSearch);
    if (!q) return fornecedores;
    return fornecedores.filter(
      (f) => normalizeText(f.nome).includes(q) || normalizeText(f.cnpj).includes(q)
    );
  }, [fornecedores, fornSearch]);

  const filteredProds = useMemo(() => {
    const q = normalizeText(prodSearch);
    if (!q) return produtos;
    return produtos.filter(
      (p) =>
        normalizeText(p.nome).includes(q) ||
        normalizeText(p.sku).includes(q) ||
        normalizeText(p.codigoBarras ?? '').includes(q) ||
        normalizeText(p.categoria).includes(q)
    );
  }, [produtos, prodSearch]);

  const prodMap = useMemo(() => new Map(produtos.map((p) => [p.id, p])), [produtos]);

  const addProductToCart = (prodId: string, qtd: number) => {
    const prod = prodMap.get(prodId);
    if (!prod) return;
    const existing = cart.find((i) => i.produtoId === prodId);
    const totalQtd = (existing ? existing.quantidade : 0) + qtd;

    if (tipo === 'Saída' && totalQtd > Number(prod.estoque)) {
      onNotify(
        `Saldo insuficiente para "${prod.nome}". Disponível: ${formatQuantity(prod.estoque)} ${prod.unidade}.`,
        'error'
      );
      return;
    }

    setCart((prev) => {
      if (existing) {
        return prev.map((item) =>
          item.produtoId === prodId
            ? { ...item, quantidade: Math.round(totalQtd * 1000) / 1000 }
            : item
        );
      }
      const prodGroup = classifyMaterialReportGroup(prod);
      const isCaGroup = prodGroup === 'epi' || prodGroup === 'epc';
      return [
        ...prev,
        {
          produtoId: prodId,
          quantidade: qtd,
          categoria: prod.categoria,
          ca: isCaGroup ? getProdutoCA(prod) : '',
          validadeCa: isCaGroup ? getProdutoValidadeCA(prod) : '',
        },
      ];
    });
  };

  const handleUpdateCartItem = (
    produtoId: string,
    patch: Partial<Pick<CartItem, 'ca' | 'validadeCa' | 'categoria'>>
  ) => {
    const prod = prodMap.get(produtoId);
    setCart((prev) =>
      prev.map((item) => {
        if (item.produtoId !== produtoId) return item;
        const nextCat = patch.categoria ?? item.categoria ?? prod?.categoria ?? '';
        const nextGrp = prod
          ? classifyMaterialReportGroup({ ...prod, categoria: nextCat })
          : null;
        const nextIsCa = nextGrp === 'epi' || nextGrp === 'epc';
        if (patch.categoria !== undefined && !nextIsCa) {
          return { ...item, ...patch, ca: '', validadeCa: '' };
        }
        if (patch.categoria !== undefined && nextIsCa && prod) {
          return {
            ...item,
            ...patch,
            ca: item.ca || getProdutoCA(prod),
            validadeCa: item.validadeCa || getProdutoValidadeCA(prod),
          };
        }
        return { ...item, ...patch };
      })
    );
  };

  const handleAddItem = () => {
    if (!selectedProdId) {
      onNotify('Selecione um material primeiro.', 'error');
      return;
    }
    const qtd = Number(qtyInput);
    if (!Number.isFinite(qtd) || qtd <= 0) {
      onNotify('Informe uma quantidade maior que zero.', 'error');
      return;
    }
    addProductToCart(selectedProdId, qtd);
    setSelectedProdId('');
    setProdSearch('');
    setQtyInput('1');
  };

  const handleScanPick = (raw: string, match: ScanMatch) => {
    if (match.kind === 'produto') {
      const qtd = Math.max(0.01, Number(qtyInput) || 1);
      addProductToCart(match.item.id, qtd);
      onNotify(`Adicionado via leitura: ${match.item.nome} (+${formatQuantity(qtd)})`, 'info');
    } else if (match.kind === 'colaborador') {
      if (match.item.status === 'Inativo') {
        onNotify(`Colaborador "${match.item.nome}" está inativo.`, 'error');
        return;
      }
      setColaboradorId(match.item.id);
      onNotify(`Colaborador selecionado: ${match.item.nome}`, 'info');
    } else if (match.kind === 'fornecedor' && tipo === 'Entrada') {
      setFornecedorId(match.item.id);
      onNotify(`Fornecedor selecionado: ${match.item.nome}`, 'info');
    } else {
      onNotify(`Código "${raw}" não encontrado no cadastro.`, 'error');
    }
  };

  const handleRemoveItem = (produtoId: string) => {
    setCart((prev) => prev.filter((item) => item.produtoId !== produtoId));
  };

  const cartCategorySummary = useMemo(() => {
    const counts = { epi: 0, epc: 0, ferramental: 0, outros: 0 };
    for (const item of cart) {
      const prod = prodMap.get(item.produtoId);
      if (!prod) continue;
      const grp = classifyMaterialReportGroup({
        ...prod,
        categoria: item.categoria ?? prod.categoria,
      });
      if (grp === 'epi') counts.epi++;
      else if (grp === 'epc') counts.epc++;
      else if (grp === 'ferramental') counts.ferramental++;
      else counts.outros++;
    }
    return counts;
  }, [cart, prodMap]);

  const launchedColab = useMemo(
    () => colaboradores.find((c) => c.id === colaboradorId) ?? null,
    [colaboradores, colaboradorId]
  );

  const launchBreakdown = useMemo(() => {
    if (!launchedMovs || !colaboradorId) return null;
    return buildColaboradorLoadBreakdown(db, colaboradorId, {
      movimentacaoIds: launchedMovs.map((m) => m.id),
    });
  }, [db, colaboradorId, launchedMovs]);

  const fullColabBreakdown = useMemo(() => {
    if (!launchedMovs || !colaboradorId) return null;
    return buildColaboradorLoadBreakdown(db, colaboradorId);
  }, [db, colaboradorId, launchedMovs]);

  const fullColabSaidaMovs = useMemo(() => {
    if (!launchedMovs || !colaboradorId) return [];
    return db.movimentacoes.filter(
      (m) => m.colaboradorId === colaboradorId && m.tipo === 'Saída'
    );
  }, [db.movimentacoes, colaboradorId, launchedMovs]);

  const handleFormSubmit = (e: FormEvent) => {
    e.preventDefault();

    let itemsToSave = [...cart];
    if (itemsToSave.length === 0 && selectedProdId) {
      const qtd = Number(qtyInput);
      if (Number.isFinite(qtd) && qtd > 0) {
        itemsToSave = [{ produtoId: selectedProdId, quantidade: qtd }];
      }
    }

    const created = onSubmit(
      {
        tipo,
        colaboradorId,
        fornecedorId: tipo === 'Entrada' ? fornecedorId : '',
        obs,
        motivo,
        items: itemsToSave,
        timestamp: fromDateTimeLocalInput(dataLocal),
      },
      pdfRequested
    );

    if (created && created.length > 0) {
      if (tipo === 'Saída') {
        setLaunchedMovs(created);
        setReportScope('launch');
        setCart([]);
        setSelectedProdId('');
        setProdSearch('');
      } else {
        onClose();
      }
    }
  };

  const handleResetForNewLaunch = () => {
    setLaunchedMovs(null);
    setCart([]);
    setObs('');
    setMotivo(tipo === 'Entrada' ? 'DEVOLUÇÃO' : 'ENTREGA');
    setSelectedProdId('');
    setProdSearch('');
    setDataLocal(toDateTimeLocalInput());
  };

  return (
    <>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="mov-modal-title"
        className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4"
        onClick={onClose}
      >
        <div
          className="bg-white rounded-xl border border-slate-200 shadow-2xl w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-3 bg-slate-50">
            <div>
              <h3
                id="mov-modal-title"
                className="font-display font-semibold text-base text-slate-900"
              >
                {launchedMovs ? 'Relatórios da carga do colaborador' : 'Lançar materiais por colaborador'}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {launchedMovs
                  ? 'Gere os relatórios PDF por categoria após o lançamento na carga do colaborador'
                  : 'Adicione itens manualmente ou escaneie QR Code / código de barras'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              {!launchedMovs && (
                <button
                  type="button"
                  onClick={() => setScannerOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg whitespace-nowrap"
                >
                  <ScanLine className="w-3.5 h-3.5 text-blue-600" />
                  Escanear
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                aria-label="Fechar janela de lançamento"
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {launchedMovs && launchBreakdown && fullColabBreakdown ? (
            (() => {
              const activeBreakdown =
                reportScope === 'launch' ? launchBreakdown : fullColabBreakdown;
              const movScopeIds =
                reportScope === 'launch' ? launchedMovs.map((m) => m.id) : undefined;
              const comprovanteList =
                reportScope === 'launch' ? launchedMovs : fullColabSaidaMovs;

              return (
                <div className="p-6 space-y-5 overflow-y-auto">
                  <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 flex items-start gap-3">
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-emerald-950">
                        Lançamento confirmado na carga de{' '}
                        {launchedColab
                          ? `${launchedColab.nome} (Mat. ${launchedColab.matricula})`
                          : 'Colaborador'}
                      </p>
                      <p className="text-xs text-emerald-800 mt-0.5">
                        {launchedMovs.length}{' '}
                        {launchedMovs.length === 1 ? 'material lançado' : 'materiais lançados'} — selecione o escopo e gere os relatórios PDF separados por categoria abaixo.
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <span className="text-xs font-semibold text-slate-700">
                      Itens considerados nos relatórios:
                    </span>
                    <div className="inline-flex rounded-lg bg-slate-100 p-1">
                      <button
                        type="button"
                        onClick={() => setReportScope('launch')}
                        className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                          reportScope === 'launch'
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Deste lançamento ({launchBreakdown.totalRegistros})
                      </button>
                      <button
                        type="button"
                        onClick={() => setReportScope('full')}
                        className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                          reportScope === 'full'
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Carga completa do colaborador ({fullColabBreakdown.totalRegistros})
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <button
                      type="button"
                      disabled={activeBreakdown.epi.length === 0}
                      onClick={() =>
                        onExportCategoryPDF('epi', colaboradorId, movScopeIds)
                      }
                      className="p-4 rounded-xl border border-rose-200 bg-rose-50/60 hover:bg-rose-100/70 disabled:opacity-45 disabled:hover:bg-rose-50/60 text-left transition-colors"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-rose-900">
                          <FileText className="w-4 h-4 text-rose-600" />
                          Relatório PDF EPI
                        </span>
                        <span className="text-xs font-mono font-semibold text-rose-700">
                          {activeBreakdown.epi.length} {activeBreakdown.epi.length === 1 ? 'item' : 'itens'}
                        </span>
                      </div>
                      <p className="text-xs text-rose-800/80 mt-1">
                        Com número do CA, Validade do CA e assinatura do colaborador.
                      </p>
                    </button>

                    <button
                      type="button"
                      disabled={activeBreakdown.epc.length === 0}
                      onClick={() =>
                        onExportCategoryPDF('epc', colaboradorId, movScopeIds)
                      }
                      className="p-4 rounded-xl border border-rose-200 bg-rose-50/60 hover:bg-rose-100/70 disabled:opacity-45 disabled:hover:bg-rose-50/60 text-left transition-colors"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-rose-900">
                          <FileText className="w-4 h-4 text-rose-600" />
                          Relatório PDF EPC
                        </span>
                        <span className="text-xs font-mono font-semibold text-rose-700">
                          {activeBreakdown.epc.length} {activeBreakdown.epc.length === 1 ? 'item' : 'itens'}
                        </span>
                      </div>
                      <p className="text-xs text-rose-800/80 mt-1">
                        Proteção coletiva com CA, Validade do CA e assinatura.
                      </p>
                    </button>

                    <button
                      type="button"
                      disabled={activeBreakdown.ferramental.length === 0}
                      onClick={() =>
                        onExportCategoryPDF('ferramental', colaboradorId, movScopeIds)
                      }
                      className="p-4 rounded-xl border border-blue-200 bg-blue-50/60 hover:bg-blue-100/70 disabled:opacity-45 disabled:hover:bg-blue-50/60 text-left transition-colors"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-blue-950">
                          <FileText className="w-4 h-4 text-blue-600" />
                          Relatório PDF Ferramental
                        </span>
                        <span className="text-xs font-mono font-semibold text-blue-700">
                          {activeBreakdown.ferramental.length} {activeBreakdown.ferramental.length === 1 ? 'item' : 'itens'}
                        </span>
                      </div>
                      <p className="text-xs text-blue-900/75 mt-1">
                        Ferramentas e equipamentos com patrimônio, lote e assinatura.
                      </p>
                    </button>

                    <button
                      type="button"
                      disabled={comprovanteList.length === 0}
                      onClick={() => onExportComprovantePDF(comprovanteList, colaboradorId)}
                      className="p-4 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 disabled:opacity-45 text-left transition-colors"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                          <FileText className="w-4 h-4 text-slate-700" />
                          Comprovante por Categoria (PDF)
                        </span>
                        <span className="text-xs font-mono font-semibold text-slate-600">
                          {comprovanteList.length} {comprovanteList.length === 1 ? 'mov.' : 'movs.'}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 mt-1">
                        {activeBreakdown.epi.length > 0 || activeBreakdown.epc.length > 0
                          ? 'PDF por categoria: EPI e EPC com CA e Validade do CA; Ferramental e demais materiais sem CA.'
                          : 'Comprovante PDF de ferramental e materiais com assinatura do colaborador (sem CA).'}
                      </p>
                    </button>
                  </div>

                  <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={handleResetForNewLaunch}
                      className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg"
                    >
                      Novo lançamento
                    </button>
                    <button
                      type="button"
                      onClick={onClose}
                      className="px-5 py-2 text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg"
                    >
                      Concluir e fechar
                    </button>
                  </div>
                </div>
              );
            })()
          ) : produtos.length === 0 ? (
            <div className="p-8 text-center">
              <p className="text-sm text-slate-600">
                Cadastre pelo menos um material antes de registrar movimentações.
              </p>
              <button
                type="button"
                onClick={onClose}
                className="mt-4 px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg"
              >
                Entendi
              </button>
            </div>
          ) : (
            <form onSubmit={handleFormSubmit} className="p-6 space-y-5 overflow-y-auto">
              {/* Segmented Type Selector */}
              <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => setTipo('Saída')}
                  aria-pressed={tipo === 'Saída'}
                  className={`py-2 px-3 rounded-md text-sm font-medium flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                    tipo === 'Saída'
                      ? 'bg-white text-amber-800 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <ArrowUpRight className="w-4 h-4" />
                  Saída (Retirada)
                </button>
                <button
                  type="button"
                  onClick={() => setTipo('Entrada')}
                  aria-pressed={tipo === 'Entrada'}
                  className={`py-2 px-3 rounded-md text-sm font-medium flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                    tipo === 'Entrada'
                      ? 'bg-white text-emerald-800 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <ArrowDownLeft className="w-4 h-4" />
                  Entrada (Compra / Devolução)
                </button>
              </div>

              {/* Responsible, Date & Notes */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label
                    htmlFor="mov-colab-select"
                    className="block text-xs font-medium text-slate-600"
                  >
                    Colaborador responsável *
                  </label>
                  <input
                    type="text"
                    aria-label="Filtrar lista de colaboradores"
                    value={colabSearch}
                    onChange={(e) => setColabSearch(e.target.value)}
                    placeholder="Filtrar nome ou matrícula..."
                    className="w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                  <select
                    id="mov-colab-select"
                    required
                    value={colaboradorId}
                    onChange={(e) => setColaboradorId(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="">Selecione o colaborador...</option>
                    {filteredColabs.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nome} ({c.setor})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-2.5">
                  <div>
                    <label
                      htmlFor="mov-data"
                      className="block text-xs font-medium text-slate-600 mb-1"
                    >
                      Data e hora da movimentação *
                    </label>
                    <input
                      id="mov-data"
                      type="datetime-local"
                      required
                      value={dataLocal}
                      onChange={(e) => setDataLocal(e.target.value)}
                      className="w-full px-3 py-1.5 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label
                        htmlFor="mov-motivo"
                        className="block text-xs font-medium text-slate-600 mb-1"
                      >
                        Motivo (FOR_001)
                      </label>
                      <select
                        id="mov-motivo"
                        value={motivo}
                        onChange={(e) => setMotivo(e.target.value)}
                        className="w-full px-2.5 py-2 text-xs font-medium border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                      >
                        {SESMET_MOTIVOS_FOR001.map((m) => (
                          <option key={m.code} value={m.shortLabel}>
                            {m.label}
                          </option>
                        ))}
                        <option value="DEVOLUÇÃO">Devolução / Estorno</option>
                      </select>
                    </div>
                    <div>
                      <label
                        htmlFor="mov-obs"
                        className="block text-xs font-medium text-slate-600 mb-1"
                      >
                        Observação / OS / NF
                      </label>
                      <input
                        id="mov-obs"
                        type="text"
                        value={obs}
                        onChange={(e) => setObs(e.target.value)}
                        placeholder="Ex: OS #402, Kit EPI..."
                        className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {tipo === 'Entrada' && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-slate-100">
                  <div>
                    <label
                      htmlFor="mov-forn-filter"
                      className="block text-xs font-medium text-slate-600 mb-1"
                    >
                      Buscar fornecedor
                    </label>
                    <input
                      id="mov-forn-filter"
                      type="text"
                      value={fornSearch}
                      onChange={(e) => setFornSearch(e.target.value)}
                      placeholder="Filtrar fornecedor ou CNPJ..."
                      className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="mov-forn-select"
                      className="block text-xs font-medium text-slate-600 mb-1"
                    >
                      Fornecedor (opcional)
                    </label>
                    <select
                      id="mov-forn-select"
                      value={fornecedorId}
                      onChange={(e) => setFornecedorId(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                    >
                      <option value="">Sem fornecedor / Devolução interna</option>
                      {filteredForns.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.nome}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}

              {/* Multi-item picker */}
              <div className="pt-4 border-t border-slate-200 space-y-3">
                <p className="text-xs font-semibold text-slate-700">
                  Materiais do lançamento
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                  <div className="sm:col-span-7 space-y-1.5">
                    <input
                      type="text"
                      aria-label="Filtrar material por nome, SKU ou código de barras"
                      value={prodSearch}
                      onChange={(e) => {
                        const val = e.target.value;
                        setProdSearch(val);
                        if (val.trim()) {
                          const q = normalizeText(val);
                          const first = produtos.find(
                            (p) =>
                              normalizeText(p.nome).includes(q) ||
                              normalizeText(p.sku).includes(q) ||
                              normalizeText(p.codigoBarras ?? '').includes(q)
                          );
                          if (first) setSelectedProdId(first.id);
                        }
                      }}
                      placeholder="Filtrar por nome, SKU ou código de barras..."
                      className="w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                    <select
                      aria-label="Selecionar material"
                      value={selectedProdId}
                      onChange={(e) => setSelectedProdId(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                    >
                      <option value="">Selecione um material...</option>
                      {filteredProds.map((p) => (
                        <option key={p.id} value={p.id}>
                          [{p.sku}] {p.nome} (Saldo: {formatQuantity(p.estoque)} {p.unidade})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="sm:col-span-2">
                    <label
                      htmlFor="mov-qtd"
                      className="block text-xs font-medium text-slate-600 mb-1"
                    >
                      Qtd
                    </label>
                    <input
                      id="mov-qtd"
                      type="number"
                      min="0.01"
                      step="any"
                      value={qtyInput}
                      onChange={(e) => setQtyInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddItem();
                        }
                      }}
                      className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>

                  <div className="sm:col-span-3">
                    <button
                      type="button"
                      onClick={handleAddItem}
                      className="w-full px-3 py-2 bg-slate-900 hover:bg-slate-800 text-white text-sm font-medium rounded-lg inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                    >
                      <Plus className="w-4 h-4" />
                      Adicionar
                    </button>
                  </div>
                </div>

                {/* Cart list */}
                <div className="border border-slate-200 rounded-lg overflow-x-auto max-h-60 overflow-y-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-medium">
                      <tr>
                        <th className="px-3.5 py-2.5">
                          {cartCategorySummary.epi > 0 || cartCategorySummary.epc > 0
                            ? 'Material / CA (EPI e EPC)'
                            : 'Material'}
                        </th>
                        <th className="px-3 py-2.5">Categoria</th>
                        <th className="px-3 py-2.5 text-right">Qtd</th>
                        <th className="px-3 py-2.5 text-right">Saldo após</th>
                        <th className="px-3.5 py-2.5 text-right">Remover</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 bg-white">
                      {cart.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="px-4 py-6 text-center text-slate-400">
                            Nenhum material adicionado ainda. Selecione acima, escaneie um código ou clique em{' '}
                            <span className="font-semibold text-slate-600">Adicionar</span>.
                          </td>
                        </tr>
                      ) : (
                        cart.map((item) => {
                          const prod = prodMap.get(item.produtoId);
                          if (!prod) return null;
                          const effectiveCat = item.categoria ?? prod.categoria;
                          const grp = classifyMaterialReportGroup({
                            ...prod,
                            categoria: effectiveCat,
                          });
                          const categoryOptions = db.categorias.includes(effectiveCat)
                            ? db.categorias
                            : [...db.categorias, effectiveCat];
                          const saldoPos =
                            tipo === 'Entrada'
                              ? Number(prod.estoque) + item.quantidade
                              : Number(prod.estoque) - item.quantidade;
                          return (
                            <tr key={item.produtoId} className="hover:bg-slate-50/70 align-top">
                              <td className="px-3.5 py-2.5 font-medium text-slate-800">
                                <div>
                                  <span className="font-mono text-slate-400 mr-1.5">
                                    {prod.sku}
                                  </span>
                                  {prod.nome}
                                </div>
                                {(grp === 'epi' || grp === 'epc') && (
                                  <div className="mt-1.5 flex flex-wrap items-center gap-2">
                                    <label className="inline-flex items-center gap-1 text-[11px] font-normal text-slate-500">
                                      <span className="font-semibold text-slate-600">CA:</span>
                                      <input
                                        type="text"
                                        aria-label={`CA de ${prod.nome}`}
                                        value={item.ca ?? ''}
                                        onChange={(e) =>
                                          handleUpdateCartItem(item.produtoId, {
                                            ca: e.target.value,
                                          })
                                        }
                                        placeholder="Nº CA"
                                        className="w-24 px-2 py-1 text-[11px] font-mono text-slate-800 bg-slate-50 border border-slate-200 rounded focus:outline-none focus:ring-1 focus:ring-blue-500"
                                      />
                                    </label>
                                    <label className="inline-flex items-center gap-1 text-[11px] font-normal text-slate-500">
                                      <span className="font-semibold text-slate-600">Val. CA:</span>
                                      <input
                                        type="date"
                                        aria-label={`Validade do CA de ${prod.nome}`}
                                        value={item.validadeCa ?? ''}
                                        onChange={(e) =>
                                          handleUpdateCartItem(item.produtoId, {
                                            validadeCa: e.target.value,
                                          })
                                        }
                                        className="px-2 py-1 text-[11px] font-mono text-slate-800 bg-slate-50 border border-slate-200 rounded focus:outline-none focus:ring-1 focus:ring-blue-500"
                                      />
                                    </label>
                                  </div>
                                )}
                              </td>
                              <td className="px-3 py-2.5 whitespace-nowrap">
                                <select
                                  aria-label={`Categoria de ${prod.nome}`}
                                  value={effectiveCat}
                                  onChange={(e) =>
                                    handleUpdateCartItem(item.produtoId, {
                                      categoria: e.target.value,
                                    })
                                  }
                                  className={`max-w-[140px] px-2 py-1 text-xs font-semibold border border-slate-200 rounded bg-white focus:outline-none focus:ring-1 focus:ring-blue-500 ${
                                    grp === 'epi' || grp === 'epc'
                                      ? 'text-rose-700'
                                      : grp === 'ferramental'
                                        ? 'text-blue-700'
                                        : 'text-slate-700'
                                  }`}
                                >
                                  {categoryOptions.map((catOpt) => (
                                    <option key={catOpt} value={catOpt}>
                                      {catOpt}
                                    </option>
                                  ))}
                                </select>
                              </td>
                              <td
                                className={`px-3.5 py-2.5 text-right font-mono font-semibold tabular-nums whitespace-nowrap ${
                                  tipo === 'Entrada' ? 'text-emerald-700' : 'text-amber-700'
                                }`}
                              >
                                {tipo === 'Entrada' ? '+' : '-'}
                                {formatQuantity(item.quantidade)} {prod.unidade}
                              </td>
                              <td
                                className={`px-3.5 py-2.5 text-right font-mono tabular-nums whitespace-nowrap ${
                                  saldoPos < 0
                                    ? 'text-rose-600 font-semibold'
                                    : 'text-slate-500'
                                }`}
                              >
                                {formatQuantity(saldoPos)} {prod.unidade}
                              </td>
                              <td className="px-3.5 py-2.5 text-right">
                                <button
                                  type="button"
                                  onClick={() => handleRemoveItem(item.produtoId)}
                                  aria-label={`Remover ${prod.nome} da lista`}
                                  className="p-1 text-slate-400 hover:text-rose-600 rounded"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Footer Actions */}
              <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs font-mono text-slate-500 tabular-nums">
                  {cart.length > 0 ? (
                    <span>
                      {cart.length} {cart.length === 1 ? 'material' : 'materiais'}
                      {(cartCategorySummary.epi > 0 ||
                        cartCategorySummary.epc > 0 ||
                        cartCategorySummary.ferramental > 0 ||
                        cartCategorySummary.outros > 0) && (
                        <>
                          {' · '}
                          {[
                            cartCategorySummary.epi ? `EPI: ${cartCategorySummary.epi}` : '',
                            cartCategorySummary.epc ? `EPC: ${cartCategorySummary.epc}` : '',
                            cartCategorySummary.ferramental
                              ? `Ferram.: ${cartCategorySummary.ferramental}`
                              : '',
                            cartCategorySummary.outros
                              ? `Outros: ${cartCategorySummary.outros}`
                              : '',
                          ]
                            .filter(Boolean)
                            .join(' | ')}
                        </>
                      )}
                    </span>
                  ) : (
                    'Você pode adicionar múltiplos itens'
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg whitespace-nowrap"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    onClick={() => setPdfRequested(false)}
                    className="px-4 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg whitespace-nowrap"
                  >
                    Confirmar lançamento
                  </button>
                  <button
                    type="submit"
                    onClick={() => setPdfRequested(true)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg whitespace-nowrap"
                  >
                    <FileText className="w-4 h-4" />
                    Confirmar e gerar PDF
                  </button>
                </div>
              </div>
            </form>
          )}
        </div>
      </div>

      {scannerOpen && (
        <ScannerModal
          db={db}
          title="Escanear para o lançamento"
          subtitle="Leia um material para adicionar à lista ou um crachá para selecionar o colaborador"
          onPickCode={handleScanPick}
          onClose={() => setScannerOpen(false)}
        />
      )}
    </>
  );
}
