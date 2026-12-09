import { Html5Qrcode } from 'html5-qrcode';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Camera,
  Edit2,
  History,
  ImageUp,
  Keyboard,
  PackagePlus,
  Plus,
  QrCode,
  ScanLine,
  Search,
  X,
} from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import type { ChangeEvent, FormEvent } from 'react';
import type {
  Colaborador,
  Fornecedor,
  Produto,
  ScanMatch,
  WarehouseDB,
} from '../types/warehouse';
import {
  formatCurrency,
  formatDateOnly,
  formatQuantity,
  resolveScannedCode,
} from '../utils/warehouseLogic';

type ScanTab = 'manual' | 'camera' | 'image';

interface ScannerModalProps {
  db: WarehouseDB;
  title?: string;
  subtitle?: string;
  /** When provided, immediately delivers the scanned raw code and closes */
  onPickCode?: (rawCode: string, match: ScanMatch) => void;
  /** Global action callbacks when used as main top-bar scanner */
  onQuickMovimentacao?: (preset: {
    produtoId?: string;
    colaboradorId?: string;
    tipo?: 'Entrada' | 'Saída';
  }) => void;
  onEditProduto?: (produto: Produto) => void;
  onEditFornecedor?: (fornecedor: Fornecedor) => void;
  onOpenProdutoLabel?: (produto: Produto) => void;
  onOpenColaboradorLabel?: (colaborador: Colaborador) => void;
  onViewHistory?: (
    field: 'materialNome' | 'colaboradorNome' | 'fornecedorNome',
    value: string
  ) => void;
  onCreateProdutoWithCode?: (code: string) => void;
  onClose: () => void;
}

export function ScannerModal({
  db,
  title = 'Leitor de QR Code e Código de Barras',
  subtitle = 'Use a câmera, leitor USB/Bluetooth, imagem ou digite SKU, EAN-13 ou matrícula',
  onPickCode,
  onQuickMovimentacao,
  onEditProduto,
  onEditFornecedor,
  onOpenProdutoLabel,
  onOpenColaboradorLabel,
  onViewHistory,
  onCreateProdutoWithCode,
  onClose,
}: ScannerModalProps) {
  const [tab, setTab] = useState<ScanTab>('manual');
  const [codeInput, setCodeInput] = useState('');
  const [match, setMatch] = useState<ScanMatch | null>(null);
  const [cameraError, setCameraError] = useState('');
  const [cameraStarting, setCameraStarting] = useState(false);
  const [imageError, setImageError] = useState('');
  const [imageBusy, setImageBusy] = useState(false);

  const inputRef = useRef<HTMLInputElement>(null);
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const reactId = useId().replace(/:/g, '');
  const readerId = `r2t-qr-reader-${reactId}`;
  const fileReaderId = `r2t-qr-file-${reactId}`;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    if (tab === 'manual') {
      inputRef.current?.focus();
    }
  }, [tab]);

  const stopCamera = async () => {
    const instance = scannerRef.current;
    scannerRef.current = null;
    if (!instance) return;
    try {
      if (instance.isScanning) {
        await instance.stop();
      }
      instance.clear();
    } catch {
      // Ignore cleanup errors when stream already stopped
    }
  };

  const handleDecoded = (raw: string) => {
    const clean = raw.trim();
    if (!clean) return;
    const resolved = resolveScannedCode(db, clean);
    setCodeInput(clean);
    if (onPickCode) {
      void stopCamera();
      onPickCode(clean, resolved);
      onClose();
      return;
    }
    setMatch(resolved);
    if (tab === 'camera') {
      void stopCamera();
      setTab('manual');
    }
  };

  useEffect(() => {
    if (tab !== 'camera') {
      void stopCamera();
      return;
    }

    let cancelled = false;
    setCameraError('');
    setCameraStarting(true);

    const start = async () => {
      try {
        const instance = new Html5Qrcode(readerId);
        scannerRef.current = instance;
        await instance.start(
          { facingMode: 'environment' },
          {
            fps: 10,
            qrbox: { width: 240, height: 160 },
          },
          (decodedText) => {
            if (!cancelled) {
              handleDecoded(decodedText);
            }
          },
          () => {
            // Frame scan miss — normal during continuous camera reading
          }
        );
        if (!cancelled) setCameraStarting(false);
      } catch (err) {
        if (!cancelled) {
          setCameraStarting(false);
          const msg =
            err instanceof Error && err.message
              ? err.message
              : 'Câmera indisponível ou permissão negada.';
          setCameraError(
            `Não foi possível iniciar a câmera (${msg}). Use a aba "Leitor USB / Manual" ou "Ler imagem".`
          );
        }
      }
    };

    const timer = window.setTimeout(() => {
      void start();
    }, 80);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      void stopCamera();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, readerId]);

  const handleManualSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!codeInput.trim()) return;
    handleDecoded(codeInput);
  };

  const handleImageUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImageError('');
    setImageBusy(true);
    try {
      const instance = new Html5Qrcode(fileReaderId);
      const decoded = await instance.scanFile(file, false);
      instance.clear();
      setImageBusy(false);
      handleDecoded(decoded);
    } catch {
      setImageBusy(false);
      setImageError('Nenhum QR Code ou código de barras legível foi encontrado nesta imagem.');
    }
    e.target.value = '';
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="scanner-modal-title"
      className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4"
      onClick={() => {
        void stopCamera();
        onClose();
      }}
    >
      <div
        className="bg-white rounded-xl border border-slate-200 shadow-2xl w-full max-w-xl max-h-[92vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
          <div className="flex items-center gap-2.5 min-w-0">
            <ScanLine className="w-5 h-5 text-blue-600 shrink-0" />
            <div className="min-w-0">
              <h3
                id="scanner-modal-title"
                className="font-display font-semibold text-base text-slate-900 truncate"
              >
                {title}
              </h3>
              <p className="text-xs text-slate-500 truncate">{subtitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              void stopCamera();
              onClose();
            }}
            aria-label="Fechar scanner"
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5 overflow-y-auto">
          {/* Mode Tabs */}
          <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setTab('manual')}
              aria-pressed={tab === 'manual'}
              className={`py-2 px-2.5 rounded-md text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                tab === 'manual'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Keyboard className="w-3.5 h-3.5" />
              USB / Manual
            </button>
            <button
              type="button"
              onClick={() => setTab('camera')}
              aria-pressed={tab === 'camera'}
              className={`py-2 px-2.5 rounded-md text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                tab === 'camera'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Camera className="w-3.5 h-3.5" />
              Câmera ao vivo
            </button>
            <button
              type="button"
              onClick={() => setTab('image')}
              aria-pressed={tab === 'image'}
              className={`py-2 px-2.5 rounded-md text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                tab === 'image'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ImageUp className="w-3.5 h-3.5" />
              Ler imagem
            </button>
          </div>

          {tab === 'manual' && (
            <div className="space-y-4">
              <form onSubmit={handleManualSubmit} className="flex gap-2">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    ref={inputRef}
                    type="text"
                    aria-label="Código QR, código de barras, SKU ou matrícula"
                    value={codeInput}
                    onChange={(e) => setCodeInput(e.target.value)}
                    placeholder="Bipe com leitor USB ou digite: EPI-001, 789100..., 1042"
                    className="w-full pl-9 pr-3 py-2.5 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <button
                  type="submit"
                  className="px-4 py-2.5 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  Ler código
                </button>
              </form>

              {!match && db.produtos.length > 0 && (
                <div className="text-xs text-slate-500 space-y-2">
                  <p className="font-medium text-slate-600">Acesso rápido (simular leitura):</p>
                  <div className="flex flex-wrap gap-1.5">
                    {db.produtos.slice(0, 3).map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => handleDecoded(p.codigoBarras || p.sku)}
                        className="px-2.5 py-1 text-xs font-mono text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors"
                      >
                        {p.sku}
                      </button>
                    ))}
                    {db.colaboradores.slice(0, 2).map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => handleDecoded(`R2T:COLAB:${c.matricula}`)}
                        className="px-2.5 py-1 text-xs font-mono text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-md transition-colors"
                      >
                        Mat. {c.matricula}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {tab === 'camera' && (
            <div className="space-y-3">
              <div
                id={readerId}
                className="w-full min-h-[240px] bg-slate-950 rounded-lg overflow-hidden flex items-center justify-center text-xs text-slate-400"
              >
                {cameraStarting && !cameraError && 'Iniciando câmera...'}
              </div>
              {cameraError && (
                <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg p-3 leading-relaxed">
                  {cameraError}
                </p>
              )}
              <p className="text-xs text-slate-500 text-center">
                Aponte para um QR Code R2T ou código de barras (EAN-13, CODE-128, UPC).
              </p>
            </div>
          )}

          {tab === 'image' && (
            <div className="space-y-3">
              <div id={fileReaderId} className="hidden" />
              <label className="flex flex-col items-center justify-center gap-2 p-8 border-2 border-dashed border-slate-300 hover:border-blue-500 rounded-xl cursor-pointer transition-colors bg-slate-50/70">
                <ImageUp className="w-7 h-7 text-slate-400" />
                <span className="text-sm font-medium text-slate-700">
                  {imageBusy ? 'Lendo código da imagem...' : 'Selecionar imagem PNG ou JPG'}
                </span>
                <span className="text-xs text-slate-400">
                  Suporta QR Code, EAN-13, EAN-8 e CODE-128
                </span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleImageUpload}
                  className="hidden"
                />
              </label>
              {imageError && (
                <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg p-3">
                  {imageError}
                </p>
              )}
            </div>
          )}

          {/* Smart Result Card (Global lookup mode) */}
          {match && !onPickCode && (
            <div className="pt-4 border-t border-slate-200">
              {match.kind === 'produto' && (
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-blue-700">Material identificado</p>
                      <h4 className="font-display font-semibold text-base text-slate-900 mt-0.5">
                        {match.item.nome}
                      </h4>
                      <p className="text-xs font-mono text-slate-500 mt-1">
                        {match.item.sku}
                        {match.item.codigoBarras ? ` · EAN ${match.item.codigoBarras}` : ''}
                        {match.item.local ? ` · Local ${match.item.local}` : ''}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p
                        className={`font-mono text-lg font-bold tabular-nums ${
                          Number(match.item.estoque) <= Number(match.item.minimo)
                            ? 'text-rose-600'
                            : 'text-emerald-700'
                        }`}
                      >
                        {formatQuantity(match.item.estoque)} {match.item.unidade}
                      </p>
                      <p className="text-[11px] font-mono text-slate-400 tabular-nums">
                        Mín: {formatQuantity(match.item.minimo)} · {formatCurrency(match.item.preco)}
                      </p>
                    </div>
                  </div>

                  <div className="text-xs text-slate-500 flex flex-wrap gap-x-3 gap-y-1">
                    <span>Categoria: {match.item.categoria}</span>
                    <span>·</span>
                    <span>Cadastro: {formatDateOnly(match.item.dataCadastro)}</span>
                    {match.item.validade && (
                      <>
                        <span>·</span>
                        <span>Validade: {formatDateOnly(match.item.validade)}</span>
                      </>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-1.5 pt-2 border-t border-slate-200">
                    {onQuickMovimentacao && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onQuickMovimentacao({ produtoId: match.item.id, tipo: 'Saída' });
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-amber-600 hover:bg-amber-700 rounded-lg whitespace-nowrap"
                        >
                          <ArrowUpRight className="w-3.5 h-3.5" />
                          Dar saída
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onQuickMovimentacao({ produtoId: match.item.id, tipo: 'Entrada' });
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg whitespace-nowrap"
                        >
                          <ArrowDownLeft className="w-3.5 h-3.5" />
                          Dar entrada
                        </button>
                      </>
                    )}
                    {onOpenProdutoLabel && (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenProdutoLabel(match.item);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg whitespace-nowrap"
                      >
                        <QrCode className="w-3.5 h-3.5" />
                        Etiqueta
                      </button>
                    )}
                    {onEditProduto && (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onEditProduto(match.item);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg whitespace-nowrap"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                        Editar
                      </button>
                    )}
                    {onViewHistory && (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onViewHistory('materialNome', match.item.nome);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg whitespace-nowrap"
                      >
                        <History className="w-3.5 h-3.5" />
                        Histórico
                      </button>
                    )}
                  </div>
                </div>
              )}

              {match.kind === 'colaborador' && (
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-4">
                  <div>
                    <p className="text-xs font-medium text-blue-700">Colaborador identificado</p>
                    <h4 className="font-display font-semibold text-base text-slate-900 mt-0.5">
                      {match.item.nome}
                    </h4>
                    <p className="text-xs text-slate-500 mt-1">
                      Mat. {match.item.matricula} · {match.item.setor} · {match.item.cargo} · Status: {match.item.status}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-200">
                    {onQuickMovimentacao && match.item.status === 'Ativo' && (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onQuickMovimentacao({ colaboradorId: match.item.id, tipo: 'Saída' });
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg"
                      >
                        <PackagePlus className="w-3.5 h-3.5" />
                        Lançar materiais
                      </button>
                    )}
                    {onOpenColaboradorLabel && (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenColaboradorLabel(match.item);
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg"
                      >
                        <QrCode className="w-3.5 h-3.5" />
                        Crachá QR
                      </button>
                    )}
                    {onViewHistory && (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onViewHistory('colaboradorNome', match.item.nome);
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg"
                      >
                        <History className="w-3.5 h-3.5" />
                        Retiradas
                      </button>
                    )}
                  </div>
                </div>
              )}

              {match.kind === 'fornecedor' && (
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-4">
                  <div>
                    <p className="text-xs font-medium text-blue-700">Fornecedor identificado</p>
                    <h4 className="font-display font-semibold text-base text-slate-900 mt-0.5">
                      {match.item.nome}
                    </h4>
                    <p className="text-xs font-mono text-slate-500 mt-1">
                      {match.item.cnpj} · {match.item.categoria}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-200">
                    {onViewHistory && (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onViewHistory('fornecedorNome', match.item.nome);
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg"
                      >
                        <History className="w-3.5 h-3.5" />
                        Ver entradas
                      </button>
                    )}
                    {onEditFornecedor && (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onEditFornecedor(match.item);
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                        Editar
                      </button>
                    )}
                  </div>
                </div>
              )}

              {match.kind === 'not_found' && (
                <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-amber-900">Código não encontrado</p>
                    <p className="text-xs font-mono text-amber-800 mt-0.5 break-all">
                      {match.raw}
                    </p>
                  </div>
                  {onCreateProdutoWithCode && match.normalizedCode && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onCreateProdutoWithCode(match.normalizedCode);
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg whitespace-nowrap shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Cadastrar material
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
