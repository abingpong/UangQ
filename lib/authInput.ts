export const normalizeEmail = (email: string) => email.trim().toLowerCase();

export const isValidEmail = (email: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

export const MIN_PASSWORD_LENGTH = 6;

const authMessages: Record<string, string> = {
  'auth/invalid-credential': 'Email atau kata sandi salah.',
  'auth/wrong-password': 'Email atau kata sandi salah.',
  'auth/user-not-found': 'Email atau kata sandi salah.',
  'auth/invalid-email': 'Format email belum benar.',
  'auth/user-disabled': 'Akun ini dinonaktifkan. Hubungi pengelola UangQ.',
  'auth/email-already-in-use': 'Email ini sudah terdaftar. Masuk saja, atau pakai email lain.',
  'auth/weak-password': 'Kata sandi terlalu lemah. Gunakan minimal 6 karakter.',
  'auth/too-many-requests': 'Terlalu banyak percobaan. Tunggu beberapa menit lalu coba lagi.',
  'auth/network-request-failed': 'Tidak ada koneksi internet. Periksa jaringan lalu coba lagi.',
  'auth/operation-not-allowed': 'Metode masuk ini belum diaktifkan di Firebase Console.',
  'auth/popup-closed-by-user': 'Jendela Google ditutup sebelum selesai.',
  'auth/cancelled-popup-request': 'Jendela Google ditutup sebelum selesai.',
  'auth/popup-blocked': 'Browser memblokir jendela Google. Izinkan pop-up lalu coba lagi.',
  'auth/unauthorized-domain': 'Alamat ini belum diizinkan untuk masuk dengan Google di Firebase Console.',
  'auth/requires-recent-login': 'Demi keamanan, keluar lalu masuk lagi sebelum mengubah kata sandi.',
};

/** Indonesian message for a Firebase Auth error, with a fallback for anything unmapped. */
export function authErrorMessage(error: unknown, fallback: string): string {
  const code = typeof error === 'object' && error && 'code' in error ? String((error as { code: unknown }).code) : '';
  return authMessages[code] ?? fallback;
}
