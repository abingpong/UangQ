import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { SCREENS } from '../data/screens';
import { useInView } from '../hooks/useInView';
import { SparkBurst } from './DoodleAccents';
import { FeatureIllustration } from './FeatureIllustrations';

interface ShowcasePhone {
  id: string;
  shortTitle: string;
  label: string;
  src: string;
  tier: 'far-left' | 'inner-left' | 'center' | 'inner-right' | 'far-right';
  fromX: number;
  restY: number;
}

/**
 * Exact 5-phone order requested by user:
 * Masuk Akun (Login) -> Beranda -> Riwayat -> Laporan Keuangan -> Pengaturan
 */
const SHOWCASE_PHONES: ShowcasePhone[] = [
  {
    id: 'login',
    shortTitle: 'Masuk Akun',
    label: 'Halaman masuk akun UangQ',
    src: '/screens/login.png',
    tier: 'far-left',
    fromX: 84,
    restY: 26,
  },
  {
    id: 'beranda',
    shortTitle: 'Beranda',
    label: 'Beranda utama dan sebaran dompet UangQ',
    src: '/screens/wallets.png',
    tier: 'inner-left',
    fromX: 44,
    restY: 12,
  },
  {
    id: 'riwayat',
    shortTitle: 'Riwayat',
    label: 'Riwayat transaksi UangQ',
    src: '/screens/riwayat.png',
    tier: 'center',
    fromX: 0,
    restY: 0,
  },
  {
    id: 'report',
    shortTitle: 'Laporan Keuangan',
    label: 'Laporan keuangan bulanan UangQ',
    src: '/screens/report.png',
    tier: 'inner-right',
    fromX: -44,
    restY: 12,
  },
  {
    id: 'settings',
    shortTitle: 'Pengaturan',
    label: 'Pengaturan dan alat keuangan UangQ',
    src: '/screens/settings.png',
    tier: 'far-right',
    fromX: -84,
    restY: 26,
  },
];

function phoneShellClasses(tier: ShowcasePhone['tier']) {
  switch (tier) {
    case 'center':
      return {
        outer: 'z-30 w-[224px] rounded-[38px] p-[3px] lg:w-[244px]',
        bezel: 'rounded-[35px] bg-[#14141d] p-[6px]',
        screen: 'rounded-[29px] bg-[#f3f3fa]',
        islandBar: 'h-[22px]',
        islandPill: 'h-[14px] w-[60px]',
      };
    case 'inner-left':
      return {
        outer: 'z-20 -mr-7 w-[196px] rounded-[34px] p-[3px] lg:-mr-8 lg:w-[214px]',
        bezel: 'rounded-[31px] bg-[#14141d] p-[5px]',
        screen: 'rounded-[26px] bg-[#f3f3fa]',
        islandBar: 'h-[20px]',
        islandPill: 'h-[12px] w-[52px]',
      };
    case 'inner-right':
      return {
        outer: 'z-20 -ml-7 w-[196px] rounded-[34px] p-[3px] lg:-ml-8 lg:w-[214px]',
        bezel: 'rounded-[31px] bg-[#14141d] p-[5px]',
        screen: 'rounded-[26px] bg-[#f3f3fa]',
        islandBar: 'h-[20px]',
        islandPill: 'h-[12px] w-[52px]',
      };
    case 'far-left':
      return {
        outer: 'z-10 -mr-8 w-[172px] rounded-[30px] p-[2.5px] lg:-mr-9 lg:w-[188px]',
        bezel: 'rounded-[27.5px] bg-[#14141d] p-[4.5px]',
        screen: 'rounded-[23px] bg-[#f3f3fa]',
        islandBar: 'h-[18px]',
        islandPill: 'h-[11px] w-[46px]',
      };
    case 'far-right':
      return {
        outer: 'z-10 -ml-8 w-[172px] rounded-[30px] p-[2.5px] lg:-ml-9 lg:w-[188px]',
        bezel: 'rounded-[27.5px] bg-[#14141d] p-[4.5px]',
        screen: 'rounded-[23px] bg-[#f3f3fa]',
        islandBar: 'h-[18px]',
        islandPill: 'h-[11px] w-[46px]',
      };
  }
}

function phoneShadow(tier: ShowcasePhone['tier']): string {
  if (tier === 'center') {
    return '0 32px 64px -20px rgba(22, 22, 46, 0.32), 0 12px 28px -12px rgba(91, 71, 224, 0.22)';
  }
  if (tier === 'inner-left' || tier === 'inner-right') {
    return '0 22px 44px -18px rgba(22, 22, 46, 0.24)';
  }
  return '0 16px 34px -16px rgba(22, 22, 46, 0.18)';
}

function BotanicalCluster({ flip = false }: { flip?: boolean }) {
  return (
    <svg
      viewBox="0 0 120 180"
      fill="none"
      aria-hidden="true"
      className={`pointer-events-none h-44 w-28 select-none lg:h-52 lg:w-32 ${flip ? '-scale-x-100' : ''}`}
    >
      <path d="M110 168C68 148 34 114 14 68C48 76 80 104 110 168Z" fill="#DDD7FC" />
      <path d="M106 160C76 122 58 76 54 22C86 48 106 94 106 160Z" fill="#B9ADFA" opacity="0.72" />
      <path d="M108 164C74 128 46 98 22 74" stroke="#5B47E0" strokeWidth="1.5" strokeLinecap="round" opacity="0.45" />
      <path d="M104 156C86 112 72 74 58 34" stroke="#5B47E0" strokeWidth="1.5" strokeLinecap="round" opacity="0.35" />
      <circle cx="24" cy="36" r="4" fill="#5B47E0" opacity="0.28" />
      <circle cx="16" cy="126" r="3" fill="#F97316" opacity="0.55" />
    </svg>
  );
}

export function FeatureShowcase() {
  const toolsReveal = useInView(0.08);
  const fanHeaderReveal = useInView(0.08);
  const fanStageRef = useRef<HTMLDivElement>(null);
  const phoneRefs = useRef<Array<HTMLDivElement | null>>([]);

  // Mobile sticky horizontal scroll-lock refs & state
  const mobileRunwayRef = useRef<HTMLDivElement>(null);
  const mobileStickyRef = useRef<HTMLDivElement>(null);
  const mobileViewportRef = useRef<HTMLDivElement>(null);
  const mobileTrackRef = useRef<HTMLDivElement>(null);
  const [mobileActiveIdx, setMobileActiveIdx] = useState(0);
  const [reducedMotion, setReducedMotion] = useState(false);

  // Desktop 60fps damped-lerp 5-phone fan choreography
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    setReducedMotion(reduced);

    const applyFan = (p: number) => {
      const eased = 1 - Math.pow(1 - p, 3);
      SHOWCASE_PHONES.forEach((phone, idx) => {
        const el = phoneRefs.current[idx];
        if (!el) return;
        const x = phone.fromX * (1 - eased);
        const y = phone.restY + (1 - eased) * 32;
        const scale = 0.92 + 0.08 * eased;
        el.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0) scale(${scale.toFixed(4)})`;
        el.style.opacity = `${(0.25 + 0.75 * eased).toFixed(3)}`;
      });
    };

    if (reduced) {
      applyFan(1);
      return;
    }

    const computeTarget = () => {
      const node = fanStageRef.current;
      if (!node) return 1;
      const rect = node.getBoundingClientRect();
      const vh = window.innerHeight || 900;
      const start = vh * 0.96;
      const end = vh * 0.44;
      return Math.min(1, Math.max(0, (start - rect.top) / (start - end)));
    };

    let target = computeTarget();
    let current = target;
    let rafId = 0;

    const tick = () => {
      const diff = target - current;
      if (Math.abs(diff) < 0.0004) {
        current = target;
        applyFan(current);
        rafId = 0;
        return;
      }
      current += diff * 0.09;
      applyFan(current);
      rafId = window.requestAnimationFrame(tick);
    };

    const onScroll = () => {
      target = computeTarget();
      if (!rafId) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    applyFan(current);
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, []);

  // Mobile sticky scroll-locked horizontal pan across all 5 phones (unlocks naturally at end)
  useEffect(() => {
    if (typeof window === 'undefined' || reducedMotion) return;

    const computeMobileTarget = () => {
      const runway = mobileRunwayRef.current;
      const sticky = mobileStickyRef.current;
      if (!runway || !sticky) return 0;

      const runwayRect = runway.getBoundingClientRect();
      const stickyTopOffset = 76; // clears 64px sticky navbar + 12px breathing room
      const travel = runway.offsetHeight - sticky.offsetHeight;
      if (travel <= 1) return 0;

      const scrolledIntoRunway = stickyTopOffset - runwayRect.top;
      return Math.min(1, Math.max(0, scrolledIntoRunway / travel));
    };

    let target = computeMobileTarget();
    let current = target;
    let rafId = 0;
    let lastReportedIdx = -1;

    const applyMobileTrack = (p: number) => {
      const viewport = mobileViewportRef.current;
      const track = mobileTrackRef.current;
      if (!viewport || !track) return;
      const maxX = Math.max(0, track.scrollWidth - viewport.clientWidth);
      const x = -p * maxX;
      track.style.transform = `translate3d(${x.toFixed(2)}px, 0, 0)`;

      const nextIdx = Math.min(4, Math.max(0, Math.round(p * 4)));
      if (nextIdx !== lastReportedIdx) {
        lastReportedIdx = nextIdx;
        setMobileActiveIdx(nextIdx);
      }
    };

    const tick = () => {
      const diff = target - current;
      if (Math.abs(diff) < 0.0004) {
        current = target;
        applyMobileTrack(current);
        rafId = 0;
        return;
      }
      current += diff * 0.14;
      applyMobileTrack(current);
      rafId = window.requestAnimationFrame(tick);
    };

    const onScroll = () => {
      if (window.innerWidth >= 768) return;
      target = computeMobileTarget();
      if (!rafId) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    applyMobileTrack(current);
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [reducedMotion]);

  return (
    <section id="fitur" className="scroll-mt-16 bg-white py-16 sm:py-24">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        {/* 4 Editorial SVG Tools Row */}
        <div
          ref={toolsReveal.ref}
          className={`reveal ${toolsReveal.visible ? 'reveal-visible' : ''}`}
        >
          <div className="mx-auto max-w-2xl text-center">
            <div className="relative inline-block">
              <h2 className="text-3xl font-extrabold tracking-[-0.025em] text-balance text-[var(--text-primary)] sm:text-4xl">
                Alat Pencatatan Uang yang Simpel
              </h2>
              <SparkBurst className="pointer-events-none absolute -top-4 -right-7 hidden h-6 w-6 text-[var(--brand-primary)] sm:block" />
            </div>
            <p className="mt-3 text-sm leading-relaxed text-[var(--text-secondary)] sm:text-base">
              Semua yang Anda butuhkan untuk mencatat pemasukan, pengeluaran, dan menjaga saldo
              tetap rapi di satu tempat.
            </p>
          </div>

          <div className="mt-12 grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-4 lg:gap-7">
            {SCREENS.map((item, idx) => (
              <div
                key={item.id}
                style={{ '--delay': `${idx * 80}ms` } as CSSProperties}
                className={`reveal flex flex-col items-center px-2 text-center ${
                  toolsReveal.visible ? 'reveal-visible' : ''
                }`}
              >
                <div className="transition-transform duration-300 ease-out hover:-translate-y-1">
                  <FeatureIllustration id={item.id} className="h-[72px] w-[72px]" />
                </div>
                <h3 className="mt-5 text-base font-extrabold tracking-tight text-[var(--text-primary)]">
                  {item.featureTitle}
                </h3>
                <p className="mt-2 max-w-[26ch] text-sm leading-relaxed text-[var(--text-secondary)]">
                  {item.featureDesc}
                </p>
              </div>
            ))}
          </div>
        </div>

        {/* 5-Phone Showcase — "Dirancang untuk Kejelasan" */}
        <div id="tampilan" className="mt-20 scroll-mt-20 sm:mt-24">
          {/* Desktop 5-Phone Symmetrical Fan */}
          <div
            ref={fanStageRef}
            className="relative hidden overflow-hidden rounded-[32px] border border-[var(--border-subtle)] bg-[var(--bg-ground)] px-8 pt-16 pb-16 md:block"
          >
            <div
              ref={fanHeaderReveal.ref}
              className={`reveal mx-auto max-w-xl text-center ${
                fanHeaderReveal.visible ? 'reveal-visible' : ''
              }`}
            >
              <h2 className="text-3xl font-extrabold tracking-[-0.025em] text-balance text-[var(--text-primary)] sm:text-4xl">
                Dirancang untuk Kejelasan
              </h2>
              <p className="mt-2.5 text-sm leading-relaxed text-[var(--text-secondary)] sm:text-base">
                Tampilan bersih mulai dari Masuk Akun, Beranda, Riwayat, Laporan Keuangan, hingga
                Pengaturan.
              </p>
            </div>

            <div className="relative mt-10 flex items-end justify-center pb-8">
              <div className="pointer-events-none absolute bottom-4 left-2 z-0 lg:left-6">
                <BotanicalCluster />
              </div>
              <div className="pointer-events-none absolute right-2 bottom-4 z-0 lg:right-6">
                <BotanicalCluster flip />
              </div>

              <div className="relative z-10 flex items-end justify-center">
                {SHOWCASE_PHONES.map((phone, idx) => {
                  const shell = phoneShellClasses(phone.tier);
                  return (
                    <div
                      key={phone.id}
                      ref={(el) => {
                        phoneRefs.current[idx] = el;
                      }}
                      style={{
                        background:
                          'linear-gradient(145deg, #eeeff8 0%, #c6c7d9 40%, #ffffff 72%, #9ea0b6 100%)',
                        boxShadow: phoneShadow(phone.tier),
                        transform: `translate3d(${phone.fromX}px, ${phone.restY + 32}px, 0) scale(0.92)`,
                      }}
                      className={`relative shrink-0 will-change-transform ${shell.outer}`}
                    >
                      <div className={`relative overflow-hidden ${shell.bezel}`}>
                        <div className={`relative overflow-hidden ${shell.screen}`}>
                          <div className={`flex w-full items-center justify-center bg-[#f3f3fa] ${shell.islandBar}`}>
                            <div className={`rounded-full bg-[#121218] ${shell.islandPill}`} />
                          </div>
                          <div className="aspect-[390/844] w-full overflow-hidden bg-[#f3f3fa]">
                            <img
                              src={phone.src}
                              alt={phone.label}
                              loading="lazy"
                              decoding="async"
                              className="block h-full w-full object-cover object-top select-none"
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="pointer-events-none mt-2 flex justify-end pr-4">
              <div className="relative inline-flex items-center gap-1.5 -rotate-3">
                <span className="font-hand text-xl text-[var(--text-primary)]/85">
                  Kendalikan uang harian Anda
                </span>
                <SparkBurst className="h-5 w-5 text-[var(--brand-primary)]" />
              </div>
            </div>
          </div>

          {/* Mobile Sticky Scroll-Locked Horizontal 5-Phone Runway (unlocks automatically after 5th screen) */}
          <div className="md:hidden">
            {reducedMotion ? (
              <div className="overflow-hidden rounded-[28px] border border-[var(--border-subtle)] bg-[var(--bg-ground)] px-4 py-8">
                <div className="mx-auto max-w-sm text-center">
                  <h2 className="text-2xl font-extrabold tracking-[-0.025em] text-[var(--text-primary)]">
                    Dirancang untuk Kejelasan
                  </h2>
                  <p className="mt-1.5 text-sm text-[var(--text-secondary)]">
                    Geser untuk melihat 5 layar utama UangQ.
                  </p>
                </div>
                <div className="no-scrollbar mt-6 flex snap-x snap-mandatory gap-4 overflow-x-auto px-2 pb-2">
                  {SHOWCASE_PHONES.map((phone) => (
                    <div
                      key={phone.id}
                      className="relative w-[214px] shrink-0 snap-center rounded-[34px] p-[3px]"
                      style={{
                        background:
                          'linear-gradient(145deg, #eeeff8 0%, #c6c7d9 40%, #ffffff 72%, #9ea0b6 100%)',
                        boxShadow: '0 20px 40px -18px rgba(22, 22, 46, 0.26)',
                      }}
                    >
                      <div className="relative overflow-hidden rounded-[31px] bg-[#14141d] p-[5px]">
                        <div className="relative overflow-hidden rounded-[26px] bg-[#f3f3fa]">
                          <div className="flex h-[20px] w-full items-center justify-center bg-[#f3f3fa]">
                            <div className="h-[12px] w-[52px] rounded-full bg-[#121218]" />
                          </div>
                          <div className="aspect-[390/844] w-full overflow-hidden bg-[#f3f3fa]">
                            <img
                              src={phone.src}
                              alt={phone.label}
                              loading="lazy"
                              decoding="async"
                              className="block h-full w-full object-cover object-top select-none"
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div ref={mobileRunwayRef} className="relative h-[280vh]">
                <div
                  ref={mobileStickyRef}
                  className="sticky top-[76px] overflow-hidden rounded-[28px] border border-[var(--border-subtle)] bg-[var(--bg-ground)] px-4 py-6"
                >
                  <div className="mx-auto max-w-sm text-center">
                    <h2 className="text-2xl font-extrabold tracking-[-0.025em] text-[var(--text-primary)]">
                      Dirancang untuk Kejelasan
                    </h2>
                    <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                      Gulir perlahan untuk menyusuri 5 layar utama UangQ
                    </p>
                  </div>

                  {/* Horizontal Panning Viewport */}
                  <div ref={mobileViewportRef} className="-mx-4 mt-5 overflow-hidden">
                    <div
                      ref={mobileTrackRef}
                      className="flex w-max items-center gap-5 will-change-transform"
                      style={{
                        paddingLeft: 'calc(50% - 106px)',
                        paddingRight: 'calc(50% - 106px)',
                      }}
                    >
                      {SHOWCASE_PHONES.map((phone) => (
                        <div
                          key={phone.id}
                          className="relative w-[212px] shrink-0 rounded-[34px] p-[3px]"
                          style={{
                            background:
                              'linear-gradient(145deg, #eeeff8 0%, #c6c7d9 40%, #ffffff 72%, #9ea0b6 100%)',
                            boxShadow: '0 22px 42px -18px rgba(22, 22, 46, 0.28)',
                          }}
                        >
                          <div className="relative overflow-hidden rounded-[31px] bg-[#14141d] p-[5px]">
                            <div className="relative overflow-hidden rounded-[26px] bg-[#f3f3fa]">
                              <div className="flex h-[20px] w-full items-center justify-center bg-[#f3f3fa]">
                                <div className="h-[12px] w-[52px] rounded-full bg-[#121218]" />
                              </div>
                              <div className="aspect-[390/844] w-full overflow-hidden bg-[#f3f3fa]">
                                <img
                                  src={phone.src}
                                  alt={phone.label}
                                  loading="lazy"
                                  decoding="async"
                                  className="block h-full w-full object-cover object-top select-none"
                                />
                              </div>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Active Screen Label & 5-Step Progress Dots */}
                  <div className="mt-5 flex flex-col items-center gap-2">
                    <span className="rounded-full bg-[var(--brand-soft)] px-3 py-1 text-xs font-bold text-[var(--brand-primary)]">
                      {SHOWCASE_PHONES[mobileActiveIdx]?.shortTitle} ({mobileActiveIdx + 1}/5)
                    </span>
                    <div className="flex items-center gap-1.5" aria-hidden="true">
                      {SHOWCASE_PHONES.map((phone, idx) => (
                        <span
                          key={phone.id}
                          className={`h-1.5 rounded-full transition-all duration-300 ${
                            idx === mobileActiveIdx
                              ? 'w-6 bg-[var(--brand-primary)]'
                              : 'w-1.5 bg-[#cbc8e8]'
                          }`}
                        />
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
