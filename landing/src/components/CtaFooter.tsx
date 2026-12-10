import { useState } from 'react';
import { ChevronRight, Download, ExternalLink, QrCode } from 'lucide-react';
import { APK_DOWNLOAD_URL, APK_FILE_NAME, APK_VERSION_LABEL, APP_WEB_URL } from '../config/appLinks';
import { useInView } from '../hooks/useInView';
import { SparkBurst } from './DoodleAccents';
import { LogoMark } from './Logo';
import { QrDownloadModal } from './QrDownloadModal';

const FAQS = [
  {
    q: 'Bagaimana cara memasang UangQ di Android?',
    a: 'Klik tombol Unduh APK Android di halaman ini untuk mengunduh file langsung ke ponsel Anda, lalu buka file tersebut dan izinkan pemasangan aplikasi.',
  },
  {
    q: 'Apakah UangQ bisa dipakai di iPhone (iOS)?',
    a: 'Bisa. Buka uangq-bqz8b.firebaseapp.com di Safari iPhone, ketuk ikon Bagikan, lalu pilih Tambah ke Layar Utama agar tampil layar penuh layaknya aplikasi.',
  },
  {
    q: 'Apakah harus unduh ulang APK tiap kali ada pembaruan?',
    a: 'Tidak perlu. Setelah APK terbaru terpasang, pembaruan tampilan dan fitur bisa langsung diterapkan dari menu Pengaturan → Cek pembaruan aplikasi di dalam UangQ.',
  },
  {
    q: 'Bagaimana keamanan catatan keuangan saya?',
    a: 'Data akun Anda dilindungi aturan akses khusus pemilik akun di Firebase, dan Anda bisa mengaktifkan kunci PIN 6 angka plus sidik jari atau Face ID di perangkat.',
  },
];

export function CtaFooter() {
  const [openIdx, setOpenIdx] = useState<number>(0);
  const [qrOpen, setQrOpen] = useState(false);
  const faqReveal = useInView();
  const year = new Date().getFullYear();

  return (
    <footer>
      {/* FAQ Section */}
      <section id="faq" className="scroll-mt-16 border-t border-[var(--border-subtle)] bg-white py-16 sm:py-24">
        <div
          ref={faqReveal.ref}
          className={`reveal mx-auto grid max-w-6xl gap-10 px-4 sm:px-6 lg:grid-cols-12 ${
            faqReveal.visible ? 'reveal-visible' : ''
          }`}
        >
          <div className="lg:col-span-5">
            <div className="relative inline-block">
              <h2 className="text-3xl font-extrabold tracking-[-0.025em] text-balance text-[var(--text-primary)] sm:text-4xl">
                Ada Pertanyaan Tentang UangQ?
              </h2>
              <SparkBurst className="pointer-events-none absolute -top-4 right-1 h-6 w-6 text-[var(--brand-primary)] sm:-right-6" />
            </div>
            <p className="mt-3 max-w-[42ch] text-sm leading-relaxed text-[var(--text-secondary)] sm:text-base">
              Ringkasan cepat cara pasang di Android, iPhone (PWA), dan pembaruan aplikasi tanpa
              ribet.
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-3">
              <a
                href={APK_DOWNLOAD_URL}
                download={APK_FILE_NAME}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full bg-[var(--brand-primary)] px-5 py-2.5 text-sm font-bold text-white transition-all duration-200 hover:-translate-y-0.5 hover:bg-[var(--brand-primary-hover)]"
              >
                <Download className="h-4 w-4" strokeWidth={1.75} />
                Unduh APK ({APK_VERSION_LABEL})
              </a>
              <a
                href={APP_WEB_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full border border-[#d6d1fb] bg-[var(--brand-soft)] px-5 py-2.5 text-sm font-bold text-[var(--brand-primary)] transition-colors hover:bg-[#e1dbfc]"
              >
                Buka Versi Web
                <ExternalLink className="h-4 w-4" strokeWidth={1.75} />
              </a>
              <button
                type="button"
                onClick={() => setQrOpen(true)}
                className="hidden min-h-[44px] items-center justify-center gap-2 rounded-full border border-[var(--border-subtle)] bg-white px-5 py-2.5 text-sm font-bold text-[var(--text-primary)] transition-colors hover:border-[var(--brand-primary)] hover:text-[var(--brand-primary)] md:inline-flex"
              >
                <QrCode className="h-4 w-4" strokeWidth={1.85} />
                Scan QR di HP
              </button>
            </div>
          </div>

          <div className="divide-y divide-[var(--border-subtle)] border-t border-b border-[var(--border-subtle)] lg:col-span-7">
            {FAQS.map((item, idx) => {
              const isOpen = openIdx === idx;
              return (
                <div key={item.q}>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenIdx(isOpen ? -1 : idx)}
                    className="flex w-full cursor-pointer items-center justify-between gap-4 py-5 text-left transition-colors hover:text-[var(--brand-primary)]"
                  >
                    <span className="text-sm font-bold text-[var(--text-primary)] sm:text-base">
                      {item.q}
                    </span>
                    <ChevronRight
                      className={`h-4 w-4 shrink-0 text-[var(--brand-primary)] transition-transform duration-300 ease-out ${
                        isOpen ? 'rotate-90' : ''
                      }`}
                      strokeWidth={2}
                    />
                  </button>
                  <div
                    className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out ${
                      isOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
                    }`}
                  >
                    <div className="overflow-hidden">
                      <p className="pb-5 text-sm leading-relaxed text-[var(--text-secondary)]">
                        {item.a}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Dominant Purple Footer */}
      <div id="unduh" className="scroll-mt-16 bg-[var(--brand-primary)] text-white">
        <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
          <div className="grid gap-8 md:grid-cols-12">
            <div className="md:col-span-5">
              <div className="flex items-center gap-2.5">
                <LogoMark size={34} color="#ffffff" ground="#5b47e0" coinInk="#5b47e0" />
                <span className="text-xl font-extrabold tracking-tight">UangQ</span>
              </div>
              <p className="mt-3 max-w-sm text-sm leading-relaxed text-[#e2ddff]">
                Catat pemasukan dan pengeluaran harian dalam Rupiah lewat suara atau foto struk,
                serta jaga saldo semua dompet tetap akurat.
              </p>
            </div>

            <div className="md:col-span-3">
              <h3 className="text-xs font-bold tracking-wider text-[#d4cdff] uppercase">Navigasi</h3>
              <ul className="mt-3 space-y-2.5 text-sm font-medium text-[#f2efff]">
                <li>
                  <a href="#fitur" className="transition-colors hover:text-white hover:underline">
                    Fitur Inti
                  </a>
                </li>
                <li>
                  <a href="#demo" className="transition-colors hover:text-white hover:underline">
                    Coba Demo
                  </a>
                </li>
                <li>
                  <a href="#tampilan" className="transition-colors hover:text-white hover:underline">
                    Tampilan Layar
                  </a>
                </li>
                <li>
                  <a href="#faq" className="transition-colors hover:text-white hover:underline">
                    Pertanyaan Umum
                  </a>
                </li>
              </ul>
            </div>

            <div className="md:col-span-4">
              <h3 className="text-xs font-bold tracking-wider text-[#d4cdff] uppercase">
                Pasang &amp; Akses
              </h3>
              <div className="mt-3 flex flex-col gap-2.5">
                <a
                  href={APK_DOWNLOAD_URL}
                  download={APK_FILE_NAME}
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full bg-white px-5 py-2 text-sm font-bold text-[var(--brand-primary)] transition-colors hover:bg-[#f2efff]"
                >
                  <Download className="h-4 w-4" strokeWidth={1.75} />
                  Unduh APK Android ({APK_VERSION_LABEL})
                </a>
                <a
                  href={APP_WEB_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full border border-white/35 bg-white/10 px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-white/20"
                >
                  Buka UangQ Web / iPhone PWA
                  <ExternalLink className="h-4 w-4" strokeWidth={1.75} />
                </a>
              </div>
            </div>
          </div>

          <div className="mt-10 flex flex-col items-start justify-between gap-3 border-t border-white/20 pt-6 text-xs text-[#ddd8ff] sm:flex-row sm:items-center">
            <span>© {year} UangQ. Seluruh hak cipta dilindungi.</span>
            <a
              href={APP_WEB_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-white hover:underline"
            >
              uangq-bqz8b.firebaseapp.com
            </a>
          </div>
        </div>
      </div>
      <QrDownloadModal open={qrOpen} onClose={() => setQrOpen(false)} />
    </footer>
  );
}
