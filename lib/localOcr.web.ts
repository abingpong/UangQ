import { CaptureCancelledError } from './capture';
import type { ReceiptImage } from './capture';

export const LOCAL_OCR_SUPPORTED = true;

const OCR_MAX_EDGE = 1600;

let workerPromise: Promise<import('tesseract.js').Worker> | null = null;
let activeProgress: ((progress: number) => void) | null = null;

function throwIfAborted(signal?: AbortSignal) {
  if (signal?.aborted) throw new CaptureCancelledError();
}

function loadWebImage(uri: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (/^https?:/i.test(uri)) img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Foto nota tidak bisa dimuat.'));
    img.src = uri;
  });
}

function clampByte(n: number): number {
  return n < 0 ? 0 : n > 255 ? 255 : Math.round(n);
}

async function preprocessReceiptCanvas(asset: ReceiptImage): Promise<Blob | HTMLCanvasElement> {
  const img = await loadWebImage(asset.uri);
  const srcW = img.naturalWidth || asset.width || OCR_MAX_EDGE;
  const srcH = img.naturalHeight || asset.height || OCR_MAX_EDGE;
  const scale = Math.min(1, OCR_MAX_EDGE / Math.max(srcW, srcH));
  const drawW = Math.max(1, Math.round(srcW * scale));
  const drawH = Math.max(1, Math.round(srcH * scale));
  const rotation = asset.rotation ?? 0;
  const isQuarterTurn = rotation === 90 || rotation === 270;
  const width = isQuarterTurn ? drawH : drawW;
  const height = isQuarterTurn ? drawW : drawH;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas tidak tersedia di browser.');

  if (rotation) {
    ctx.translate(width / 2, height / 2);
    ctx.rotate((rotation * Math.PI) / 180);
    ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  } else {
    ctx.drawImage(img, 0, 0, drawW, drawH);
  }

  try {
    const imgData = ctx.getImageData(0, 0, width, height);
    const data = imgData.data;
    const contrast = 1.28;
    for (let i = 0; i < data.length; i += 4) {
      const gray = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      const enhanced = clampByte(128 + (gray - 128) * contrast);
      data[i] = enhanced;
      data[i + 1] = enhanced;
      data[i + 2] = enhanced;
    }
    ctx.putImageData(imgData, 0, 0);
  } catch {
    // Skip pixel enhancement if image is tainted; Tesseract can still read the drawn canvas.
  }

  const blob = await new Promise<Blob | null>((resolve) => {
    if (typeof canvas.toBlob !== 'function') return resolve(null);
    canvas.toBlob((result) => resolve(result), 'image/png');
  });
  return blob ?? canvas;
}

async function getOcrWorker(): Promise<import('tesseract.js').Worker> {
  if (!workerPromise) {
    workerPromise = import('tesseract.js')
      .then(({ createWorker }) =>
        createWorker(['ind', 'eng'], undefined, {
          logger: (msg) => {
            if (!activeProgress) return;
            if (typeof msg.progress === 'number') {
              const pct = Math.max(0, Math.min(100, Math.round(msg.progress * 100)));
              if (msg.status === 'recognizing text') {
                activeProgress(pct);
              } else if (msg.status?.includes('loading') || msg.status?.includes('initializing')) {
                activeProgress(Math.min(25, Math.round(pct * 0.25)));
              }
            }
          },
        }),
      )
      .catch((error) => {
        workerPromise = null;
        throw error;
      });
  }
  return workerPromise;
}

export async function recognizeReceiptLocally(
  asset: ReceiptImage,
  options?: { onProgress?: (progress: number) => void; signal?: AbortSignal },
): Promise<string | null> {
  throwIfAborted(options?.signal);
  activeProgress = options?.onProgress ?? null;
  try {
    options?.onProgress?.(5);
    const prepared = await preprocessReceiptCanvas(asset);
    throwIfAborted(options?.signal);
    const worker = await getOcrWorker();
    throwIfAborted(options?.signal);
    const result = await worker.recognize(prepared);
    throwIfAborted(options?.signal);
    return result?.data?.text ?? '';
  } finally {
    if (activeProgress === (options?.onProgress ?? null)) {
      activeProgress = null;
    }
  }
}
