import JsBarcode from 'jsbarcode';
import QRCode from 'qrcode';
import type { Colaborador, Fornecedor, Produto } from '../types/warehouse';

export function buildProdutoQrPayload(p: Pick<Produto, 'sku' | 'codigoBarras'>): string {
  return `R2T:PROD:${p.sku}`;
}

export function buildColaboradorQrPayload(c: Pick<Colaborador, 'matricula'>): string {
  return `R2T:COLAB:${c.matricula}`;
}

export function buildFornecedorQrPayload(f: Pick<Fornecedor, 'id' | 'cnpj'>): string {
  const digits = f.cnpj.replace(/\D/g, '');
  return `R2T:FORN:${digits || f.id}`;
}

export async function generateQrDataUrl(text: string, width = 240): Promise<string> {
  if (!text.trim()) return '';
  return QRCode.toDataURL(text.trim(), {
    width,
    margin: 1,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#0f172a',
      light: '#ffffff',
    },
  });
}

export function generateBarcodeDataUrl(
  value: string,
  options?: { height?: number; width?: number; displayValue?: boolean; fontSize?: number }
): string {
  const clean = value.trim();
  if (!clean || typeof document === 'undefined') return '';

  const canvas = document.createElement('canvas');
  const isEan13 = /^\d{13}$/.test(clean);

  try {
    JsBarcode(canvas, clean, {
      format: isEan13 ? 'EAN13' : 'CODE128',
      width: options?.width ?? 2,
      height: options?.height ?? 56,
      displayValue: options?.displayValue ?? true,
      fontSize: options?.fontSize ?? 13,
      font: 'monospace',
      margin: 6,
      background: '#ffffff',
      lineColor: '#0f172a',
    });
    return canvas.toDataURL('image/png');
  } catch {
    try {
      JsBarcode(canvas, clean, {
        format: 'CODE128',
        width: options?.width ?? 2,
        height: options?.height ?? 56,
        displayValue: options?.displayValue ?? true,
        fontSize: options?.fontSize ?? 13,
        font: 'monospace',
        margin: 6,
        background: '#ffffff',
        lineColor: '#0f172a',
      });
      return canvas.toDataURL('image/png');
    } catch {
      return '';
    }
  }
}
