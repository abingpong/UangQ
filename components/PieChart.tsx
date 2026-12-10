import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, PanResponder, Platform, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, G, Path } from 'react-native-svg';
import { fonts } from '../constants/type';
import { useTheme } from '../context/ThemeContext';
import { tapSelection } from '../lib/haptics';
import { hitTestPieSlice } from '../lib/pieGeometry';

export interface PieSlice {
  id?: string;
  label: string;
  value: number;
  color: string;
}

const NATIVE_DRIVER = Platform.OS !== 'web';
const HOLD_DELAY_MS = 160;
const DRAG_THRESHOLD = 5;

const r1 = (n: number) => Math.round(n * 10) / 10;

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return { x: r1(cx + r * Math.cos(rad)), y: r1(cy + r * Math.sin(rad)) };
}

function wedgePath(cx: number, cy: number, outerR: number, innerR: number, startAngle: number, endAngle: number): string {
  const sweep = endAngle - startAngle;
  const largeArc = sweep > 180 ? 1 : 0;
  const p1 = polarToCartesian(cx, cy, outerR, startAngle);
  const p2 = polarToCartesian(cx, cy, outerR, endAngle);

  if (innerR <= 0) {
    return [
      `M${r1(cx)} ${r1(cy)}`,
      `L${p1.x} ${p1.y}`,
      `A${r1(outerR)} ${r1(outerR)} 0 ${largeArc} 1 ${p2.x} ${p2.y}`,
      'Z',
    ].join(' ');
  }

  const p3 = polarToCartesian(cx, cy, innerR, endAngle);
  const p4 = polarToCartesian(cx, cy, innerR, startAngle);
  return [
    `M${p1.x} ${p1.y}`,
    `A${r1(outerR)} ${r1(outerR)} 0 ${largeArc} 1 ${p2.x} ${p2.y}`,
    `L${p3.x} ${p3.y}`,
    `A${r1(innerR)} ${r1(innerR)} 0 ${largeArc} 0 ${p4.x} ${p4.y}`,
    'Z',
  ].join(' ');
}

interface WebPointerEventLike {
  clientX: number;
  clientY: number;
  pointerId?: number;
  currentTarget?: {
    getBoundingClientRect?: () => { left: number; top: number };
    setPointerCapture?: (id: number) => void;
    releasePointerCapture?: (id: number) => void;
  };
  preventDefault?: () => void;
}

/**
 * Crisp SVG Pie / Ring-Pie chart with fluid 60fps damped wedge pop/dim animations
 * and hold-only (or tap-and-hold) drag scrubbing across Web and Native.
 */
export const PieChart = memo(function PieChart({
  slices,
  size = 140,
  innerRadiusRatio = 0,
  selectedIndex = null,
  interactionMode = 'hold',
  onSelect,
  onChangeSelection,
  onScrubChange,
  centerTitle,
  centerSubtitle,
}: {
  slices: readonly PieSlice[];
  size?: number;
  innerRadiusRatio?: number;
  selectedIndex?: number | null;
  interactionMode?: 'hold' | 'tap-and-hold';
  onSelect?: (index: number) => void;
  onChangeSelection?: (index: number | null) => void;
  onScrubChange?: (scrubbing: boolean) => void;
  centerTitle?: string;
  centerSubtitle?: string;
}) {
  const { colors } = useTheme();
  const [holding, setHolding] = useState(false);

  const { total, geometry } = useMemo(() => {
    const positive = slices.filter((item) => item.value > 0);
    const sum = positive.reduce((acc, item) => acc + item.value, 0);
    let cursor = 0;
    const segments = positive.map((slice, idx) => {
      const angle = sum > 0 ? (slice.value / sum) * 360 : 0;
      const startAngle = cursor;
      const endAngle = cursor + angle;
      cursor = endAngle;
      const midAngle = (startAngle + endAngle) / 2;
      return { slice, idx, startAngle, endAngle, angle, midAngle };
    });
    return { total: sum, geometry: segments };
  }, [slices]);

  const interactive = Boolean((onChangeSelection || onSelect) && total > 0);
  const pad = interactive ? 8 : 2;
  const cx = size / 2;
  const cy = size / 2;
  const outerR = size / 2 - pad;
  const innerR = innerRadiusRatio > 0 ? outerR * Math.min(0.8, innerRadiusRatio) : 0;

  // Cushioned tactile lift on the whole diagram while holding.
  const holdScale = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    Animated.spring(holdScale, {
      toValue: holding ? 1.035 : 1,
      damping: 16,
      stiffness: 260,
      useNativeDriver: NATIVE_DRIVER,
    }).start();
  }, [holding, holdScale]);

  // Frame-rate independent smooth exponential interpolation for per-wedge pop & dim.
  const sliceCount = geometry.length;
  const animRef = useRef<{ pops: number[]; dims: number[] }>({
    pops: new Array(sliceCount).fill(0),
    dims: new Array(sliceCount).fill(0),
  });
  if (animRef.current.pops.length !== sliceCount) {
    animRef.current = {
      pops: Array.from({ length: sliceCount }, (_, i) => (selectedIndex === i ? 1 : 0)),
      dims: Array.from({ length: sliceCount }, (_, i) => (selectedIndex !== null && selectedIndex !== i ? 1 : 0)),
    };
  }
  const [wedgeAnim, setWedgeAnim] = useState(() => ({
    pops: [...animRef.current.pops],
    dims: [...animRef.current.dims],
  }));

  useEffect(() => {
    if (sliceCount === 0) return;
    let rafId: number | null = null;
    let lastTime = Date.now();

    const step = () => {
      const now = Date.now();
      const dt = Math.min(32, Math.max(1, now - lastTime));
      lastTime = now;
      const alpha = 1 - Math.exp(-dt / 65);
      const { pops, dims } = animRef.current;
      let moving = false;

      for (let i = 0; i < sliceCount; i += 1) {
        const targetPop = selectedIndex === i ? 1 : 0;
        const targetDim = selectedIndex !== null && selectedIndex !== i ? 1 : 0;
        const nextPop = pops[i] + (targetPop - pops[i]) * alpha;
        const nextDim = dims[i] + (targetDim - dims[i]) * alpha;

        if (Math.abs(targetPop - nextPop) > 0.004 || Math.abs(targetDim - nextDim) > 0.004) {
          pops[i] = nextPop;
          dims[i] = nextDim;
          moving = true;
        } else {
          pops[i] = targetPop;
          dims[i] = targetDim;
        }
      }

      setWedgeAnim({ pops: [...pops], dims: [...dims] });
      if (moving) rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, [selectedIndex, sliceCount]);

  const boxRef = useRef<View | null>(null);
  const geometryRef = useRef(geometry);
  geometryRef.current = geometry;
  const selectedRef = useRef(selectedIndex);
  selectedRef.current = selectedIndex;
  const modeRef = useRef(interactionMode);
  modeRef.current = interactionMode;
  const onChangeRef = useRef(onChangeSelection);
  onChangeRef.current = onChangeSelection;
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;
  const onScrubRef = useRef(onScrubChange);
  onScrubRef.current = onScrubChange;
  const sizeRef = useRef(size);
  sizeRef.current = size;
  const ratioRef = useRef(innerRadiusRatio);
  ratioRef.current = innerRadiusRatio;

  const holdTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const clearHoldTimer = () => {
    if (holdTimerRef.current !== null) {
      clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  };
  useEffect(() => () => clearHoldTimer(), []);

  const gestureState = useRef({
    pressed: false,
    engaged: false,
    moved: false,
    startX: 0,
    startY: 0,
    currentX: 0,
    currentY: 0,
    initialSelected: null as number | null,
    initialHit: null as number | null,
    lastEmitted: null as number | null,
    originX: 0,
    originY: 0,
  });

  const emitSelection = (nextIndex: number | null) => {
    if (nextIndex !== gestureState.current.lastEmitted && nextIndex !== null) {
      tapSelection();
    }
    gestureState.current.lastEmitted = nextIndex;
    if (onChangeRef.current) {
      onChangeRef.current(nextIndex);
      return;
    }
    if (nextIndex !== null && nextIndex !== selectedRef.current) {
      onSelectRef.current?.(nextIndex);
    } else if (nextIndex === null && selectedRef.current !== null) {
      onSelectRef.current?.(selectedRef.current);
    }
  };

  const engageHold = (x: number, y: number) => {
    const state = gestureState.current;
    if (!state.pressed || state.engaged) return;
    state.engaged = true;
    setHolding(true);
    onScrubRef.current?.(true);
    const hit = hitTestPieSlice(x, y, sizeRef.current, ratioRef.current, geometryRef.current, true);
    if (hit !== null) emitSelection(hit);
  };

  const startPress = (x: number, y: number) => {
    clearHoldTimer();
    const hit = hitTestPieSlice(x, y, sizeRef.current, ratioRef.current, geometryRef.current, false);
    if (hit === null && modeRef.current === 'hold') return;

    const prevSelected = selectedRef.current;
    gestureState.current = {
      ...gestureState.current,
      pressed: true,
      engaged: false,
      moved: false,
      startX: x,
      startY: y,
      currentX: x,
      currentY: y,
      initialSelected: prevSelected,
      initialHit: hit,
      lastEmitted: prevSelected,
    };

    if (modeRef.current === 'tap-and-hold') {
      engageHold(x, y);
      return;
    }

    holdTimerRef.current = setTimeout(() => {
      holdTimerRef.current = null;
      engageHold(gestureState.current.currentX, gestureState.current.currentY);
    }, HOLD_DELAY_MS);
  };

  const movePress = (x: number, y: number) => {
    const state = gestureState.current;
    if (!state.pressed) return;
    state.currentX = x;
    state.currentY = y;

    if (!state.moved && Math.hypot(x - state.startX, y - state.startY) > DRAG_THRESHOLD) {
      state.moved = true;
      clearHoldTimer();
      engageHold(x, y);
    }

    if (state.engaged) {
      const hit = hitTestPieSlice(x, y, sizeRef.current, ratioRef.current, geometryRef.current, true);
      if (hit !== null && hit !== state.lastEmitted) {
        emitSelection(hit);
      }
    }
  };

  const endPress = () => {
    clearHoldTimer();
    const state = gestureState.current;
    if (!state.pressed) return;
    const wasEngaged = state.engaged;
    const wasMoved = state.moved;
    const hit = state.initialHit;
    const wasSelected = state.initialSelected;
    state.pressed = false;
    state.engaged = false;
    state.moved = false;
    setHolding(false);

    if (wasEngaged) {
      onScrubRef.current?.(false);
    }

    if (modeRef.current === 'hold') {
      if (wasEngaged) emitSelection(null);
      return;
    }

    if (!wasMoved) {
      if (hit === null && wasSelected !== null) emitSelection(null);
      else if (hit !== null && hit === wasSelected) emitSelection(null);
    }
  };

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => Platform.OS !== 'web' && Boolean((onChangeRef.current || onSelectRef.current) && geometryRef.current.length > 0),
        onMoveShouldSetPanResponder: () => Platform.OS !== 'web' && Boolean((onChangeRef.current || onSelectRef.current) && geometryRef.current.length > 0),
        onPanResponderTerminationRequest: () => !gestureState.current.engaged,
        onPanResponderGrant: (evt) => {
          const { locationX, locationY, pageX, pageY } = evt.nativeEvent;
          gestureState.current.originX = pageX - locationX;
          gestureState.current.originY = pageY - locationY;
          boxRef.current?.measureInWindow((wx, wy) => {
            if (Number.isFinite(wx) && Number.isFinite(wy)) {
              gestureState.current.originX = wx;
              gestureState.current.originY = wy;
            }
          });
          startPress(locationX, locationY);
        },
        onPanResponderMove: (evt) => {
          const { pageX, pageY } = evt.nativeEvent;
          movePress(pageX - gestureState.current.originX, pageY - gestureState.current.originY);
        },
        onPanResponderRelease: () => endPress(),
        onPanResponderTerminate: () => endPress(),
      }),
    [],
  );

  const webPointerProps: Record<string, unknown> = Platform.OS === 'web' && interactive
    ? {
      onPointerDown: (event: WebPointerEventLike) => {
        const rect = event.currentTarget?.getBoundingClientRect?.();
        if (!rect) return;
        if (typeof event.pointerId === 'number') {
          try { event.currentTarget?.setPointerCapture?.(event.pointerId); } catch {}
        }
        event.preventDefault?.();
        startPress(event.clientX - rect.left, event.clientY - rect.top);
      },
      onPointerMove: (event: WebPointerEventLike) => {
        if (!gestureState.current.pressed) return;
        const rect = event.currentTarget?.getBoundingClientRect?.();
        if (!rect) return;
        movePress(event.clientX - rect.left, event.clientY - rect.top);
      },
      onPointerUp: (event: WebPointerEventLike) => {
        if (typeof event.pointerId === 'number') {
          try { event.currentTarget?.releasePointerCapture?.(event.pointerId); } catch {}
        }
        endPress();
      },
      onPointerCancel: (event: WebPointerEventLike) => {
        if (typeof event.pointerId === 'number') {
          try { event.currentTarget?.releasePointerCapture?.(event.pointerId); } catch {}
        }
        endPress();
      },
    }
    : {};

  return (
    <View
      ref={boxRef}
      collapsable={false}
      accessible={interactive}
      accessibilityRole={interactive ? 'adjustable' : undefined}
      accessibilityLabel={centerSubtitle ? `${centerSubtitle} ${centerTitle ?? ''}`.trim() : 'Diagram pie'}
      {...(Platform.OS !== 'web' && interactive ? panResponder.panHandlers : {})}
      {...webPointerProps}
      style={[
        { width: size, height: size },
        Platform.OS === 'web' && interactive ? ({ touchAction: 'none', userSelect: 'none', cursor: holding ? 'grabbing' : 'grab' } as object) : null,
      ]}
    >
      <Animated.View style={{ width: size, height: size, transform: [{ scale: holdScale }] }}>
        <Svg width={size} height={size}>
          {total <= 0 ? (
            innerR > 0 ? (
              <Circle
                cx={cx}
                cy={cy}
                r={(outerR + innerR) / 2}
                stroke={colors.bgInput}
                strokeWidth={outerR - innerR}
                fill="none"
              />
            ) : (
              <Circle cx={cx} cy={cy} r={outerR} fill={colors.bgInput} />
            )
          ) : geometry.length === 1 ? (
            innerR > 0 ? (
              <Circle
                cx={cx}
                cy={cy}
                r={(outerR + innerR) / 2}
                stroke={geometry[0].slice.color}
                strokeWidth={outerR - innerR}
                fill="none"
              />
            ) : (
              <Circle
                cx={cx}
                cy={cy}
                r={outerR}
                fill={geometry[0].slice.color}
              />
            )
          ) : (
            geometry.map(({ slice, idx, startAngle, endAngle, angle, midAngle }) => {
              if (angle < 0.2) return null;
              const pop = wedgeAnim.pops[idx] ?? 0;
              const dim = wedgeAnim.dims[idx] ?? 0;
              const shift = pop > 0.004 ? polarToCartesian(0, 0, 6 * pop, midAngle) : { x: 0, y: 0 };
              const d = wedgePath(cx, cy, outerR, innerR, startAngle, Math.min(endAngle, startAngle + 359.9));
              return (
                <G key={slice.id ?? slice.label} translateX={shift.x} translateY={shift.y}>
                  <Path
                    d={d}
                    fill={slice.color}
                    fillOpacity={1 - dim * 0.62}
                    stroke={colors.bgCardSolid}
                    strokeWidth={2}
                    strokeLinejoin="round"
                  />
                </G>
              );
            })
          )}
        </Svg>
      </Animated.View>

      {innerR > 0 && (centerTitle || centerSubtitle) && (
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.center, { paddingHorizontal: Math.max(10, size * 0.2) }]}>
          {!!centerTitle && (
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              style={[styles.centerTitle, { color: colors.textPrimary, fontSize: Math.max(12, Math.round(size * 0.115)) }]}
            >
              {centerTitle}
            </Text>
          )}
          {!!centerSubtitle && (
            <Text
              numberOfLines={1}
              style={[styles.centerSub, { color: colors.textSecondary, fontSize: Math.max(9.5, Math.round(size * 0.075)) }]}
            >
              {centerSubtitle}
            </Text>
          )}
        </View>
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
  centerTitle: { fontFamily: fonts.display, fontVariant: ['tabular-nums'], letterSpacing: -0.3, textAlign: 'center' },
  centerSub: { fontFamily: fonts.medium, marginTop: 1, textAlign: 'center' },
});
