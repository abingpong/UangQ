import { useEffect, useState } from 'react';
import { ExternalLink, RotateCw } from 'lucide-react';
import { APP_WEB_URL } from '../../config/appLinks';
import { SCREENS, type ScreenId } from '../../data/screens';
import { ScreenContent } from './PhoneFallback2D';

export type PreviewTab = 'live' | ScreenId;

interface LivePhonePreviewProps {
  activeTab: PreviewTab;
  onSelectTab: (tab: PreviewTab) => void;
}

export function LivePhonePreview({ activeTab, onSelectTab }: LivePhonePreviewProps) {
  const [loaded, setLoaded] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [tiltDeg, setTiltDeg] = useState(-3.5);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      setTiltDeg(0);
      return;
    }

    let rafId = 0;
    const update = () => {
      if (window.innerWidth < 1024) {
        setTiltDeg(0);
        return;
      }
      const progress = Math.min(1, Math.max(0, window.scrollY / 260));
      setTiltDeg(-3.5 * (1 - progress));
    };

    const onScroll = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        update();
      });
    };

    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, []);

  const reloadLive = () => {
    setLoaded(false);
    setReloadKey((k) => k + 1);
  };

  return (
    <div id="preview-hp" className="flex flex-col items-center">
      {/* Subtle purple backdrop halo behind phone (clean, not neon dark-mode) */}
      <div className="relative flex w-full max-w-[420px] flex-col items-center">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-10 h-[440px] w-[320px] rounded-[48px] bg-[#ebe7ff] sm:w-[356px]"
          style={{ transform: 'rotate(4deg)' }}
        />

        {/* Phone Frame with smooth scroll-straightening tilt */}
        <div
          className="relative z-10 h-[568px] w-[294px] rounded-[40px] border-[8px] border-[#18181b] bg-[#18181b] shadow-[0_28px_60px_-18px_rgba(91,77,247,0.28)] transition-transform duration-150 will-change-transform sm:h-[600px] sm:w-[318px]"
          style={{ transform: `rotate(${tiltDeg.toFixed(2)}deg)` }}
        >
          {/* Top camera pill */}
          <div className="pointer-events-none absolute top-2.5 left-1/2 z-20 h-4 w-20 -translate-x-1/2 rounded-full bg-[#18181b]" />

          {/* Screen viewport */}
          <div className="relative h-full w-full overflow-hidden rounded-[32px] bg-white pt-6">
            {activeTab === 'live' ? (
              <>
                {!loaded && (
                  <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-[#f6f4ff] px-6 text-center">
                    <div className="h-7 w-7 animate-spin rounded-full border-2 border-[#dcd6fe] border-t-[var(--brand-primary)]" />
                    <p className="mt-3 text-xs font-semibold text-[var(--text-secondary)]">
                      Memuat aplikasi UangQ...
                    </p>
                  </div>
                )}
                <iframe
                  key={reloadKey}
                  src={APP_WEB_URL}
                  title="Pratinjau langsung aplikasi UangQ"
                  allow="microphone; camera"
                  onLoad={() => setLoaded(true)}
                  className="h-full w-full border-0 bg-white"
                />
              </>
            ) : (
              <ScreenContent activeScreen={activeTab} />
            )}
          </div>
        </div>

        {/* Mode & Screen Switcher */}
        <div
          className="relative z-10 mt-5 flex flex-wrap items-center justify-center gap-1.5"
          role="tablist"
          aria-label="Pilih mode pratinjau HP UangQ"
        >
          <div className="inline-flex items-center">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'live'}
              onClick={() => onSelectTab('live')}
              className={`min-h-[36px] cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors ${
                activeTab === 'live'
                  ? 'bg-[var(--brand-primary)] text-white'
                  : 'border border-[#e2defc] bg-white text-[var(--text-secondary)] hover:text-[var(--brand-primary)]'
              }`}
            >
              Live App
            </button>
            {activeTab === 'live' && (
              <button
                type="button"
                onClick={reloadLive}
                aria-label="Muat ulang pratinjau aplikasi"
                title="Muat ulang pratinjau"
                className="ml-1 inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-[#e2defc] bg-white text-[var(--brand-primary)] hover:bg-[var(--brand-soft)]"
              >
                <RotateCw className="h-3.5 w-3.5" strokeWidth={1.75} />
              </button>
            )}
          </div>

          {SCREENS.map((item) => {
            const selected = item.id === activeTab;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => onSelectTab(item.id)}
                className={`min-h-[36px] cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  selected
                    ? 'bg-[var(--brand-primary)] text-white'
                    : 'border border-[#e2defc] bg-white text-[var(--text-secondary)] hover:text-[var(--brand-primary)]'
                }`}
              >
                {item.pillLabel}
              </button>
            );
          })}
        </div>

        <div className="relative z-10 mt-2 text-center">
          <a
            href={APP_WEB_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--text-secondary)] hover:text-[var(--brand-primary)]"
          >
            Buka layar penuh di tab baru
            <ExternalLink className="h-3 w-3" strokeWidth={1.75} />
          </a>
        </div>
      </div>
    </div>
  );
}
