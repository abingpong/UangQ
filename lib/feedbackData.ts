import {
  Timestamp,
  collection,
  doc,
  getDocs,
  limit as take,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import { requireDb } from './firebase';
import type { FeedbackKind } from './feedbackValidation';

export interface FeedbackMeta {
  platform: string;
  appVersion: string;
  themeMode: string;
  themeStyle: string;
  language: string;
}

export interface FeedbackItem {
  id: string;
  kind: FeedbackKind;
  title: string | null;
  message: string;
  rating: number | null;
  area: string | null;
  status: string;
  createdAt: string | null;
}

export interface SubmitFeedbackInput {
  id: string;
  kind: FeedbackKind;
  title: string | null;
  message: string;
  rating: number | null;
  area: string | null;
  contactEmail: string | null;
  meta: FeedbackMeta;
}

const feedbackCollection = (uid: string) => collection(requireDb(), 'users', uid, 'feedback');
const iso = (value: unknown) => (value instanceof Timestamp ? value.toDate().toISOString() : null);

export async function submitFeedback(uid: string, input: SubmitFeedbackInput) {
  const ref = doc(feedbackCollection(uid), input.id);
  await setDoc(ref, {
    kind: input.kind,
    title: input.title,
    message: input.message,
    rating: input.rating,
    area: input.area,
    contactEmail: input.contactEmail,
    meta: {
      platform: input.meta.platform.slice(0, 32),
      appVersion: input.meta.appVersion.slice(0, 32),
      themeMode: input.meta.themeMode.slice(0, 32),
      themeStyle: input.meta.themeStyle.slice(0, 32),
      language: input.meta.language.slice(0, 32),
    },
    status: 'open',
    createdAt: serverTimestamp(),
  });
}

export async function fetchMyFeedback(uid: string, count = 15): Promise<FeedbackItem[]> {
  const snapshot = await getDocs(query(feedbackCollection(uid), orderBy('createdAt', 'desc'), take(count)));
  return snapshot.docs.map((item) => {
    const data = item.data();
    const kind: FeedbackKind = data.kind === 'bug' || data.kind === 'other' ? data.kind : 'suggestion';
    return {
      id: item.id,
      kind,
      title: typeof data.title === 'string' && data.title ? data.title : null,
      message: typeof data.message === 'string' ? data.message : '',
      rating: typeof data.rating === 'number' && Number.isInteger(data.rating) ? data.rating : null,
      area: typeof data.area === 'string' && data.area ? data.area : null,
      status: typeof data.status === 'string' && data.status ? data.status : 'open',
      createdAt: iso(data.createdAt),
    };
  });
}
