export interface PieSegmentAngle {
  startAngle: number;
  endAngle: number;
}

/**
 * Clockwise angle in degrees [0, 360) relative to center (cx, cy),
 * matching the SVG wedge convention where 12 o'clock is 0 degrees.
 */
export function pointAngleDeg(x: number, y: number, cx: number, cy: number): number {
  const dx = x - cx;
  const dy = y - cy;
  const deg = (Math.atan2(dy, dx) * 180) / Math.PI + 90;
  return ((deg % 360) + 360) % 360;
}

/**
 * Resolves which pie wedge contains pointer coordinate (x, y).
 * During an active drag, tracks by angle even if the finger moves slightly outside the ring.
 */
export function hitTestPieSlice(
  x: number,
  y: number,
  size: number,
  innerRadiusRatio: number,
  segments: readonly PieSegmentAngle[],
  isDragging: boolean,
): number | null {
  if (segments.length === 0 || size <= 0) return null;

  const cx = size / 2;
  const cy = size / 2;
  const outerR = size / 2;
  const innerR = innerRadiusRatio > 0 ? outerR * Math.min(0.8, innerRadiusRatio) : 0;
  const dist = Math.hypot(x - cx, y - cy);

  if (isDragging) {
    if (dist < 5) return null;
  } else {
    if (dist > outerR + 10) return null;
    if (innerR > 0 && dist < innerR * 0.65) return null;
  }

  const angle = pointAngleDeg(x, y, cx, cy);
  for (let i = 0; i < segments.length; i += 1) {
    const seg = segments[i];
    if (angle >= seg.startAngle && angle < seg.endAngle) return i;
  }

  const last = segments[segments.length - 1];
  if (angle >= last.startAngle) return segments.length - 1;
  return 0;
}
