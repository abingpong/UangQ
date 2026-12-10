import { useState } from 'react';
import { ArrowDown, Download, Menu, X } from 'lucide-react';
import { APK_DOWNLOAD_URL, APK_FILE_NAME } from '../config/appLinks';
import { LogoMark } from './Logo';

export function Navbar() {
  const [menuOpen, setMenuOpen] = useState(false);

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
            href="#demo"
            className="text-sm font-semibold text-[var(--text-secondary)] transition-colors hover:text-[var(--brand-primary)]"
          >
            Coba Demo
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

        <div className="flex items-center gap-2">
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
          <button
            type="button"
            aria-label={menuOpen ? 'Tutup menu' : 'Buka menu navigasi'}
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((v) => !v)}
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full border border-[var(--border-subtle)] text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-subtle)] md:hidden"
          >
            {menuOpen ? <X className="h-5 w-5" strokeWidth={1.9} /> : <Menu className="h-5 w-5" strokeWidth={1.9} />}
          </button>
        </div>
      </div>

      {menuOpen && (
        <nav
          aria-label="Navigasi seluler"
          className="border-t border-[var(--border-subtle)] bg-white px-4 py-3 md:hidden"
        >
          <div className="flex flex-col gap-1">
            {[
              { href: '#fitur', label: 'Fitur' },
              { href: '#demo', label: 'Coba Demo' },
              { href: '#tampilan', label: 'Tampilan' },
              { href: '#faq', label: 'FAQ' },
            ].map((item) => (
              <a
                key={item.href}
                href={item.href}
                onClick={() => setMenuOpen(false)}
                className="flex min-h-[44px] items-center rounded-xl px-3 text-sm font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--brand-primary)]"
              >
                {item.label}
              </a>
            ))}
            <a
              href={APK_DOWNLOAD_URL}
              download={APK_FILE_NAME}
              onClick={() => setMenuOpen(false)}
              className="mt-1 flex min-h-[44px] items-center gap-2 rounded-xl bg-[var(--brand-soft)] px-3 text-sm font-bold text-[var(--brand-primary)]"
            >
              <Download className="h-4 w-4" strokeWidth={1.85} />
              Unduh APK Android
            </a>
          </div>
        </nav>
      )}
    </header>
  );
}
