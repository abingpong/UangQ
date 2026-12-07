import { useEffect, useRef } from 'react';

/**
 * Premium 3D-angled titanium smartphone mockup inspired by Lampiran 2 (Wellora).
 * Uses concentric nested solid-background padding shells (48px -> 45px -> 38px) and
 * a full-silhouette back chassis (zero Z-separation, zero CSS border seams) so every
 * rounded corner is completely solid, driven by a 60fps damped-lerp RAF loop.
 */
export function PremiumHeroPhone() {
  const stageRef = useRef<HTMLDivElement>(null);
  const phoneRef = useRef<HTMLDivElement>(null);
  const leafLeftRef = useRef<SVGSVGElement>(null);
  const leafRightRef = useRef<SVGSVGElement>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      if (phoneRef.current) {
        phoneRef.current.style.transform = 'rotateY(-11deg) rotateX(2.5deg) rotateZ(-1deg)';
      }
      return;
    }

    let target = Math.min(1, Math.max(0, window.scrollY / 420));
    let current = target;
    let rafId = 0;

    const applyTransforms = (p: number) => {
      const rotY = -12.5 + 8 * p;
      const rotX = 3.2 - 2 * p;
      const rotZ = -1.4 + 1.4 * p;
      const shiftY = -14 * p;

      if (stageRef.current) {
        stageRef.current.style.transform = `translate3d(0, ${shiftY.toFixed(2)}px, 0)`;
      }
      if (phoneRef.current) {
        phoneRef.current.style.transform = `rotateY(${rotY.toFixed(3)}deg) rotateX(${rotX.toFixed(3)}deg) rotateZ(${rotZ.toFixed(3)}deg)`;
      }
      if (leafLeftRef.current) {
        leafLeftRef.current.style.transform = `translate3d(0, ${(-18 * p).toFixed(2)}px, 0)`;
      }
      if (leafRightRef.current) {
        leafRightRef.current.style.transform = `translate3d(0, ${(16 * p).toFixed(2)}px, 0) rotate(12deg)`;
      }
    };

    const tick = () => {
      const diff = target - current;
      if (Math.abs(diff) < 0.0004) {
        current = target;
        applyTransforms(current);
        rafId = 0;
        return;
      }
      current += diff * 0.085;
      applyTransforms(current);
      rafId = window.requestAnimationFrame(tick);
    };

    const onScroll = () => {
      target = Math.min(1, Math.max(0, window.scrollY / 420));
      if (!rafId) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    applyTransforms(current);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', onScroll);
    };
  }, []);

  return (
    <div className="relative mx-auto flex w-full max-w-[460px] items-center justify-center py-4 sm:py-6">
      {/* Soft organic lavender backdrop shape */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute h-[420px] w-[360px] rounded-[58%_42%_52%_48%/48%_56%_44%_52%] bg-[#ece9fd] sm:h-[480px] sm:w-[410px]"
      />

      {/* Crisp decorative dot matrix top-right */}
      <svg
        aria-hidden="true"
        viewBox="0 0 64 64"
        className="pointer-events-none absolute top-10 right-2 h-16 w-16 text-[#5b47e0]/20 sm:right-0"
      >
        {[0, 1, 2, 3].map((row) =>
          [0, 1, 2, 3].map((col) => (
            <circle key={`${row}-${col}`} cx={8 + col * 16} cy={8 + row * 16} r="2.2" fill="currentColor" />
          )),
        )}
      </svg>

      {/* Subtle botanical indigo leaf accents */}
      <svg
        ref={leafLeftRef}
        aria-hidden="true"
        viewBox="0 0 80 80"
        className="pointer-events-none absolute bottom-20 left-1 z-20 h-14 w-14 will-change-transform sm:left-3 sm:h-16 sm:w-16"
      >
        <path d="M14 58C18 32 38 16 66 16C62 42 44 60 14 58Z" fill="#7663EB" opacity="0.88" />
        <path d="M16 56C30 44 45 31 62 19" stroke="#ECE9FD" strokeWidth="1.8" strokeLinecap="round" />
      </svg>

      <svg
        ref={leafRightRef}
        aria-hidden="true"
        viewBox="0 0 72 72"
        className="pointer-events-none absolute top-44 right-0 z-20 h-12 w-12 will-change-transform sm:right-2 sm:h-14 sm:w-14"
        style={{ transform: 'rotate(12deg)' }}
      >
        <path d="M12 46C18 24 36 12 60 16C54 38 36 52 12 46Z" fill="#5B47E0" opacity="0.92" />
        <path d="M15 44C28 36 42 27 56 18" stroke="#ECE9FD" strokeWidth="1.6" strokeLinecap="round" />
      </svg>

      {/* Grounded contact shadow beneath phone */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-2 h-8 w-[240px] rounded-full bg-[#16162e]/18 blur-xl sm:w-[270px]"
      />

      {/* 3D Perspective Stage */}
      <div
        ref={stageRef}
        className="relative z-10 will-change-transform"
        style={{ perspective: '1400px' }}
      >
        <div
          ref={phoneRef}
          className="relative will-change-transform"
          style={{
            transform: 'rotateY(-12.5deg) rotateX(3.2deg) rotateZ(-1.4deg)',
          }}
        >
          {/*
            Full-silhouette Titanium Back-Chassis Extrusion:
            Same 48px corner radius shifted purely in 2D (no Z-gap!) behind the front rim
            so every corner stays 100% solid and seamless from top to bottom.
          */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-[48px]"
            style={{
              transform: 'translate3d(7px, 2px, 0)',
              background:
                'linear-gradient(180deg, #dcdeea 0%, #f8f8fd 16%, #a9abc0 46%, #d5d7e6 78%, #8e90a8 100%)',
              boxShadow:
                '0 30px 60px -18px rgba(22, 22, 46, 0.30), 0 12px 24px -12px rgba(91, 71, 224, 0.22)',
            }}
          >
            {/* Side hardware power button flush on titanium edge */}
            <div className="absolute top-[148px] -right-[1.5px] h-[54px] w-[3px] rounded-r-full bg-[#8f91a8]" />
          </div>

          {/* Outer Metallic Titanium Rim (concentric 48px -> 3px padding -> 45px) */}
          <div
            className="relative w-[276px] rounded-[48px] p-[3px] sm:w-[292px]"
            style={{
              background:
                'linear-gradient(145deg, #f5f6fc 0%, #c4c6d8 34%, #ffffff 60%, #9b9db5 100%)',
            }}
          >
            {/* Solid Dark Bezel Shell (no CSS border seams: solid bg + 7px padding -> concentric 38px) */}
            <div className="relative rounded-[45px] bg-[#14141d] p-[7px]">
              {/* Inner Screen Viewport */}
              <div className="relative overflow-hidden rounded-[38px] bg-[#f3f3fa]">
                {/* Top Dynamic Island Safe-Area Bar */}
                <div className="relative z-20 flex h-[28px] w-full items-center justify-center bg-[#f3f3fa]">
                  <div className="flex h-[18px] w-[76px] items-center justify-end rounded-full bg-[#111116] px-2">
                    <span className="h-2 w-2 rounded-full bg-[#1e2138] ring-1 ring-[#30365f]" />
                  </div>
                </div>

                {/* Exact 390/844 UangQ Beranda Screenshot */}
                <div className="aspect-[390/844] w-full overflow-hidden bg-[#f3f3fa]">
                  <img
                    src="/screens/wallets.png"
                    alt="Tampilan Beranda asli aplikasi UangQ menampilkan total saldo, sebaran dompet, dan aksi cepat"
                    fetchPriority="high"
                    decoding="async"
                    className="block h-full w-full object-cover object-top select-none"
                  />
                </div>

                {/* Subtle Diagonal Glass Sheen */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 z-10"
                  style={{
                    background:
                      'linear-gradient(128deg, rgba(255,255,255,0.20) 0%, rgba(255,255,255,0.03) 26%, rgba(255,255,255,0) 44%)',
                  }}
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
