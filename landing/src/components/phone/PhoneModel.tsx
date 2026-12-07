import { useEffect, useMemo, useRef } from 'react';
import { RoundedBox } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { ScreenId } from '../../data/screens';
import { createScreenCanvas } from './screenCanvas';

interface PhoneModelProps {
  activeScreen: ScreenId;
}

export function PhoneModel({ activeScreen }: PhoneModelProps) {
  const groupRef = useRef<THREE.Group>(null);
  const { pointer } = useThree();

  const screenTexture = useMemo(() => {
    const canvas = createScreenCanvas(activeScreen);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 8;
    texture.needsUpdate = true;
    return texture;
  }, [activeScreen]);

  useEffect(() => {
    return () => {
      screenTexture.dispose();
    };
  }, [screenTexture]);

  useFrame(() => {
    const group = groupRef.current;
    if (!group) return;

    // Clamped pointer-driven tilt: max ±12° around Y, ±6° around X
    const targetY = -0.18 + pointer.x * THREE.MathUtils.degToRad(12);
    const targetX = -pointer.y * THREE.MathUtils.degToRad(6);
    group.rotation.y = THREE.MathUtils.lerp(group.rotation.y, targetY, 0.08);
    group.rotation.x = THREE.MathUtils.lerp(group.rotation.x, targetX, 0.08);
  });

  return (
    <group ref={groupRef} position={[0, 0.06, 0]} rotation={[0, -0.18, 0]}>
      {/* Matte aluminium outer frame */}
      <RoundedBox args={[2.16, 4.46, 0.22]} radius={0.26} smoothness={6} castShadow receiveShadow>
        <meshStandardMaterial color="#d4d6de" metalness={0.55} roughness={0.34} />
      </RoundedBox>

      {/* Dark thin screen bezel */}
      <RoundedBox args={[2.04, 4.34, 0.025]} radius={0.22} smoothness={4} position={[0, 0, 0.105]}>
        <meshStandardMaterial color="#18181b" metalness={0.15} roughness={0.35} />
      </RoundedBox>

      {/* Screen surface */}
      <mesh position={[0, 0, 0.12]}>
        <planeGeometry args={[1.92, 4.16]} />
        <meshBasicMaterial map={screenTexture} toneMapped={false} />
      </mesh>

      {/* Subtle speaker / camera pill */}
      <RoundedBox args={[0.42, 0.09, 0.01]} radius={0.04} smoothness={4} position={[0, 1.97, 0.123]}>
        <meshStandardMaterial color="#111114" roughness={0.6} />
      </RoundedBox>

      {/* Minimalist rear camera module (visible if user nudges orbit slightly) */}
      <RoundedBox args={[0.66, 0.66, 0.05]} radius={0.12} smoothness={4} position={[-0.48, 1.54, -0.12]}>
        <meshStandardMaterial color="#b9bcc8" metalness={0.5} roughness={0.35} />
      </RoundedBox>
    </group>
  );
}
