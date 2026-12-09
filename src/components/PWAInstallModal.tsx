import {
  AlertTriangle,
  Check,
  Copy,
  Download,
  ExternalLink,
  Smartphone,
  WifiOff,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';
import { generateQrDataUrl } from '../utils/codeGenerator';

const SAVED_PUBLIC_URL_KEY = 'R2T_PUBLISHED_PWA_URL';

function isPreviewOrLocalHost(url: string): boolean {
  try {
    const { hostname } = new URL(url);
    return (
      hostname === 'localhost' ||
      hostname === '127.0.0.1' ||
      hostname.startsWith('ais-dev-') ||
      hostname.startsWith('ais-pre-')
    );
  } catch {
    return false;
  }
}

function normalizeHttpsUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const withProto = /^https?:\/\//i.test(trimmed)
      ? trimmed
      : `https://${trimmed}`;
    const parsed = new URL(withProto);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    return parsed.origin + (parsed.pathname === '/' ? '' : parsed.pathname.replace(/\/+$/, ''));
  } catch {
    return null;
  }
}

interface PWAInstallButtonProps {
  variant?: 'sidebar' | 'card' | 'menu-item';
}

export function PWAInstallButton({ variant = 'sidebar' }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [copied, setCopied] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [tab, setTab] = useState<'android' | 'apk' | 'ios'>(
    isIOS ? 'ios' : 'android'
  );

  const detectedOrigin =
    typeof window !== 'undefined' ? window.location.origin : '';
  const runningInPreview = useMemo(
    () => (detectedOrigin ? isPreviewOrLocalHost(detectedOrigin) : true),
    [detectedOrigin]
  );

  const [publicUrlInput, setPublicUrlInput] = useState(() => {
    if (typeof window === 'undefined') return '';
    if (!isPreviewOrLocalHost(window.location.origin)) {
      return window.location.origin;
    }
    try {
      return window.localStorage.getItem(SAVED_PUBLIC_URL_KEY) ?? '';
    } catch {
      return '';
    }
  });

  useEffect(() => {
    if (isIOS) setTab('ios');
  }, [isIOS]);

  const normalizedUrl = useMemo(
    () => normalizeHttpsUrl(publicUrlInput),
    [publicUrlInput]
  );
  const inputIsPreview = normalizedUrl
    ? isPreviewOrLocalHost(normalizedUrl)
    : false;
  const isReadyPublicUrl = Boolean(
    normalizedUrl && normalizedUrl.startsWith('https://') && !inputIsPreview
  );

  useEffect(() => {
    if (typeof window === 'undefined' || !runningInPreview) return;
    try {
      if (publicUrlInput.trim()) {
        window.localStorage.setItem(SAVED_PUBLIC_URL_KEY, publicUrlInput.trim());
      } else {
        window.localStorage.removeItem(SAVED_PUBLIC_URL_KEY);
      }
    } catch {
      // ignore storage quota errors
    }
  }, [publicUrlInput, runningInPreview]);

  useEffect(() => {
    let active = true;
    if (!showGuide || !isReadyPublicUrl || !normalizedUrl) {
      setQrDataUrl('');
      return;
    }
    generateQrDataUrl(normalizedUrl, 160)
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [showGuide, isReadyPublicUrl, normalizedUrl]);

  if (isInstalled && (variant === 'sidebar' || variant === 'menu-item')) {
    return null;
  }

  const handleCopyUrl = async () => {
    if (!normalizedUrl) return;
    try {
      await navigator.clipboard.writeText(normalizedUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const handlePrimaryClick = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (!accepted) {
        setShowGuide(true);
      }
      return;
    }
    setShowGuide(true);
  };

  const pwaBuilderUrl = isReadyPublicUrl && normalizedUrl
    ? `https://www.pwabuilder.com/reportcard?site=${encodeURIComponent(normalizedUrl)}`
    : 'https://www.pwabuilder.com';

  return (
    <>
      {variant === 'sidebar' ? (
        <button
          type="button"
          onClick={handlePrimaryClick}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold text-white bg-slate-800 hover:bg-blue-600 border border-slate-700/80 hover:border-blue-500 transition-colors"
        >
          <Smartphone className="w-3.5 h-3.5 shrink-0" />
          <span>{isInstallable ? 'Instalar aplicativo' : 'Instalar no celular'}</span>
        </button>
      ) : variant === 'menu-item' ? (
        <button
          type="button"
          onClick={handlePrimaryClick}
          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold tracking-wide text-slate-700 hover:bg-rose-50 hover:text-[#6b1024] transition-colors text-left"
        >
          <Smartphone className="w-4 h-4 text-[#6b1024] shrink-0" />
          <span>{isInstallable ? 'INSTALAR APLICATIVO' : 'INSTALAR NO CELULAR (PWA)'}</span>
        </button>
      ) : (
        <div className="flex flex-wrap gap-2.5">
          {!isInstalled && (
            <button
              type="button"
              onClick={handlePrimaryClick}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap"
            >
              <Download className="w-4 h-4" />
              {isInstallable ? 'Instalar agora (Android / PC)' : 'Como instalar no celular'}
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setTab('apk');
              setShowGuide(true);
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
          >
            <Smartphone className="w-4 h-4 text-slate-600" />
            Gerar arquivo APK (Android)
          </button>
        </div>
      )}

      {showGuide &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="pwa-guide-title"
            onClick={() => setShowGuide(false)}
          >
          <div
            className="w-full max-w-lg max-h-[90vh] flex flex-col rounded-xl bg-white border border-slate-200 shadow-2xl overflow-hidden text-slate-900"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-4 shrink-0">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0 mt-0.5">
                  <Smartphone className="w-5 h-5" />
                </div>
                <div>
                  <h3
                    id="pwa-guide-title"
                    className="font-display font-semibold text-base text-slate-900"
                  >
                    Instalar R2T ALMOX.FSA no celular (PWA / APK)
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Funciona em tela cheia, com ícone na tela inicial e modo offline
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Fechar guia de instalação"
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-5 overflow-y-auto">
              <div className="grid grid-cols-3 bg-slate-100 p-1 rounded-lg text-xs font-medium">
                <button
                  type="button"
                  onClick={() => setTab('android')}
                  className={`py-2 px-2 rounded-md transition-colors ${
                    tab === 'android'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Android / Samsung
                </button>
                <button
                  type="button"
                  onClick={() => setTab('apk')}
                  className={`py-2 px-2 rounded-md transition-colors ${
                    tab === 'apk'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Gerar APK
                </button>
                <button
                  type="button"
                  onClick={() => setTab('ios')}
                  className={`py-2 px-2 rounded-md transition-colors ${
                    tab === 'ios'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  iPhone / iPad
                </button>
              </div>

              {tab === 'android' && (
                <div className="space-y-3 text-sm text-slate-600 leading-relaxed">
                  <p className="text-xs font-medium text-slate-800">
                    Instalação direta no Samsung Galaxy A06 (sem precisar baixar APK):
                  </p>
                  <ol className="list-decimal list-inside space-y-2 text-xs sm:text-sm">
                    <li>
                      Publique o app pelo botão <strong>Publish / Deploy</strong> para gerar o link público HTTPS.
                    </li>
                    <li>
                      Abra esse link publicado no <strong>Google Chrome</strong> ou{' '}
                      <strong>Samsung Internet</strong> do celular (ou aponte a câmera para o QR Code abaixo).
                    </li>
                    <li>
                      Toque no menu <strong>⋮</strong> (ou <strong>≡</strong> no Samsung Internet) e escolha{' '}
                      <strong>Instalar aplicativo</strong> / <strong>Adicionar à tela inicial</strong>.
                    </li>
                    <li>
                      Confirme em <strong>Instalar</strong>. O ícone <strong>R2T ALMOX.FSA</strong>{' '}
                      aparecerá junto aos seus apps e funcionará offline.
                    </li>
                  </ol>
                  {isInstallable && (
                    <button
                      type="button"
                      onClick={() => {
                        void install();
                      }}
                      className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors"
                    >
                      <Download className="w-4 h-4" />
                      Instalar neste aparelho agora
                    </button>
                  )}
                </div>
              )}

              {tab === 'apk' && (
                <div className="space-y-3 text-xs sm:text-sm text-slate-600 leading-relaxed">
                  <p>
                    O app já possui <strong>Manifesto PWA</strong> (
                    <code className="font-mono text-[11px] text-slate-700">/manifest.webmanifest</code>
                    ), <strong>Service Worker offline</strong> e ícones Android (192px, 512px e maskable).
                  </p>
                  <ol className="list-decimal list-inside space-y-2">
                    <li>
                      Publique o app para obter a URL pública <strong>HTTPS</strong> (não use links de pré-visualização <code className="font-mono text-[11px]">ais-dev</code> ou <code className="font-mono text-[11px]">localhost</code>).
                    </li>
                    <li>
                      Cole a URL pública no campo abaixo e clique em <strong>Abrir no PWABuilder</strong>.
                    </li>
                    <li>
                      No site, clique em <strong>Package for stores</strong> → <strong>Android</strong> →{' '}
                      <strong>Generate Package</strong> e baixe o arquivo <strong>.apk</strong>.
                    </li>
                    <li>
                      Envie o <strong>.apk</strong> para o Samsung Galaxy A06, toque no arquivo e
                      permita <em>Instalar apps desconhecidos</em>.
                    </li>
                  </ol>
                </div>
              )}

              {tab === 'ios' && (
                <div className="space-y-3 text-xs sm:text-sm text-slate-600 leading-relaxed">
                  <ol className="list-decimal list-inside space-y-2">
                    <li>
                      Abra o link publicado (HTTPS) deste app no <strong>Safari</strong>.
                    </li>
                    <li>
                      Toque no botão <strong>Compartilhar</strong> na barra inferior.
                    </li>
                    <li>
                      Role para baixo e toque em <strong>Adicionar à Tela de Início</strong>.
                    </li>
                    <li>
                      Confirme em <strong>Adicionar</strong>.
                    </li>
                  </ol>
                </div>
              )}

              <div className="pt-3 border-t border-slate-200 space-y-3">
                {(runningInPreview || inputIsPreview) && (
                  <div className="flex items-start gap-2.5 p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <p className="leading-relaxed">
                      <strong>Link de pré-visualização detectado:</strong> endereços{' '}
                      <code className="font-mono text-[11px]">localhost</code>,{' '}
                      <code className="font-mono text-[11px]">ais-dev-</code> e{' '}
                      <code className="font-mono text-[11px]">ais-pre-</code> são privados e não abrem no PWABuilder. Publique o app e cole abaixo o link público gerado.
                    </p>
                  </div>
                )}

                <div>
                  <label
                    htmlFor="pwa-public-url"
                    className="block text-xs font-medium text-slate-600 mb-1.5"
                  >
                    Link público publicado do PWA (HTTPS)
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      id="pwa-public-url"
                      type="url"
                      value={publicUrlInput}
                      readOnly={!runningInPreview}
                      onChange={(e) => setPublicUrlInput(e.target.value)}
                      placeholder="https://seu-app-publicado.run.app"
                      className="flex-1 min-w-0 px-3 py-2 text-xs font-mono text-slate-700 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                    <button
                      type="button"
                      disabled={!normalizedUrl}
                      onClick={() => {
                        void handleCopyUrl();
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed rounded-lg shrink-0"
                    >
                      {copied ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                          Copiado
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          Copiar
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {isReadyPublicUrl && normalizedUrl && (
                  <div className="flex flex-col sm:flex-row items-center gap-4 p-3.5 rounded-lg bg-slate-50 border border-slate-200">
                    {qrDataUrl && (
                      <img
                        src={qrDataUrl}
                        alt="QR Code para abrir o PWA no celular"
                        className="w-24 h-24 rounded-md border border-slate-200 bg-white p-1 shrink-0"
                      />
                    )}
                    <div className="flex-1 min-w-0 space-y-2 text-center sm:text-left">
                      <p className="text-xs text-slate-600 leading-relaxed">
                        Aponte a câmera do <strong>Samsung Galaxy A06</strong> para abrir direto no celular, ou abra no PWABuilder para gerar o <strong>.apk</strong>:
                      </p>
                      <div className="flex flex-wrap justify-center sm:justify-start gap-2">
                        <a
                          href={pwaBuilderUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-md transition-colors"
                        >
                          Abrir no PWABuilder
                          <ExternalLink className="w-3 h-3" />
                        </a>
                        <a
                          href={`${normalizedUrl}/manifest.webmanifest`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-md transition-colors"
                        >
                          Testar manifesto
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                    </div>
                  </div>
                )}

                {!isReadyPublicUrl && tab === 'apk' && (
                  <a
                    href="https://www.pwabuilder.com"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-600 hover:underline"
                  >
                    Ir para pwabuilder.com
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
            </div>

            <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex justify-end shrink-0">
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg transition-colors"
              >
                Fechar
              </button>
            </div>
          </div>
          </div>,
          document.body
        )}
    </>
  );
}

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-lg bg-amber-600 px-3.5 py-2 text-xs font-medium text-white shadow-lg"
    >
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span>Modo offline — usando dados salvos no aparelho</span>
    </div>
  );
}
