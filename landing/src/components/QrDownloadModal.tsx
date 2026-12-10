import { useEffect, useState } from 'react';
import { Download, Smartphone, X } from 'lucide-react';
import QRCode from 'qrcode';
import { APK_DOWNLOAD_URL, APK_FILE_NAME, APK_VERSION_LABEL } from '../config/appLinks';

interface QrDownloadModalProps {
  open: boolean;
  onClose: () => void;
}

export function QrDownloadModal({ open, onClose }: QrDownloadModalProps) {
  const [svgMarkup, setSvgMarkup] = useState('');

  const resolvedUrl =
    typeof window !== 'undefined'
      ? new URL(APK_DOWNLOAD_URL, window.location.origin).href
      : APK_DOWNLOAD_URL;

  useEffect(() => {
    if (!open) return;
    let active = true;
    QRCode.toString(resolvedUrl, {
      type: 'svg',
      margin: 2,
      width: 220,
      color: { dark: '#16162e', light: '#ffffff' },
    })
      .then((svg) => {
        if (active) setSvgMarkup(svg);
      })
      .catch(() => {
        if (active) setSvgMarkup('');
      });

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      active = false;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, resolvedUrl, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="qr-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
    >
      <button
        type="button"
        aria-label="Tutup dialog QR"
        onClick={onClose}
        className="fixed inset-0 bg-[#0e0c28]/55 backdrop-blur-[2px]"
      />
      <div className="relative z-10 w-full max-w-sm rounded-3xl border border-[var(--border-subtle)] bg-white p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[var(--brand-soft)] text-[var(--brand-primary)]">
              <Smartphone className="h-5 w-5" strokeWidth={1.9} />
            </span>
            <div>
              <h3 id="qr-modal-title" className="text-lg font-extrabold tracking-tight text-[var(--text-primary)]">
                Scan QR di HP Android
              </h3>
              <p className="text-xs font-semibold text-[var(--text-secondary)]">
                APK {APK_VERSION_LABEL} · Langsung unduh
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Tutup"
            onClick={onClose}
            className="flex h-11 w-11 items-center justify-center rounded-full border border-[var(--border-subtle)] text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-subtle)]"
          >
            <X className="h-4 w-4" strokeWidth={2} />
          </button>
        </div>

        <div className="mt-5 flex flex-col items-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-ground)] p-5">
          {svgMarkup ? (
            <div
              className="overflow-hidden rounded-xl bg-white p-2 shadow-sm"
              // Self-generated offline QR SVG from qrcode library
              dangerouslySetInnerHTML={{ __html: svgMarkup }}
            />
          ) : (
            <div className="flex h-[220px] w-[220px] items-center justify-center rounded-xl bg-white text-xs text-[var(--text-secondary)]">
              Menyiapkan QR…
            </div>
          )}
          <p className="mt-3 text-center text-xs leading-relaxed text-[var(--text-secondary)]">
            Arahkan kamera ponsel Android Anda untuk langsung mengunduh file instalasi UangQ.
          </p>
        </div>

        <div className="mt-5">
          <a
            href={APK_DOWNLOAD_URL}
            download={APK_FILE_NAME}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full bg-[var(--brand-primary)] px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-[var(--brand-primary-hover)]"
          >
            <Download className="h-4 w-4" strokeWidth={1.85} />
            Unduh APK langsung ({APK_VERSION_LABEL})
          </a>
        </div>
      </div>
    </div>
  );
}
