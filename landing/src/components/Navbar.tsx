import { ArrowDown, Download } from 'lucide-react';
import { APK_DOWNLOAD_URL, APK_FILE_NAME } from '../config/appLinks';
import { LogoMark } from './Logo';

export function Navbar() {
  return (
    <header className="sticky top-0 z-40 border-b border-[var(--border-subtle)] bg-white/92 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        <a href="#" className="flex items-center gap-2.5 text-[var(--text-primary)] no-underline">
          <LogoMark size={32} color="var(--brand-primary)" ground="#ffffff" coinInk="#ffffff" />
          <span className="text-lg font-extrabold tracking-tight">UangQ</span>
        </a>

        <nav className="hidden items-center gap-8 md:flex" aria-label="Navigasi utama">
          <a
            href="#fitur"
            className="text-sm font-semibold text-[var(--text-secondary)] transition-colors hover:text-[var(--brand-primary)]"
          >
            Fitur
          </a>
          <a
            href="#tampilan"
            className="text-sm font-semibold text-[var(--text-secondary)] transition-colors hover:text-[var(--brand-primary)]"
          >
            Tampilan
          </a>
          <a
            href="#faq"
            className="text-sm font-semibold text-[var(--text-secondary)] transition-colors hover:text-[var(--brand-primary)]"
          >
            FAQ
          </a>
        </nav>

        <div className="flex items-center gap-2.5">
          <a
            href={APK_DOWNLOAD_URL}
            download={APK_FILE_NAME}
            className="hidden min-h-[38px] items-center gap-1.5 rounded-full border border-[#d6d1fb] bg-[var(--brand-soft)] px-4 py-2 text-xs font-bold text-[var(--brand-primary)] transition-colors hover:bg-[#e1dbfc] sm:inline-flex"
          >
            <Download className="h-3.5 w-3.5" strokeWidth={1.75} />
            Unduh APK
          </a>
          <a
            href="#unduh"
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-[var(--brand-primary)] px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-[var(--brand-primary-hover)] sm:text-sm"
          >
            Coba Aplikasi
            <ArrowDown className="h-3.5 w-3.5" strokeWidth={1.75} />
          </a>
        </div>
      </div>
    </header>
  );
}
