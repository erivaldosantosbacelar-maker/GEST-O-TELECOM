import { Html5Qrcode } from 'html5-qrcode';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Camera,
  Edit2,
  ExternalLink,
  Flashlight,
  Globe,
  History,
  Loader2,
  PackagePlus,
  Plus,
  QrCode,
  RefreshCw,
  ScanLine,
  Search,
  SwitchCamera,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import type {
  Colaborador,
  Fornecedor,
  Produto,
  ScanMatch,
  WarehouseDB,
} from '../types/warehouse';
import {
  buildCameraConstraintCandidates,
  formatCameraErrorMessage,
  inferCameraFacing,
  pickCameraForFacing,
} from '../utils/cameraUtils';
import type { CameraFacing, SimpleCameraDevice } from '../utils/cameraUtils';
import {
  createSafeHtml5Qrcode,
  decodeCodeFromVideoElement,
  detectLiveVideoFrameFast,
} from '../utils/scannerHelper';
import { playScannerBeep, unlockScannerAudio } from '../utils/soundEffects';
import { inferWarehouseCategory } from '../utils/supplierLookupParser';
import {
  formatCurrency,
  formatDateOnly,
  formatQuantity,
  resolveScannedCode,
} from '../utils/warehouseLogic';

const SUPPLIER_SITE_STORAGE_KEY = 'R2T_LAST_SUPPLIER_SITE';

interface LookupState {
  status: 'loading' | 'found' | 'not_found' | 'blocked';
  code: string;
  rawCode: string;
  nome?: string;
  sourceLabel?: string;
  sourceUrl?: string;
  searchHintUrl?: string;
  categoriaSugerida?: string;
}

export interface CreateProdutoFromScanPayload {
  code: string;
  nome?: string;
  sourceLabel?: string;
  categoriaSugerida?: string;
}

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
  onCreateProdutoWithCode?: (payload: CreateProdutoFromScanPayload) => void;
  onClose: () => void;
}

export function ScannerModal({
  db,
  title = 'Leitor de QR Code e Código de Barras',
  subtitle = 'Aponte a câmera traseira ou frontal para o código, ou digite/bipe no campo abaixo',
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
  const [codeInput, setCodeInput] = useState('');
  const [match, setMatch] = useState<ScanMatch | null>(null);
  const [supplierSite, setSupplierSite] = useState<string>(() => {
    if (typeof window === 'undefined') return '';
    try {
      return window.localStorage.getItem(SUPPLIER_SITE_STORAGE_KEY) ?? '';
    } catch {
      return '';
    }
  });
  const [selectedFornecedorId, setSelectedFornecedorId] = useState<string>('');
  const [autoOpenCadastro, setAutoOpenCadastro] = useState<boolean>(true);
  const [lookupState, setLookupState] = useState<LookupState | null>(null);

  const [cameraReq, setCameraReq] = useState<{
    facing: CameraFacing;
    deviceId?: string;
    tick: number;
  }>({ facing: 'environment', tick: 0 });
  const facing = cameraReq.facing;
  const [cameras, setCameras] = useState<SimpleCameraDevice[]>([]);
  const [activeCameraId, setActiveCameraId] = useState('');
  const [cameraError, setCameraError] = useState('');
  const [cameraStarting, setCameraStarting] = useState(true);
  const [cameraReady, setCameraReady] = useState(false);
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [captureBusy, setCaptureBusy] = useState(false);

  const inputRef = useRef<HTMLInputElement>(null);
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const onPickCodeRef = useRef(onPickCode);
  const onCloseRef = useRef(onClose);
  const onCreateProdutoWithCodeRef = useRef(onCreateProdutoWithCode);
  const dbRef = useRef(db);
  const supplierSiteRef = useRef(supplierSite);
  const selectedSupplierNameRef = useRef('');
  const autoOpenCadastroRef = useRef(autoOpenCadastro);
  const lookupSeqRef = useRef(0);
  const lastLiveHitRef = useRef<{ code: string; at: number }>({ code: '', at: 0 });
  onPickCodeRef.current = onPickCode;
  onCloseRef.current = onClose;
  onCreateProdutoWithCodeRef.current = onCreateProdutoWithCode;
  dbRef.current = db;
  supplierSiteRef.current = supplierSite;
  selectedSupplierNameRef.current =
    db.fornecedores.find((f) => f.id === selectedFornecedorId)?.nome ?? '';
  autoOpenCadastroRef.current = autoOpenCadastro;

  const reactId = useId().replace(/:/g, '');
  const readerId = `r2t-qr-reader-${reactId}`;
  const fileReaderId = `r2t-qr-file-${reactId}`;

  const stopCamera = useCallback(async () => {
    const instance = scannerRef.current;
    scannerRef.current = null;
    setCameraReady(false);
    setTorchSupported(false);
    setTorchOn(false);
    if (!instance) return;
    try {
      if (instance.isScanning) {
        await instance.stop();
      }
    } catch {
      // Ignore stop errors if already stopped
    }
    try {
      instance.clear();
    } catch {
      // Ignore clear errors
    }
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        void stopCamera();
        onCloseRef.current();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [stopCamera]);

  useEffect(() => {
    unlockScannerAudio();
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      if (supplierSite.trim()) {
        window.localStorage.setItem(SUPPLIER_SITE_STORAGE_KEY, supplierSite.trim());
      } else {
        window.localStorage.removeItem(SUPPLIER_SITE_STORAGE_KEY);
      }
    } catch {
      // Ignore storage quota errors
    }
  }, [supplierSite]);

  const runSupplierLookup = useCallback(
    async (lookupCode: string, rawCode: string) => {
      const seq = ++lookupSeqRef.current;
      setLookupState({
        status: 'loading',
        code: lookupCode,
        rawCode,
      });

      try {
        const res = await fetch('/api/lookup-product', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            code: /^https?:\/\//i.test(rawCode) ? rawCode : lookupCode,
            supplierSite: supplierSiteRef.current.trim(),
            supplierName: selectedSupplierNameRef.current.trim(),
          }),
        });
        if (seq !== lookupSeqRef.current) return;

        const data = (await res.json()) as {
          found?: boolean;
          nome?: string;
          marca?: string;
          categoriaSugerida?: string;
          sourceLabel?: string;
          sourceUrl?: string;
          searchHintUrl?: string;
          reason?: 'found' | 'not_found' | 'site_blocked' | 'invalid_code';
        };

        if (seq !== lookupSeqRef.current) return;

        if (data.found && data.nome) {
          const matchedCategory = inferWarehouseCategory(
            data.nome,
            dbRef.current.categorias,
            data.categoriaSugerida
          );
          const sourceLabel = data.sourceLabel || 'Site do fornecedor';

          if (autoOpenCadastroRef.current && onCreateProdutoWithCodeRef.current) {
            playScannerBeep(true);
            void stopCamera();
            onCloseRef.current();
            onCreateProdutoWithCodeRef.current({
              code: lookupCode,
              nome: data.nome,
              sourceLabel,
              categoriaSugerida: matchedCategory,
            });
            return;
          }

          setLookupState({
            status: 'found',
            code: lookupCode,
            rawCode,
            nome: data.nome,
            sourceLabel,
            sourceUrl: data.sourceUrl,
            categoriaSugerida: matchedCategory,
          });
          return;
        }

        setLookupState({
          status: data.reason === 'site_blocked' ? 'blocked' : 'not_found',
          code: lookupCode,
          rawCode,
          sourceLabel: data.sourceLabel,
          searchHintUrl: data.searchHintUrl,
        });
      } catch {
        if (seq !== lookupSeqRef.current) return;
        setLookupState({
          status: 'not_found',
          code: lookupCode,
          rawCode,
        });
      }
    },
    [stopCamera]
  );

  const handleDecoded = useCallback(
    (raw: string, fromLiveStream = false) => {
      const clean = raw.replace(/[\x00-\x1F\x7F]/g, '').trim();
      if (!clean) return;

      if (fromLiveStream) {
        const now = Date.now();
        if (
          lastLiveHitRef.current.code === clean &&
          now - lastLiveHitRef.current.at < 2200
        ) {
          return;
        }
        lastLiveHitRef.current = { code: clean, at: now };
      }

      const resolved = resolveScannedCode(dbRef.current, clean);
      playScannerBeep(resolved.kind !== 'not_found');
      setCodeInput(clean);
      setCameraError('');
      if (onPickCodeRef.current) {
        void stopCamera();
        onPickCodeRef.current(clean, resolved);
        onCloseRef.current();
        return;
      }
      setMatch(resolved);
      if (resolved.kind === 'not_found' && onCreateProdutoWithCodeRef.current) {
        const codeForLookup = resolved.normalizedCode || clean;
        void runSupplierLookup(codeForLookup, resolved.raw);
      } else {
        lookupSeqRef.current += 1;
        setLookupState(null);
      }
    },
    [runSupplierLookup, stopCamera]
  );

  const handleDecodedRef = useRef(handleDecoded);
  handleDecodedRef.current = handleDecoded;

  // Start & restart live camera automatically whenever cameraReq changes
  useEffect(() => {
    let cancelled = false;
    setCameraError('');
    setCameraStarting(true);
    setCameraReady(false);
    setTorchSupported(false);
    setTorchOn(false);

    const startCamera = async () => {
      await stopCamera();
      if (cancelled) return;

      let discovered: SimpleCameraDevice[] = [];
      try {
        discovered = await Html5Qrcode.getCameras();
        if (!cancelled && discovered.length > 0) {
          setCameras(discovered);
        }
      } catch {
        // Proceed with facingMode constraints when enumeration is unavailable
      }
      if (cancelled) return;

      const requestedFacing = cameraReq.facing;
      const requestedIdMatches =
        cameraReq.deviceId &&
        discovered.some(
          (c) =>
            c.id === cameraReq.deviceId &&
            (inferCameraFacing(c.label) === null ||
              inferCameraFacing(c.label) === requestedFacing)
        );

      const preferredId = requestedIdMatches
        ? (cameraReq.deviceId ?? '')
        : pickCameraForFacing(discovered, requestedFacing);

      if (!cancelled) {
        setActiveCameraId(preferredId);
      }

      const candidates = buildCameraConstraintCandidates(
        requestedFacing,
        preferredId,
        discovered
      );

      let lastErr: unknown = null;
      for (const candidateConstraints of candidates) {
        if (cancelled) return;
        let instance: Html5Qrcode | null = null;
        try {
          instance = await createSafeHtml5Qrcode(readerId, true);
          scannerRef.current = instance;

          // Pass the exact facingMode / deviceId inside videoConstraints so html5-qrcode honors it
          await instance.start(
            requestedFacing,
            {
              fps: 12,
              disableFlip: false,
              videoConstraints: candidateConstraints,
            },
            (decodedText) => {
              if (!cancelled) {
                handleDecodedRef.current(decodedText, true);
              }
            },
            () => {
              // Expected on frames without a visible code
            }
          );

          if (cancelled) {
            await stopCamera();
            return;
          }

          setCameraStarting(false);
          setCameraReady(true);

          try {
            const caps = instance.getRunningTrackCameraCapabilities();
            const torchCap = caps.torchFeature();
            if (torchCap.isSupported()) {
              setTorchSupported(true);
            }
          } catch {
            // Torch unavailable on current lens/device
          }
          return;
        } catch (err) {
          lastErr = err;
          scannerRef.current = null;
          try {
            if (instance?.isScanning) {
              await instance.stop();
            }
            instance?.clear();
          } catch {
            // Ignore cleanup errors
          }
        }
      }

      if (!cancelled) {
        setCameraStarting(false);
        setCameraReady(false);
        setCameraError(formatCameraErrorMessage(lastErr));
      }
    };

    const timer = window.setTimeout(() => {
      void startCamera();
    }, 60);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      void stopCamera();
    };
  }, [cameraReq, readerId, stopCamera]);

  // High-contrast 1D barcode + native detector assist alongside html5-qrcode continuous loop
  useEffect(() => {
    if (!cameraReady) return;
    let active = true;
    let inFlight = false;

    const interval = window.setInterval(async () => {
      if (!active || inFlight) return;
      const video = document
        .getElementById(readerId)
        ?.querySelector('video') as HTMLVideoElement | null;
      if (!video || video.readyState < 2) return;

      inFlight = true;
      try {
        const hit = await detectLiveVideoFrameFast(video, fileReaderId);
        if (active && hit) {
          handleDecodedRef.current(hit, true);
        }
      } catch {
        // Ignore single-frame detection miss
      } finally {
        inFlight = false;
      }
    }, 850);

    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [cameraReady, readerId, fileReaderId]);

  const handleSelectFacing = (nextFacing: CameraFacing) => {
    unlockScannerAudio();
    const matchingCam = pickCameraForFacing(cameras, nextFacing);
    setCameraReq((prev) => ({
      facing: nextFacing,
      deviceId: matchingCam || undefined,
      tick: prev.tick + 1,
    }));
  };

  const handleCameraDropdownChange = (nextId: string) => {
    const cam = cameras.find((c) => c.id === nextId);
    const inferred = cam ? inferCameraFacing(cam.label) : null;
    setCameraReq((prev) => ({
      facing: inferred ?? prev.facing,
      deviceId: nextId,
      tick: prev.tick + 1,
    }));
  };

  const handleToggleTorch = async () => {
    const instance = scannerRef.current;
    if (!instance || !torchSupported) return;
    try {
      const torch = instance.getRunningTrackCameraCapabilities().torchFeature();
      const next = !torchOn;
      await torch.apply(next);
      setTorchOn(next);
    } catch {
      setTorchSupported(false);
    }
  };

  const handleReadButtonSubmit = async (e: FormEvent) => {
    e.preventDefault();
    unlockScannerAudio();
    const typed = codeInput.trim();
    if (typed) {
      handleDecoded(typed, false);
      return;
    }

    // If input is blank while live camera is running, capture and decode current video frame
    const video = document
      .getElementById(readerId)
      ?.querySelector('video') as HTMLVideoElement | null;

    if (cameraReady && video) {
      setCaptureBusy(true);
      setCameraError('');
      try {
        const decoded = await decodeCodeFromVideoElement(video, fileReaderId);
        handleDecoded(decoded, false);
      } catch (err) {
        setCameraError(
          err instanceof Error
            ? err.message
            : 'Nenhum QR Code ou código de barras detectado neste quadro.'
        );
      } finally {
        setCaptureBusy(false);
      }
      return;
    }

    inputRef.current?.focus();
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
      {/* Persistent non-hidden offscreen canvas mount for multi-pass live video decoding */}
      <div
        id={fileReaderId}
        aria-hidden="true"
        className="fixed -left-[9999px] top-0 w-[960px] h-[720px] opacity-0 pointer-events-none"
      />

      <div
        className="bg-white rounded-xl border border-slate-200 shadow-2xl w-full max-w-xl max-h-[92vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
          <div className="flex items-center gap-2.5 min-w-0">
            <ScanLine className="w-5 h-5 text-[#6b1024] shrink-0" />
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

        <div className="p-5 sm:p-6 space-y-4 overflow-y-auto">
          {/* Camera Controls: Rear / Front + Lens selector + Torch */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div
              role="group"
              aria-label="Seleção de câmera"
              className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg"
            >
              <button
                type="button"
                onClick={() => handleSelectFacing('environment')}
                aria-pressed={facing === 'environment'}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                  facing === 'environment'
                    ? 'bg-[#6b1024] text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Camera className="w-3.5 h-3.5" />
                Câmera traseira
              </button>
              <button
                type="button"
                onClick={() => handleSelectFacing('user')}
                aria-pressed={facing === 'user'}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                  facing === 'user'
                    ? 'bg-[#6b1024] text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <SwitchCamera className="w-3.5 h-3.5" />
                Câmera frontal
              </button>
            </div>

            <div className="flex items-center gap-2">
              {cameras.length > 2 && (
                <select
                  id="scanner-camera-select"
                  aria-label="Selecionar lente da câmera"
                  value={activeCameraId}
                  onChange={(e) => handleCameraDropdownChange(e.target.value)}
                  className="max-w-[170px] px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  {cameras.map((cam, idx) => (
                    <option key={cam.id} value={cam.id}>
                      {cam.label || `Câmera ${idx + 1}`}
                    </option>
                  ))}
                </select>
              )}

              {torchSupported && (
                <button
                  type="button"
                  onClick={() => {
                    void handleToggleTorch();
                  }}
                  aria-pressed={torchOn}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                    torchOn
                      ? 'bg-amber-50 border-amber-300 text-amber-800'
                      : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <Flashlight className="w-3.5 h-3.5" />
                  {torchOn ? 'Flash ligado' : 'Flash'}
                </button>
              )}
            </div>
          </div>

          {/* Live Camera Viewfinder */}
          <div className="relative w-full min-h-[240px] bg-slate-950 rounded-xl overflow-hidden">
            {/* Empty target element for html5-qrcode — never place React children inside */}
            <div
              id={readerId}
              className={`w-full min-h-[240px] [&_video]:w-full [&_video]:h-auto [&_video]:block ${
                facing === 'user' ? '[&_video]:scale-x-[-1]' : ''
              }`}
            />

            {cameraReady && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center p-6"
              >
                <div className="w-full max-w-[300px] h-36 border-2 border-white/80 rounded-xl shadow-[0_0_0_9999px_rgba(2,6,23,0.3)]" />
                <span className="mt-3 px-2.5 py-0.5 rounded-full bg-slate-950/70 text-[11px] font-medium text-white">
                  {facing === 'environment' ? 'Câmera traseira ativa' : 'Câmera frontal ativa'} · QR e código de barras
                </span>
              </div>
            )}

            {cameraStarting && !cameraError && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-slate-950/85 text-xs text-slate-300 px-4 text-center">
                <Camera className="w-6 h-6 text-slate-400 animate-pulse" />
                <span>
                  Iniciando {facing === 'environment' ? 'câmera traseira' : 'câmera frontal'}...
                </span>
              </div>
            )}

            {cameraError && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-slate-900/95 px-6 text-center">
                <Camera className="w-8 h-8 text-rose-400" />
                <p className="text-xs text-slate-200 max-w-sm leading-relaxed">
                  {cameraError}
                </p>
                <button
                  type="button"
                  onClick={() =>
                    setCameraReq((prev) => ({ ...prev, tick: prev.tick + 1 }))
                  }
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#6b1024] hover:bg-[#520b1b] rounded-lg transition-colors"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Tentar novamente
                </button>
              </div>
            )}
          </div>

          {/* Code Input + Kept "Ler código" Action Button */}
          <form onSubmit={handleReadButtonSubmit} className="flex gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={inputRef}
                type="text"
                aria-label="Código QR, código de barras, SKU ou matrícula"
                value={codeInput}
                onChange={(e) => setCodeInput(e.target.value)}
                placeholder="Digite, bipe ou aponte a câmera: SKU, EAN-13, matrícula ou URL"
                className="w-full pl-9 pr-3 py-2.5 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <button
              type="submit"
              disabled={captureBusy}
              className="px-4 py-2.5 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5"
            >
              <ScanLine className="w-4 h-4" />
              {captureBusy ? 'Lendo...' : 'Ler código'}
            </button>
          </form>

          {/* Supplier Website Lookup Settings (when registering new scanned items) */}
          {!onPickCode && onCreateProdutoWithCode && (
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                  <Globe className="w-3.5 h-3.5 text-[#6b1024]" />
                  <span>Busca automática no site do fornecedor (para códigos novos)</span>
                </div>
                <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={autoOpenCadastro}
                    onChange={(e) => setAutoOpenCadastro(e.target.checked)}
                    className="rounded border-slate-300 text-[#6b1024] focus:ring-[#6b1024]"
                  />
                  <span>Abrir cadastro automático ao encontrar</span>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <select
                  aria-label="Fornecedor cadastrado para consulta"
                  value={selectedFornecedorId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setSelectedFornecedorId(id);
                    const foundForn = db.fornecedores.find((f) => f.id === id);
                    if (foundForn?.site) {
                      setSupplierSite(foundForn.site);
                    }
                  }}
                  className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="">Pesquisa geral / URL bipada</option>
                  {db.fornecedores.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.nome}
                      {f.site ? ` (${f.site})` : ''}
                    </option>
                  ))}
                </select>

                <input
                  type="text"
                  aria-label="Site do fornecedor para pesquisa"
                  value={supplierSite}
                  onChange={(e) => setSupplierSite(e.target.value)}
                  placeholder="Site do fornecedor (ex: lojadomecanico.com.br)"
                  className="px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>
          )}

          {/* Smart Result Card (Global lookup mode) */}
          {match && !onPickCode && (
            <div className="pt-3 border-t border-slate-200">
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
                            void stopCamera();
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
                            void stopCamera();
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
                          void stopCamera();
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
                          void stopCamera();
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
                          void stopCamera();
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
                          void stopCamera();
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
                          void stopCamera();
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
                          void stopCamera();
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
                          void stopCamera();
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
                          void stopCamera();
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
                <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-amber-900">
                        {lookupState?.status === 'loading'
                          ? 'Pesquisando material no site do fornecedor...'
                          : lookupState?.status === 'found'
                            ? 'Material encontrado no site do fornecedor'
                            : 'Código ainda não cadastrado no almoxarifado'}
                      </p>
                      <p className="text-xs font-mono text-amber-800 mt-0.5 break-all">
                        {match.raw}
                      </p>
                    </div>

                    {onCreateProdutoWithCode && match.normalizedCode && (
                      <button
                        type="button"
                        onClick={() => {
                          void stopCamera();
                          onClose();
                          onCreateProdutoWithCode({
                            code: match.normalizedCode,
                            nome: lookupState?.nome,
                            sourceLabel: lookupState?.sourceLabel,
                            categoriaSugerida: lookupState?.categoriaSugerida,
                          });
                        }}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg whitespace-nowrap shrink-0"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        {lookupState?.nome ? 'Abrir cadastro com nome' : 'Cadastrar material'}
                      </button>
                    )}
                  </div>

                  {lookupState?.status === 'loading' && (
                    <div className="flex items-center gap-2 text-xs text-amber-900 bg-white/70 border border-amber-200/80 rounded-lg px-3 py-2">
                      <Loader2 className="w-4 h-4 animate-spin text-[#6b1024] shrink-0" />
                      <span>
                        Consultando{' '}
                        {supplierSite.trim()
                          ? supplierSite.trim()
                          : 'site do fornecedor e catálogo'}
                        ...
                      </span>
                    </div>
                  )}

                  {lookupState?.status === 'found' && lookupState.nome && (
                    <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-3 space-y-1">
                      <p className="text-xs font-semibold text-emerald-900">
                        {lookupState.nome}
                      </p>
                      <p className="text-[11px] text-emerald-700">
                        Fonte: {lookupState.sourceLabel || 'Site do fornecedor'}
                      </p>
                    </div>
                  )}

                  {(lookupState?.status === 'not_found' || lookupState?.status === 'blocked') && (
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900 bg-white/75 border border-amber-200/80 rounded-lg px-3 py-2">
                      <span className="min-w-0">
                        {lookupState.status === 'blocked'
                          ? `O site (${lookupState.sourceLabel || 'fornecedor'}) bloqueou a consulta automática. Você pode abrir o link ao lado ou cadastrar manualmente.`
                          : 'Nome não encontrado automaticamente. Informe o site do fornecedor acima para tentar novamente ou cadastre manualmente.'}
                      </span>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            void runSupplierLookup(
                              match.normalizedCode || match.raw,
                              match.raw
                            );
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-amber-900 bg-amber-100 hover:bg-amber-200 rounded-md"
                        >
                          <RefreshCw className="w-3 h-3" />
                          Pesquisar novamente
                        </button>
                        {lookupState.searchHintUrl && (
                          <a
                            href={lookupState.searchHintUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-md"
                          >
                            <ExternalLink className="w-3 h-3" />
                            Abrir site
                          </a>
                        )}
                      </div>
                    </div>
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
