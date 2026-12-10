import { Platform } from 'react-native';
import { GoogleAIBackend, Schema, ThinkingLevel, getAI, getGenerativeModel } from 'firebase/ai';
import type { GenerativeModel, ThinkingConfig } from 'firebase/ai';
import { File } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';
import { app } from './firebase';
import { IMAGE_TYPES, MAX_BASE64_LENGTH, buildPrompt, normalizeDraft, readCaptureRequest } from './draft';
import { localDateKey } from './transactionInput';
import type { TransactionDraft } from './draft';

export type { TransactionDraft };

export interface CapturePayload {
  mimeType: string;
  data: string;
}

export interface ReceiptImage {
  uri: string;
  width: number;
  height: number;
  rotation?: 0 | 90 | 180 | 270;
}

/** Opens the browser image/camera picker synchronously within a tap gesture. */
export async function pickWebReceiptImage(): Promise<ReceiptImage | null> {
  const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.85 });
  const asset = result.assets?.[0];
  if (result.canceled || !asset) return null;
  return { uri: asset.uri, width: asset.width, height: asset.height };
}

export class CaptureCancelledError extends Error {
  constructor() {
    super('Pembacaan dibatalkan.');
    this.name = 'CaptureCancelledError';
  }
}

const RECEIPT_MAX_EDGE = 1280;
const REQUEST_TIMEOUT_MS = 45_000;
const ENV_MODEL = process.env.EXPO_PUBLIC_GEMINI_MODEL?.trim() || '';
const VOICE_MODEL = ENV_MODEL || 'gemini-4-hydrogen';
const RECEIPT_MODEL = ENV_MODEL || 'gemini-3.5-flash-lite';
const FALLBACK_MODEL = 'gemini-4-hydrogen';

function ensureAbortSignalAny() {
  if (typeof AbortSignal === 'undefined') return;
  const ctor = AbortSignal as typeof AbortSignal & { any?: (signals: AbortSignal[]) => AbortSignal };
  if (typeof ctor.any === 'function') return;
  ctor.any = (signals: AbortSignal[]) => {
    const controller = new AbortController();
    for (const signal of signals) {
      if (signal.aborted) {
        controller.abort(signal.reason);
        return controller.signal;
      }
    }
    const onAbort = (event: Event) => {
      const target = event.target as AbortSignal | null;
      controller.abort(target?.reason);
    };
    for (const signal of signals) {
      signal.addEventListener('abort', onAbort, { once: true });
    }
    return controller.signal;
  };
}

function loadWebImage(uri: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (/^https?:/i.test(uri)) img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Foto tidak bisa dimuat.'));
    img.src = uri;
  });
}

function canvasToBlob(canvas: HTMLCanvasElement, mimeType: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => {
    if (typeof canvas.toBlob !== 'function') return resolve(null);
    canvas.toBlob((blob) => resolve(blob), mimeType, quality);
  });
}

async function webReceiptPayload(asset: ReceiptImage): Promise<CapturePayload> {
  try {
    const img = await loadWebImage(asset.uri);
    const srcW = img.naturalWidth || asset.width || RECEIPT_MAX_EDGE;
    const srcH = img.naturalHeight || asset.height || RECEIPT_MAX_EDGE;
    const scale = Math.min(1, RECEIPT_MAX_EDGE / Math.max(srcW, srcH));
    const drawW = Math.max(1, Math.round(srcW * scale));
    const drawH = Math.max(1, Math.round(srcH * scale));
    const rotation = asset.rotation ?? 0;
    const isQuarterTurn = rotation === 90 || rotation === 270;
    const canvas = document.createElement('canvas');
    canvas.width = isQuarterTurn ? drawH : drawW;
    canvas.height = isQuarterTurn ? drawW : drawH;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas tidak tersedia.');
    if (rotation) {
      ctx.translate(canvas.width / 2, canvas.height / 2);
      ctx.rotate((rotation * Math.PI) / 180);
      ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
    } else {
      ctx.drawImage(img, 0, 0, drawW, drawH);
    }
    const blob = await canvasToBlob(canvas, 'image/jpeg', 0.72);
    if (blob) {
      const data = await blobToBase64(blob);
      if (data && data.length <= MAX_BASE64_LENGTH) {
        return { mimeType: 'image/jpeg', data };
      }
    }
    const dataUrl = canvas.toDataURL('image/jpeg', 0.72);
    const data = dataUrl.replace(/^data:[^,]*,/, '');
    if (data && data.length <= MAX_BASE64_LENGTH) {
      return { mimeType: 'image/jpeg', data };
    }
  } catch {
    // Fall back to direct blob upload when canvas resize is unavailable.
  }
  const blob = await (await fetch(asset.uri)).blob();
  const mimeType = (blob.type || 'image/jpeg').split(';')[0].trim().toLowerCase();
  const data = await blobToBase64(blob);
  if (!IMAGE_TYPES.includes(mimeType) || !data || data.length > MAX_BASE64_LENGTH) {
    throw new Error('Foto tidak bisa dibaca.');
  }
  return { mimeType, data };
}

/** Shrinks a receipt photo to a readable JPEG so uploads stay small on mobile data. */
export async function receiptPayload(asset: ReceiptImage): Promise<CapturePayload> {
  if (Platform.OS === 'web') return webReceiptPayload(asset);
  const { ImageManipulator, SaveFormat } = await import('expo-image-manipulator');
  const context = ImageManipulator.manipulate(asset.uri);
  const rotation = asset.rotation ?? 0;
  if (rotation) {
    context.rotate(rotation);
  }
  const longest = Math.max(asset.width, asset.height);
  if (longest > RECEIPT_MAX_EDGE) {
    const isQuarterTurn = rotation === 90 || rotation === 270;
    const targetByWidth = isQuarterTurn ? asset.height >= asset.width : asset.width >= asset.height;
    context.resize(targetByWidth ? { width: RECEIPT_MAX_EDGE } : { height: RECEIPT_MAX_EDGE });
  }
  const image = await context.renderAsync();
  const result = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.72, base64: true });
  if (!result.base64) throw new Error('Foto tidak bisa dibaca.');
  return { mimeType: 'image/jpeg', data: result.base64 };
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).replace(/^data:[^,]*,/, ''));
    reader.onerror = () => reject(reader.error ?? new Error('Rekaman tidak bisa dibaca.'));
    reader.readAsDataURL(blob);
  });
}

function fallbackAudioMime(): string {
  if (typeof MediaRecorder !== 'undefined' && !MediaRecorder.isTypeSupported('audio/webm')) {
    return 'audio/mp4';
  }
  return 'audio/webm';
}

/** Reads a finished expo-audio recording. Web records WebM/MP4 through MediaRecorder; native records AAC in .m4a. */
export async function voicePayload(uri: string): Promise<CapturePayload> {
  if (Platform.OS === 'web') {
    const blob = await (await fetch(uri)).blob();
    if (!blob.size) throw new Error('Rekaman kosong. Coba bicara lebih dekat ke mikrofon.');
    const mimeType = blob.type?.trim() || fallbackAudioMime();
    return { mimeType, data: await blobToBase64(blob) };
  }
  const data = await new File(uri).base64();
  if (!data) throw new Error('Rekaman kosong. Coba bicara lebih dekat ke mikrofon.');
  return { mimeType: 'audio/mp4', data };
}

function thinkingConfigFor(modelName: string, kind: 'receipt' | 'voice'): ThinkingConfig | undefined {
  if (/lite/i.test(modelName)) return { thinkingLevel: ThinkingLevel.MINIMAL };
  if (/gemini-4/i.test(modelName)) return kind === 'voice' ? { thinkingLevel: ThinkingLevel.LOW } : undefined;
  if (/gemini-3/i.test(modelName)) return { thinkingLevel: ThinkingLevel.LOW };
  return undefined;
}

const modelCache = new Map<string, GenerativeModel>();
const responseSchema = Schema.object({
  properties: {
    type: Schema.enumString({ enum: ['income', 'expense'] }),
    amount: Schema.integer({ nullable: true }),
    date: Schema.string({ nullable: true }),
    merchant: Schema.string({ nullable: true }),
    note: Schema.string(),
    category: Schema.string({ nullable: true }),
    transcript: Schema.string({ nullable: true }),
    confidence: Schema.enumString({ enum: ['high', 'medium', 'low'] }),
  },
  optionalProperties: ['date', 'merchant', 'category', 'transcript'],
});

function getModel(modelName: string, kind: 'receipt' | 'voice'): GenerativeModel {
  ensureAbortSignalAny();
  if (!app) throw new Error('Firebase belum dikonfigurasi.');
  const key = `${modelName}:${kind}`;
  const cached = modelCache.get(key);
  if (cached) return cached;
  const thinkingConfig = thinkingConfigFor(modelName, kind);
  const model = getGenerativeModel(
    getAI(app, { backend: new GoogleAIBackend() }),
    {
      model: modelName,
      generationConfig: {
        responseMimeType: 'application/json',
        responseSchema,
        ...(thinkingConfig ? { thinkingConfig } : {}),
      },
    },
    { timeout: REQUEST_TIMEOUT_MS },
  );
  modelCache.set(key, model);
  return model;
}

function isRetryableError(error: unknown): boolean {
  const text = error instanceof Error ? `${error.name} ${error.message}` : String(error);
  if (/app.?check|appcheck|403|permission|not.?enabled|api.?key|has not been used/i.test(text)) return false;
  return /timeout|timed.?out|abort|404|not.?found|no longer available|429|quota|resource.?exhausted|500|502|503|504|unavailable|internal/i.test(text);
}

function friendlyError(error: unknown) {
  const text = error instanceof Error ? `${error.name} ${error.message}` : String(error);
  if (/app.?check|appcheck/i.test(text)) return 'Fitur baca AI ditolak App Check. Lihat panduan pengaturan Firebase AI Logic.';
  if (/timeout|timed.?out|abort/i.test(text)) return 'Waktu baca terlalu lama. Periksa koneksi lalu coba lagi, atau tulis kalimatnya.';
  if (/404|not.?found|no longer available/i.test(text)) return 'Model AI sedang tidak tersedia. Coba lagi nanti atau tulis kalimatnya.';
  if (/429|quota|resource.?exhausted/i.test(text)) return 'Batas pemakaian AI tercapai. Coba lagi sebentar lagi, atau tulis kalimatnya.';
  if (/403|permission|not.?enabled|api.?key|has not been used/i.test(text)) return 'Fitur baca struk dan suara belum diaktifkan di Firebase (AI Logic).';
  if (/fetch|network|offline|failed to fetch/i.test(text)) return 'Tidak bisa terhubung ke server. Periksa koneksi lalu coba lagi.';
  return 'AI belum bisa membaca file ini. Coba lagi atau isi manual.';
}

  async function runModelWithFallback(
    primaryModel: string,
    kind: 'receipt' | 'voice',
    parts: Array<string | { type: 'inlineData'; inlineData: { data: string; mimeType: string } }>,
    signal?: AbortSignal,
  ): Promise<unknown> {
    const run = async (modelName: string): Promise<unknown> => {
      const aiModel = getModel(modelName, kind);
      const result = await aiModel.generateContent(parts, { signal, timeout: REQUEST_TIMEOUT_MS });
      try {
        return JSON.parse(result.response.text());
      } catch {
        return null;
      }
    };

    try {
      return await run(primaryModel);
    } catch (error) {
      if (signal?.aborted) throw new CaptureCancelledError();
      if (primaryModel !== FALLBACK_MODEL && isRetryableError(error)) {
        console.warn('[UangQ capture] primary model failed, retrying fallback:', error);
        try {
          return await run(FALLBACK_MODEL);
        } catch (fallbackError) {
          if (signal?.aborted) throw new CaptureCancelledError();
          console.warn('[UangQ capture]', fallbackError);
          throw new Error(friendlyError(fallbackError));
        }
      }
      console.warn('[UangQ capture]', error);
      throw new Error(friendlyError(error));
    }
  }

/** Sends the photo or voice note to Gemini through Firebase AI Logic and returns a checked draft. */
export async function requestDraft(
  kind: 'receipt' | 'voice',
  payload: CapturePayload,
  categories: { income: string[]; expense: string[] },
  signal?: AbortSignal,
): Promise<TransactionDraft> {
  ensureAbortSignalAny();
  if (signal?.aborted) throw new CaptureCancelledError();
  const request = readCaptureRequest({ kind, ...payload, today: localDateKey(new Date()), categories });
  if (typeof request === 'string') throw new Error(request);

  const prompt = buildPrompt(request);
  const mediaPart = { type: 'inlineData' as const, inlineData: { data: request.data, mimeType: request.mimeType } };
  const primaryModel = kind === 'voice' ? VOICE_MODEL : RECEIPT_MODEL;
  const raw = await runModelWithFallback(primaryModel, kind, [prompt, mediaPart], signal);
  return { ...normalizeDraft(raw, request), source: 'ai' };
}

/** Parses an Indonesian transaction phrase with Gemini when on-device parsing cannot extract details confidently. */
export async function requestTextDraft(
  phrase: string,
  categories: { income: string[]; expense: string[] },
  signal?: AbortSignal,
): Promise<TransactionDraft> {
  ensureAbortSignalAny();
  if (signal?.aborted) throw new CaptureCancelledError();
  const cleanPhrase = phrase.replace(/\s+/g, ' ').trim().slice(0, 300);
  const today = localDateKey(new Date());
  const request = { kind: 'voice' as const, today, categories };
  const prompt = buildPrompt(request);
  const raw = await runModelWithFallback(VOICE_MODEL, 'voice', [prompt, `Kalimat pengguna: ${cleanPhrase}`], signal);
  const normalized = normalizeDraft(raw, request);
  return {
    ...normalized,
    transcript: normalized.transcript || cleanPhrase || null,
    source: 'ai',
  };
}
