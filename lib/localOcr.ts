import type { ReceiptImage } from './capture';

export const LOCAL_OCR_SUPPORTED = false;

export async function recognizeReceiptLocally(
  _asset: ReceiptImage,
  _options?: { onProgress?: (progress: number) => void; signal?: AbortSignal },
): Promise<string | null> {
  return null;
}
