import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode';

export const SUPPORTED_SCAN_FORMATS: Html5QrcodeSupportedFormats[] = [
  Html5QrcodeSupportedFormats.QR_CODE,
  Html5QrcodeSupportedFormats.EAN_13,
  Html5QrcodeSupportedFormats.EAN_8,
  Html5QrcodeSupportedFormats.CODE_128,
  Html5QrcodeSupportedFormats.CODE_39,
  Html5QrcodeSupportedFormats.CODE_93,
  Html5QrcodeSupportedFormats.UPC_A,
  Html5QrcodeSupportedFormats.UPC_E,
  Html5QrcodeSupportedFormats.ITF,
  Html5QrcodeSupportedFormats.CODABAR,
  Html5QrcodeSupportedFormats.DATA_MATRIX,
  Html5QrcodeSupportedFormats.AZTEC,
  Html5QrcodeSupportedFormats.PDF_417,
];

const NATIVE_TO_HTML5_FORMAT: Array<[string, Html5QrcodeSupportedFormats]> = [
  ['qr_code', Html5QrcodeSupportedFormats.QR_CODE],
  ['ean_13', Html5QrcodeSupportedFormats.EAN_13],
  ['ean_8', Html5QrcodeSupportedFormats.EAN_8],
  ['code_128', Html5QrcodeSupportedFormats.CODE_128],
  ['code_39', Html5QrcodeSupportedFormats.CODE_39],
  ['code_93', Html5QrcodeSupportedFormats.CODE_93],
  ['upc_a', Html5QrcodeSupportedFormats.UPC_A],
  ['upc_e', Html5QrcodeSupportedFormats.UPC_E],
  ['itf', Html5QrcodeSupportedFormats.ITF],
  ['codabar', Html5QrcodeSupportedFormats.CODABAR],
  ['data_matrix', Html5QrcodeSupportedFormats.DATA_MATRIX],
  ['aztec', Html5QrcodeSupportedFormats.AZTEC],
  ['pdf417', Html5QrcodeSupportedFormats.PDF_417],
];

interface BarcodeDetectorLike {
  detect(image: ImageBitmapSource): Promise<Array<{ rawValue?: string }>>;
}

interface BarcodeDetectorConstructorLike {
  new (options?: { formats?: string[] }): BarcodeDetectorLike;
  getSupportedFormats?: () => Promise<string[]>;
}

async function getSafeNativeDetectorAndFormats(): Promise<{
  detector: BarcodeDetectorLike;
  html5Formats: Html5QrcodeSupportedFormats[];
} | null> {
  if (typeof window === 'undefined') return null;
  const ctor = (window as unknown as { BarcodeDetector?: BarcodeDetectorConstructorLike })
    .BarcodeDetector;
  if (!ctor) return null;

  try {
    let pairs = NATIVE_TO_HTML5_FORMAT;
    if (typeof ctor.getSupportedFormats === 'function') {
      const supported = await ctor.getSupportedFormats();
      const filtered = NATIVE_TO_HTML5_FORMAT.filter(([nativeName]) =>
        supported.includes(nativeName)
      );
      if (!filtered.length) return null;
      pairs = filtered;
    }
    const detector = new ctor({ formats: pairs.map(([nativeName]) => nativeName) });
    return {
      detector,
      html5Formats: pairs.map(([, html5Fmt]) => html5Fmt),
    };
  } catch {
    return null;
  }
}

export async function createSafeHtml5Qrcode(
  elementId: string,
  preferNativeDetector = true
): Promise<Html5Qrcode> {
  if (preferNativeDetector) {
    const nativeInfo = await getSafeNativeDetectorAndFormats();
    if (nativeInfo && nativeInfo.html5Formats.length >= 3) {
      try {
        return new Html5Qrcode(elementId, {
          verbose: false,
          formatsToSupport: nativeInfo.html5Formats,
          useBarCodeDetectorIfSupported: true,
        });
      } catch {
        // Fall through to pure ZXing decoder
      }
    }
  }

  return new Html5Qrcode(elementId, {
    verbose: false,
    formatsToSupport: SUPPORTED_SCAN_FORMATS,
    useBarCodeDetectorIfSupported: false,
  });
}

function canvasToPngFile(canvas: HTMLCanvasElement, name = 'scan.png'): Promise<File> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('Falha ao capturar quadro da câmera.'));
          return;
        }
        resolve(new File([blob], name, { type: 'image/png' }));
      },
      'image/png',
      1
    );
  });
}

function renderNormalizedCanvas(
  source: HTMLVideoElement,
  srcW: number,
  srcH: number,
  options: {
    rotateDeg?: 0 | 90 | 180 | 270;
    highContrast?: boolean;
    cropMiddleBand?: boolean;
    targetMaxDim?: number;
    quietPadding?: number;
  }
): HTMLCanvasElement {
  const {
    rotateDeg = 0,
    highContrast = false,
    cropMiddleBand = false,
    targetMaxDim = 1280,
    quietPadding = 28,
  } = options;

  let sy = 0;
  const sw = srcW;
  let sh = srcH;

  if (cropMiddleBand && srcH > 120) {
    sy = Math.floor(srcH * 0.25);
    sh = Math.floor(srcH * 0.5);
  }

  const maxSide = Math.max(sw, sh);
  let scale = 1;
  if (maxSide > targetMaxDim) {
    scale = targetMaxDim / maxSide;
  } else if (maxSide < 460) {
    scale = Math.min(2.5, 640 / Math.max(1, maxSide));
  }

  const drawW = Math.max(1, Math.round(sw * scale));
  const drawH = Math.max(1, Math.round(sh * scale));
  const rotatedSwap = rotateDeg === 90 || rotateDeg === 270;

  const canvas = document.createElement('canvas');
  canvas.width = (rotatedSwap ? drawH : drawW) + quietPadding * 2;
  canvas.height = (rotatedSwap ? drawW : drawH) + quietPadding * 2;

  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return canvas;

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  ctx.save();
  ctx.translate(canvas.width / 2, canvas.height / 2);
  if (rotateDeg !== 0) {
    ctx.rotate((rotateDeg * Math.PI) / 180);
  }
  ctx.drawImage(source, 0, sy, sw, sh, -drawW / 2, -drawH / 2, drawW, drawH);
  ctx.restore();

  if (highContrast) {
    const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const d = imgData.data;
    let sum = 0;
    const pixelCount = d.length / 4;
    for (let i = 0; i < d.length; i += 4) {
      sum += 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    }
    const threshold = Math.min(185, Math.max(90, sum / Math.max(1, pixelCount) - 8));
    for (let i = 0; i < d.length; i += 4) {
      const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      const v = lum < threshold ? 0 : 255;
      d[i] = v;
      d[i + 1] = v;
      d[i + 2] = v;
      d[i + 3] = 255;
    }
    ctx.putImageData(imgData, 0, 0);
  }

  return canvas;
}

async function tryDecodeCanvas(
  canvas: HTMLCanvasElement,
  fileReaderId: string,
  nativeDetector: BarcodeDetectorLike | null
): Promise<string | null> {
  if (nativeDetector) {
    try {
      const results = await nativeDetector.detect(canvas);
      const raw = results.find((r) => Boolean(r.rawValue?.trim()))?.rawValue?.trim();
      if (raw) return raw;
    } catch {
      // Fallback to ZXing
    }
  }

  let instance: Html5Qrcode | null = null;
  try {
    instance = new Html5Qrcode(fileReaderId, {
      verbose: false,
      formatsToSupport: SUPPORTED_SCAN_FORMATS,
      useBarCodeDetectorIfSupported: false,
    });
    const file = await canvasToPngFile(canvas);
    const res = await instance.scanFileV2(file, false);
    const text = res?.decodedText?.trim();
    return text || null;
  } catch {
    return null;
  } finally {
    try {
      instance?.clear();
    } catch {
      // Ignore cleanup errors
    }
  }
}

export async function decodeCodeFromVideoElement(
  video: HTMLVideoElement,
  fileReaderId: string
): Promise<string> {
  const w = video.videoWidth;
  const h = video.videoHeight;
  if (!w || !h) {
    throw new Error('A câmera ainda não enviou imagem para leitura.');
  }

  const nativeInfo = await getSafeNativeDetectorAndFormats();
  const nativeDetector = nativeInfo?.detector ?? null;

  // Fast direct native detect directly on live video frame if supported
  if (nativeDetector) {
    try {
      const directResults = await nativeDetector.detect(video);
      const directRaw = directResults.find((r) => Boolean(r.rawValue?.trim()))?.rawValue?.trim();
      if (directRaw) return directRaw;
    } catch {
      // Proceed to multi-pass normalized canvas decoding
    }
  }

  const passes: Array<Parameters<typeof renderNormalizedCanvas>[3]> = [
    { rotateDeg: 0, quietPadding: 28 },
    { rotateDeg: 0, highContrast: true, quietPadding: 28 },
    { rotateDeg: 0, cropMiddleBand: true, quietPadding: 28 },
    { rotateDeg: 90, quietPadding: 28 },
    { rotateDeg: 270, quietPadding: 28 },
  ];

  for (const pass of passes) {
    const canvas = renderNormalizedCanvas(video, w, h, pass);
    const decoded = await tryDecodeCanvas(canvas, fileReaderId, nativeDetector);
    if (decoded) return decoded;
  }

  throw new Error('Código não detectado neste quadro. Aproxime ou centralize o código.');
}

export async function detectLiveVideoFrameFast(
  video: HTMLVideoElement,
  fileReaderId: string
): Promise<string | null> {
  const w = video.videoWidth;
  const h = video.videoHeight;
  if (!w || !h) return null;

  const nativeInfo = await getSafeNativeDetectorAndFormats();
  if (nativeInfo?.detector) {
    try {
      const res = await nativeInfo.detector.detect(video);
      const hit = res.find((r) => Boolean(r.rawValue?.trim()))?.rawValue?.trim();
      if (hit) return hit;
    } catch {
      // ignore
    }
  }

  // Fallback high-contrast middle strip for tricky 1D barcodes (EAN-13 / CODE-128)
  const canvas = renderNormalizedCanvas(video, w, h, {
    rotateDeg: 0,
    highContrast: true,
    cropMiddleBand: true,
    quietPadding: 28,
  });
  return tryDecodeCanvas(canvas, fileReaderId, nativeInfo?.detector ?? null);
}
