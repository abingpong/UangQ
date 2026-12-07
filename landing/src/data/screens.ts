export type ScreenId = 'voice' | 'receipt' | 'wallets' | 'report';

export interface ScreenItem {
  id: ScreenId;
  pillLabel: string;
  featureTitle: string;
  featureDesc: string;
  accentColor: string;
  screenshotPath: string;
}

export const SCREENS: ScreenItem[] = [
  {
    id: 'voice',
    pillLabel: 'Suara',
    featureTitle: 'Catat dengan Suara',
    featureDesc:
      'Cukup ucapkan pengeluaran seperti "makan siang 25 ribu", lalu nominal, kategori, dan catatan terisi otomatis.',
    accentColor: 'var(--accent-food)',
    screenshotPath: '/screens/voice.png',
  },
  {
    id: 'receipt',
    pillLabel: 'Struk',
    featureTitle: 'Foto & Pindai Struk',
    featureDesc:
      'Foto nota belanja untuk membaca total belanja, tanggal, dan nama toko secara otomatis dengan status Terbaca.',
    accentColor: 'var(--accent-receipt)',
    screenshotPath: '/screens/receipt.png',
  },
  {
    id: 'wallets',
    pillLabel: 'Dompet',
    featureTitle: 'Multi-Dompet Satu Layar',
    featureDesc:
      'Pantau total saldo gabungan sekaligus pisahkan saldo Tunai, rekening bank seperti BCA, dan e-wallet seperti GoPay.',
    accentColor: 'var(--brand-primary)',
    screenshotPath: '/screens/wallets.png',
  },
  {
    id: 'report',
    pillLabel: 'Laporan',
    featureTitle: 'Laporan Bulanan',
    featureDesc:
      'Lihat distribusi pengeluaran bulanan per kategori seperti Makan, Transport, dan Belanja dalam ringkasan yang siap dibagikan.',
    accentColor: 'var(--accent-transport)',
    screenshotPath: '/screens/report.png',
  },
];
