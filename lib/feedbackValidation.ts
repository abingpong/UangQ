// Pure validation and normalization helpers for user feedback / bug reports.
// No React Native or Firebase imports, so Node tests can import this directly.

export type FeedbackKind = 'suggestion' | 'bug' | 'other';

export const FEEDBACK_AREAS = ['Beranda', 'Catat', 'Laporan', 'Dompet', 'Alat', 'Akun'] as const;
export type FeedbackArea = (typeof FEEDBACK_AREAS)[number];

export const FEEDBACK_TITLE_MAX = 80;
export const FEEDBACK_MESSAGE_MIN = 8;
export const FEEDBACK_MESSAGE_MAX = 1000;

export function cleanFeedbackInput(value: string, max: number): string {
  return value.replace(/\r\n/g, '\n').replace(/\s+/g, ' ').trim().slice(0, max);
}

export function cleanFeedbackMessage(value: string): string {
  return value.replace(/\r\n/g, '\n').trim().slice(0, FEEDBACK_MESSAGE_MAX);
}

export function validateFeedback(input: {
  kind: FeedbackKind;
  title: string;
  message: string;
  rating: number | null;
}): 'ok' | 'empty_message' | 'short_message' | 'bad_rating' {
  if (input.rating !== null && (!Number.isInteger(input.rating) || input.rating < 1 || input.rating > 5)) {
    return 'bad_rating';
  }
  const body = cleanFeedbackMessage(input.message);
  if (!body) return 'empty_message';
  if (body.length < FEEDBACK_MESSAGE_MIN) return 'short_message';
  return 'ok';
}
