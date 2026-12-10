import { useState } from 'react';
import { Download, ExternalLink, QrCode } from 'lucide-react';
import { APK_DOWNLOAD_URL, APK_FILE_NAME, APK_VERSION_LABEL, APP_WEB_URL } from '../config/appLinks';
import { SparkBurst } from './DoodleAccents';
import { PremiumHeroPhone } from './phone/PremiumHeroPhone';
import { QrDownloadModal } from './QrDownloadModal';

const RIBBON_HIGHLIGHTS = [
  { title: 'Suara & Struk', desc: 'Catat transaksi dalam hitungan detik' },
  { title: 'Multi-Dompet', desc: 'Tunai, rekening bank & e-wallet' },
  { title: 'Android & iOS', desc: 'APK langsung & Web/PWA Safari' },
  { title: 'Update In-App', desc: 'Perbarui langsung tanpa unduh ulang' },
];

export function Hero() {
  const [qrOpen, setQrOpen] = useState(false);

  return (
    <section className="overflow-hidden bg-gradient-to-b from-white via-[#faf9ff] to-[var(--bg-ground)]">
      <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 pt-12 pb-14 sm:px-6 sm:pt-16 sm:pb-16 lg:grid-cols-12 lg:gap-8">
        <div className="max-w-xl lg:col-span-6">
          <div className="relative inline-block">
            <h1 className="text-4xl leading-[1.08] font-extrabold tracking-[-0.03em] text-balance text-[var(--text-primary)] sm:text-[3.35rem]">
              Catat keuangan harian{' '}
              <span className="text-[var(--brand-primary)]">tanpa ribet</span> mengetik.
            </h1>
            <SparkBurst className="pointer-events-none absolute -top-5 -right-2 h-7 w-7 text-[var(--brand-primary)] sm:-right-7" />
          </div>

          <p className="mt-5 max-w-[50ch] text-base leading-relaxed text-[var(--text-secondary)] sm:text-lg">
            Ucapkan pengeluaran atau foto struk belanja, lalu pantau saldo tunai, rekening bank,
            dan e-wallet dalam satu layar yang rapi.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-3.5">
            <a
              href={APK_DOWNLOAD_URL}
              download={APK_FILE_NAME}
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full bg-[var(--brand-primary)] px-6 py-3 text-sm font-bold text-white shadow-[0_12px_26px_-10px_rgba(91,71,224,0.5)] transition-all duration-200 hover:-translate-y-0.5 hover:bg-[var(--brand-primary-hover)]"
            >
              <Download className="h-4 w-4" strokeWidth={1.75} />
              Unduh APK Android ({APK_VERSION_LABEL})
            </a>

            <a
              href={APP_WEB_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full border border-[#d6d4ea] bg-white px-6 py-3 text-sm font-bold text-[var(--text-primary)] transition-all duration-200 hover:-translate-y-0.5 hover:border-[var(--brand-primary)] hover:text-[var(--brand-primary)]"
            >
              Buka di iPhone / Web
              <ExternalLink className="h-4 w-4" strokeWidth={1.75} />
            </a>

            <button
              type="button"
              onClick={() => setQrOpen(true)}
              className="hidden min-h-[48px] items-center justify-center gap-2 rounded-full border border-[#d6d1fb] bg-[var(--brand-soft)] px-5 py-3 text-sm font-bold text-[var(--brand-primary)] transition-colors hover:bg-[#e1dbfc] md:inline-flex"
            >
              <QrCode className="h-4 w-4" strokeWidth={1.85} />
              Scan QR di HP
            </button>
          </div>
        </div>

        <div className="lg:col-span-6">
          <PremiumHeroPhone />
        </div>
      </div>

      {/* Dominant Purple Ribbon Bar */}
      <div className="relative z-10 bg-[var(--brand-primary)] text-white">
        <div className="mx-auto grid max-w-6xl grid-cols-2 gap-6 px-4 py-7 sm:px-6 md:grid-cols-4 md:py-8">
          {RIBBON_HIGHLIGHTS.map((item) => (
            <div key={item.title} className="flex flex-col gap-0.5">
              <span className="text-base font-extrabold tracking-tight sm:text-lg">
                {item.title}
              </span>
              <span className="text-xs leading-snug text-[#e2ddff] sm:text-sm">{item.desc}</span>
            </div>
          ))}
        </div>
      </div>
      <QrDownloadModal open={qrOpen} onClose={() => setQrOpen(false)} />
    </section>
  );
}
