import {
  Download,
  Printer,
  QrCode,
  RefreshCw,
  Users,
  Wand2,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import type { WarehouseDB } from '../types/warehouse';
import {
  generateBarcodeDataUrl,
  generateQrDataUrl,
} from '../utils/codeGenerator';
import {
  generateCrachasColaboradoresPDF,
  generateEtiquetasProdutosPDF,
} from '../utils/pdfGenerator';
import { generateEAN13 } from '../utils/warehouseLogic';

type LabelTab = 'produtos' | 'colaboradores' | 'livre';

interface EtiquetasViewProps {
  db: WarehouseDB;
  onNotify: (text: string, type?: 'success' | 'error' | 'info') => void;
}

function downloadDataUrl(url: string, filename: string) {
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

export function EtiquetasView({ db, onNotify }: EtiquetasViewProps) {
  const [tab, setTab] = useState<LabelTab>('produtos');
  const [copiesMap, setCopiesMap] = useState<Record<string, number>>(() => {
    const map: Record<string, number> = {};
    db.produtos.forEach((p) => {
      map[p.id] = 1;
    });
    return map;
  });
  const [selectedColabs, setSelectedColabs] = useState<Record<string, boolean>>(() => {
    const map: Record<string, boolean> = {};
    db.colaboradores.forEach((c) => {
      map[c.id] = true;
    });
    return map;
  });
  const [busyPdf, setBusyPdf] = useState(false);

  // Freeform code generator state
  const [customTitle, setCustomTitle] = useState('Prateleira A1 — Setor EPIs');
  const [customCode, setCustomCode] = useState('R2T-LOC-A1P02');
  const [customQr, setCustomQr] = useState('');
  const [customBar, setCustomBar] = useState('');

  useEffect(() => {
    if (tab !== 'livre') return;
    let active = true;
    generateQrDataUrl(customCode || 'R2T', 280)
      .then((u) => {
        if (active) setCustomQr(u);
      })
      .catch(() => {
        if (active) setCustomQr('');
      });
    setCustomBar(
      generateBarcodeDataUrl(customCode || 'R2T', { height: 64, width: 2, fontSize: 14 })
    );
    return () => {
      active = false;
    };
  }, [tab, customCode]);

  const totalLabels = db.produtos.reduce((acc, p) => acc + (copiesMap[p.id] ?? 0), 0);
  const selectedColabList = db.colaboradores.filter((c) => selectedColabs[c.id]);

  const handleGenerateProdutosPdf = async () => {
    const entries = db.produtos
      .map((produto) => ({ produto, copies: copiesMap[produto.id] ?? 0 }))
      .filter((e) => e.copies > 0);
    if (!entries.length) {
      onNotify('Defina pelo menos 1 cópia para gerar as etiquetas.', 'error');
      return;
    }
    setBusyPdf(true);
    try {
      await generateEtiquetasProdutosPDF(entries, db.empresa);
      onNotify(`PDF gerado com ${totalLabels} etiquetas (QR Code + código de barras).`);
    } finally {
      setBusyPdf(false);
    }
  };

  const handleGenerateColabsPdf = async () => {
    if (!selectedColabList.length) {
      onNotify('Selecione pelo menos um colaborador.', 'error');
      return;
    }
    setBusyPdf(true);
    try {
      await generateCrachasColaboradoresPDF(selectedColabList, db.empresa);
      onNotify(`PDF gerado com ${selectedColabList.length} crachás QR.`);
    } finally {
      setBusyPdf(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Tabs */}
      <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg w-fit max-w-full overflow-x-auto">
        <button
          type="button"
          onClick={() => setTab('produtos')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
            tab === 'produtos'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <QrCode className="w-3.5 h-3.5" />
          Etiquetas de materiais
        </button>
        <button
          type="button"
          onClick={() => setTab('colaboradores')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
            tab === 'colaboradores'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Users className="w-3.5 h-3.5" />
          Crachás QR (equipe)
        </button>
        <button
          type="button"
          onClick={() => setTab('livre')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
            tab === 'livre'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Wand2 className="w-3.5 h-3.5" />
          Gerador de código livre
        </button>
      </div>

      {/* Product Labels Batch */}
      {tab === 'produtos' && (
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="p-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-display font-semibold text-base text-slate-900">
                Impressão de etiquetas em lote (A4 — 18 por folha)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Cada etiqueta inclui QR Code R2T ALMOX.FSA, código de barras (EAN-13 / CODE-128), SKU, localização e validade
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const next: Record<string, number> = {};
                  db.produtos.forEach((p) => (next[p.id] = 1));
                  setCopiesMap(next);
                }}
                className="px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg whitespace-nowrap"
              >
                Marcar todos (1x)
              </button>
              <button
                type="button"
                onClick={() => setCopiesMap({})}
                className="px-3 py-2 text-xs font-medium text-slate-600 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg whitespace-nowrap"
              >
                Zerar
              </button>
              <button
                type="button"
                disabled={busyPdf || totalLabels === 0}
                onClick={handleGenerateProdutosPdf}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-40 rounded-lg whitespace-nowrap"
              >
                <Printer className="w-3.5 h-3.5" />
                {busyPdf ? 'Gerando PDF...' : `Gerar PDF (${totalLabels})`}
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="px-5 py-3">SKU</th>
                  <th className="px-4 py-3">Cód. Barras</th>
                  <th className="px-4 py-3">Material</th>
                  <th className="px-4 py-3">Local</th>
                  <th className="px-5 py-3 text-right w-36">Cópias</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {db.produtos.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3 font-mono text-xs text-slate-700">{p.sku}</td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-500">
                      {p.codigoBarras || `${p.sku} (CODE-128)`}
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-900">{p.nome}</td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-500">{p.local || '-'}</td>
                    <td className="px-5 py-2 text-right">
                      <input
                        type="number"
                        min="0"
                        max="60"
                        aria-label={`Número de etiquetas para ${p.nome}`}
                        value={copiesMap[p.id] ?? 0}
                        onChange={(e) =>
                          setCopiesMap((prev) => ({
                            ...prev,
                            [p.id]: Math.max(0, Math.min(60, Number(e.target.value) || 0)),
                          }))
                        }
                        className="w-20 px-2.5 py-1.5 text-right text-sm font-mono border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Collaborator Badges Batch */}
      {tab === 'colaboradores' && (
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="p-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-display font-semibold text-base text-slate-900">
                Crachás QR para retirada rápida (A4 — 8 por folha)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Escaneie o crachá no leitor para identificar o colaborador e lançar materiais na hora
              </p>
            </div>
            <button
              type="button"
              disabled={busyPdf || selectedColabList.length === 0}
              onClick={handleGenerateColabsPdf}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-40 rounded-lg whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              {busyPdf ? 'Gerando PDF...' : `Gerar crachás PDF (${selectedColabList.length})`}
            </button>
          </div>

          <div className="divide-y divide-slate-100">
            {db.colaboradores.map((c) => (
              <label
                key={c.id}
                className="flex items-center justify-between px-5 py-3.5 hover:bg-slate-50/80 cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  <input
                    type="checkbox"
                    checked={Boolean(selectedColabs[c.id])}
                    onChange={(e) =>
                      setSelectedColabs((prev) => ({ ...prev, [c.id]: e.target.checked }))
                    }
                    className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                  />
                  <div>
                    <p className="text-sm font-medium text-slate-900">{c.nome}</p>
                    <p className="text-xs text-slate-500">
                      Mat. {c.matricula} · {c.setor} · {c.cargo}
                    </p>
                  </div>
                </div>
                <span className="text-xs font-mono text-slate-400">
                  R2T:COLAB:{c.matricula}
                </span>
              </label>
            ))}
          </div>
        </section>
      )}

      {/* Custom Freeform Code Generator */}
      {tab === 'livre' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div>
              <h2 className="font-display font-semibold text-base text-slate-900">
                Gerar código personalizado
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                Crie QR Codes e códigos de barras para prateleiras, caixas, patrimônio, lotes ou novos materiais.
              </p>
            </div>

            <div>
              <label htmlFor="free-title" className="block text-xs font-medium text-slate-600 mb-1">
                Rótulo / Descrição (opcional)
              </label>
              <input
                id="free-title"
                type="text"
                value={customTitle}
                onChange={(e) => setCustomTitle(e.target.value)}
                placeholder="Ex: Prateleira B2 — Ferramentas"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label htmlFor="free-code" className="text-xs font-medium text-slate-600">
                  Conteúdo do código *
                </label>
                <button
                  type="button"
                  onClick={() => setCustomCode(generateEAN13(db.produtos))}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-600 hover:text-blue-700"
                >
                  <RefreshCw className="w-3 h-3" />
                  Gerar EAN-13 válido
                </button>
              </div>
              <input
                id="free-code"
                type="text"
                value={customCode}
                onChange={(e) => setCustomCode(e.target.value)}
                placeholder="Digite código, URL, SKU ou número EAN-13..."
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div className="flex flex-wrap gap-2 pt-2">
              {customQr && (
                <button
                  type="button"
                  onClick={() =>
                    downloadDataUrl(customQr, `R2T_ALMOX_FSA_QR_${customCode.replace(/\W+/g, '_') || 'code'}.png`)
                  }
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg"
                >
                  <Download className="w-3.5 h-3.5" />
                  Baixar QR Code (.png)
                </button>
              )}
              {customBar && (
                <button
                  type="button"
                  onClick={() =>
                    downloadDataUrl(customBar, `R2T_ALMOX_FSA_BAR_${customCode.replace(/\W+/g, '_') || 'code'}.png`)
                  }
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg"
                >
                  <Download className="w-3.5 h-3.5" />
                  Baixar Barras (.png)
                </button>
              )}
            </div>
          </section>

          <section className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col items-center text-center gap-4">
            {customTitle && (
              <p className="font-display font-semibold text-base text-slate-900">
                {customTitle}
              </p>
            )}
            <div className="p-3 bg-white border border-slate-200 rounded-lg">
              {customQr ? (
                <img
                  src={customQr}
                  alt={`QR Code gerado para ${customCode}`}
                  className="w-44 h-44 object-contain"
                />
              ) : (
                <div className="w-44 h-44 flex items-center justify-center text-xs text-slate-400">
                  Digite um código
                </div>
              )}
            </div>
            {customBar && (
              <div className="w-full pt-3 border-t border-slate-100 flex flex-col items-center">
                <img
                  src={customBar}
                  alt={`Código de barras gerado para ${customCode}`}
                  className="max-h-20 w-auto object-contain"
                />
                <span className="text-[11px] text-slate-400 mt-1">
                  {/^\d{13}$/.test(customCode.trim()) ? 'EAN-13' : 'CODE-128'}
                </span>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
