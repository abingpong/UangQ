import { useEffect, useRef, useState } from 'react';
import { ContactShadows, OrbitControls } from '@react-three/drei';
import { Canvas } from '@react-three/fiber';
import type { ScreenId } from '../../data/screens';
import { PhoneFallback2D } from './PhoneFallback2D';
import { PhoneModel } from './PhoneModel';

interface PhoneShowcase3DProps {
  activeScreen: ScreenId;
}

function supportsWebGL(): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    return !!(
      window.WebGLRenderingContext &&
      (canvas.getContext('webgl') || canvas.getContext('experimental-webgl'))
    );
  } catch {
    return false;
  }
}

export default function PhoneShowcase3D({ activeScreen }: PhoneShowcase3DProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [inView, setInView] = useState(true);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [webglReady, setWebglReady] = useState(true);

  useEffect(() => {
    setWebglReady(supportsWebGL());

    if (typeof window !== 'undefined' && window.matchMedia) {
      const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
      setReducedMotion(mq.matches);
      const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
      mq.addEventListener('change', onChange);
      return () => mq.removeEventListener('change', onChange);
    }
    return undefined;
  }, []);

  useEffect(() => {
    const node = containerRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      ([entry]) => setInView(entry.isIntersecting),
      { threshold: 0.05 },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  if (!webglReady || reducedMotion) {
    return (
      <div ref={containerRef}>
        <PhoneFallback2D activeScreen={activeScreen} subtleTilt={!reducedMotion} />
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className="relative h-[500px] w-full select-none sm:h-[540px]"
      aria-label="Pratinjau 3D antarmuka aplikasi UangQ"
    >
      <Canvas
        dpr={[1, 2]}
        frameloop={inView ? 'always' : 'never'}
        camera={{ position: [0, 0.15, 6.2], fov: 39 }}
        gl={{ antialias: true, alpha: true }}
      >
        <ambientLight intensity={1.35} />
        <directionalLight position={[4, 6, 5]} intensity={1.45} color="#ffffff" />
        <directionalLight position={[-4, 2, -2]} intensity={0.65} color="#e6e4ff" />

        <PhoneModel activeScreen={activeScreen} />

        <ContactShadows
          position={[0, -2.32, 0]}
          opacity={0.28}
          scale={7.5}
          blur={2.4}
          far={4}
          color="#18181b"
        />

        <OrbitControls
          enableZoom={false}
          enablePan={false}
          enableDamping
          dampingFactor={0.08}
          minPolarAngle={Math.PI / 2.35}
          maxPolarAngle={Math.PI / 1.75}
          minAzimuthAngle={-0.38}
          maxAzimuthAngle={0.38}
        />
      </Canvas>
    </div>
  );
}
