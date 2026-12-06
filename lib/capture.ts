import { Platform } from 'react-native';
import type { GenerativeModel, ThinkingConfig } from 'firebase/ai';
import { File } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';
import { app } from './firebase';
import { buildPrompt, normalizeDraft, readCaptureRequest } from './draft';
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
const REQUEST_TIMEOUT_MS = 25_000;

/** Shrinks a receipt photo to a readable JPEG so uploads stay small on mobile data. */
export async function receiptPayload(asset: ReceiptImage): Promise<CapturePayload> {
  const { ImageManipulator, SaveFormat } = await import('expo-image-manipulator');
  const context = ImageManipulator.manipulate(asset.uri);
  const longest = Math.max(asset.width, asset.height);
  if (longest > RECEIPT_MAX_EDGE) {
    context.resize(asset.width >= asset.height ? { width: RECEIPT_MAX_EDGE } : { height: RECEIPT_MAX_EDGE });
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

/** Reads a finished expo-audio recording. Web records WebM through MediaRecorder; native records AAC in .m4a. */
export async function voicePayload(uri: string): Promise<CapturePayload> {
  if (Platform.OS === 'web') {
    const blob = await (await fetch(uri)).blob();
    return { mimeType: blob.type || 'audio/webm', data: await blobToBase64(blob) };
  }
  return { mimeType: 'audio/mp4', data: await new File(uri).base64() };
}

const MODEL = process.env.EXPO_PUBLIC_GEMINI_MODEL?.trim() || 'gemini-3.5-flash-lite';

let modelPromise: Promise<GenerativeModel> | null = null;
async function gemini(): Promise<GenerativeModel> {
  if (!app) throw new Error('Firebase belum dikonfigurasi.');
  const firebaseApp = app;
  if (!modelPromise) {
    modelPromise = import('firebase/ai')
      .then(({ GoogleAIBackend, Schema, ThinkingLevel, getAI, getGenerativeModel }) => {
        const thinkingConfig: ThinkingConfig | undefined = /lite/i.test(MODEL)
          ? { thinkingLevel: ThinkingLevel.MINIMAL }
          : /gemini-3/i.test(MODEL)
            ? { thinkingLevel: ThinkingLevel.LOW }
            : undefined;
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
        return getGenerativeModel(
          getAI(firebaseApp, { backend: new GoogleAIBackend() }),
          {
            model: MODEL,
            generationConfig: {
              responseMimeType: 'application/json',
              responseSchema,
              ...(thinkingConfig ? { thinkingConfig } : {}),
            },
          },
          { timeout: REQUEST_TIMEOUT_MS },
        );
      })
      .catch((error) => {
        modelPromise = null;
        throw error;
      });
  }
  return modelPromise;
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

/** Sends the photo or voice note to Gemini through Firebase AI Logic and returns a checked draft. */
export async function requestDraft(
  kind: 'receipt' | 'voice',
  payload: CapturePayload,
  categories: { income: string[]; expense: string[] },
  signal?: AbortSignal,
): Promise<TransactionDraft> {
  if (signal?.aborted) throw new CaptureCancelledError();
  const request = readCaptureRequest({ kind, ...payload, today: localDateKey(new Date()), categories });
  if (typeof request === 'string') throw new Error(request);
  let raw: unknown = null;
  try {
    const aiModel = await gemini();
    const result = await aiModel.generateContent(
      [
        buildPrompt(request),
        { type: 'inlineData', inlineData: { data: request.data, mimeType: request.mimeType } },
      ],
      { signal, timeout: REQUEST_TIMEOUT_MS },
    );
    try {
      raw = JSON.parse(result.response.text());
    } catch {
      raw = null;
    }
  } catch (error) {
    if (signal?.aborted) throw new CaptureCancelledError();
    throw new Error(friendlyError(error));
  }
  return normalizeDraft(raw, request);
}
