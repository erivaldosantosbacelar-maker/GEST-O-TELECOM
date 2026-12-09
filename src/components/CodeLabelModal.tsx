import { Check, Copy, Download, Printer, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { Colaborador, EmpresaConfig, Fornecedor, Produto } from '../types/warehouse';
import {
  buildColaboradorQrPayload,
  buildFornecedorQrPayload,
  buildProdutoQrPayload,
  generateBarcodeDataUrl,
  generateQrDataUrl,
} from '../utils/codeGenerator';
import {
  generateCrachasColaboradoresPDF,
  generateEtiquetasProdutosPDF,
} from '../utils/pdfGenerator';
import { formatDateOnly } from '../utils/warehouseLogic';

export type CodeLabelTarget =
  | { kind: 'produto'; item: Produto }
  | { kind: 'colaborador'; item: Colaborador }
  | { kind: 'fornecedor'; item: Fornecedor };

interface CodeLabelModalProps {
  target: CodeLabelTarget;
  empresa: EmpresaConfig;
  onNotify: (text: string, type?: 'success' | 'error' | 'info') => void;
  onClose: () => void;
}

function downloadDataUrl(dataUrl: string, filename: string) {
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

export function CodeLabelModal({
  target,
  empresa,
  onNotify,
  onClose,
}: CodeLabelModalProps) {
  const [qrUrl, setQrUrl] = useState('');
  const [barcodeUrl, setBarcodeUrl] = useState('');
  const [copied, setCopied] = useState(false);

  const qrPayload =
    target.kind === 'produto'
      ? buildProdutoQrPayload(target.item)
      : target.kind === 'colaborador'
        ? buildColaboradorQrPayload(target.item)
        : buildFornecedorQrPayload(target.item);

  const barcodeValue =
    target.kind === 'produto'
      ? (target.item.codigoBarras || target.item.sku).trim()
      : target.kind === 'colaborador'
        ? target.item.matricula.trim()
        : target.item.cnpj.replace(/\D/g, '') || target.item.id;

  const title =
    target.kind === 'produto'
      ? target.item.nome
      : target.kind === 'colaborador'
        ? target.item.nome
        : target.item.nome;

  const subtitle =
    target.kind === 'produto'
      ? `SKU ${target.item.sku} · ${target.item.categoria}${target.item.local ? ` · Local ${target.item.local}` : ''}`
      : target.kind === 'colaborador'
        ? `Matrícula ${target.item.matricula} · ${target.item.setor} · ${target.item.cargo}`
        : `CNPJ ${target.item.cnpj} · ${target.item.categoria}`;

  useEffect(() => {
    let active = true;
    generateQrDataUrl(qrPayload, 280)
      .then((url) => {
        if (active) setQrUrl(url);
      })
      .catch(() => {
        if (active) setQrUrl('');
      });

    setBarcodeUrl(
      generateBarcodeDataUrl(barcodeValue, { height: 60, width: 2, fontSize: 13 })
    );

    return () => {
      active = false;
    };
  }, [qrPayload, barcodeValue]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(qrPayload);
      setCopied(true);
      onNotify('Código copiado para a área de transferência.', 'info');
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      onNotify('Não foi possível copiar automaticamente.', 'error');
    }
  };

  const handlePrintPdf = async () => {
    if (target.kind === 'produto') {
      await generateEtiquetasProdutosPDF([{ produto: target.item, copies: 1 }], empresa);
      onNotify('Etiqueta PDF gerada com sucesso.');
    } else if (target.kind === 'colaborador') {
      await generateCrachasColaboradoresPDF([target.item], empresa);
      onNotify('Crachá QR PDF gerado com sucesso.');
    } else if (qrUrl) {
      downloadDataUrl(qrUrl, `R2T_ALMOX_FSA_QR_${target.item.id}.png`);
      onNotify('Imagem QR Code baixada.');
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="code-label-title"
      className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-xl border border-slate-200 shadow-2xl w-full max-w-lg overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
          <div>
            <h3
              id="code-label-title"
              className="font-display font-semibold text-base text-slate-900"
            >
              {target.kind === 'produto'
                ? 'QR Code e código de barras'
                : target.kind === 'colaborador'
                  ? 'Crachá QR do colaborador'
                  : 'Código QR do fornecedor'}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5 truncate max-w-sm">{subtitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela de código"
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {/* Label Preview */}
          <div className="border border-slate-200 rounded-xl overflow-hidden bg-white">
            <div className="px-4 py-2 bg-slate-900 text-white flex items-center justify-between text-xs">
              <span className="font-display font-semibold tracking-tight truncate">
                {empresa.nome || 'R2T ALMOX.FSA — Almoxarifado'}
              </span>
              <span className="font-mono text-slate-300 shrink-0">
                Cad. {formatDateOnly(target.item.dataCadastro)}
              </span>
            </div>

            <div className="p-5 flex flex-col items-center text-center gap-4">
              <div>
                <p className="font-display font-semibold text-base text-slate-900 leading-snug">
                  {title}
                </p>
                <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>
              </div>

              <div className="p-3 bg-white border border-slate-200 rounded-lg">
                {qrUrl ? (
                  <img
                    src={qrUrl}
                    alt={`QR Code de ${title}`}
                    className="w-40 h-40 object-contain"
                  />
                ) : (
                  <div className="w-40 h-40 flex items-center justify-center text-xs text-slate-400">
                    Gerando QR...
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2 text-xs font-mono text-slate-600 bg-slate-50 px-3 py-1.5 rounded-md border border-slate-200">
                <span>{qrPayload}</span>
                <button
                  type="button"
                  onClick={handleCopy}
                  aria-label="Copiar código QR"
                  className="text-slate-400 hover:text-slate-800"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
              </div>

              {barcodeUrl && (
                <div className="w-full pt-3 border-t border-slate-100 flex flex-col items-center">
                  <img
                    src={barcodeUrl}
                    alt={`Código de barras ${barcodeValue}`}
                    className="max-h-20 w-auto object-contain"
                  />
                  <span className="text-[11px] text-slate-400 mt-1">
                    {/^\d{13}$/.test(barcodeValue) ? 'Padrão EAN-13' : 'Padrão CODE-128'}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Actions */}
          <div className="flex flex-wrap items-center justify-end gap-2">
            {qrUrl && (
              <button
                type="button"
                onClick={() =>
                  downloadDataUrl(qrUrl, `R2T_ALMOX_FSA_QR_${barcodeValue || target.item.id}.png`)
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                QR (.png)
              </button>
            )}
            {barcodeUrl && (
              <button
                type="button"
                onClick={() =>
                  downloadDataUrl(barcodeUrl, `R2T_ALMOX_FSA_BAR_${barcodeValue || target.item.id}.png`)
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                Barras (.png)
              </button>
            )}
            {(target.kind === 'produto' || target.kind === 'colaborador') && (
              <button
                type="button"
                onClick={handlePrintPdf}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg whitespace-nowrap"
              >
                <Printer className="w-3.5 h-3.5" />
                {target.kind === 'produto' ? 'Gerar etiqueta PDF' : 'Gerar crachá PDF'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
