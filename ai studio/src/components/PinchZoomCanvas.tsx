import React, { useCallback, useEffect, useRef } from 'react';

interface PinchZoomState {
  scale: number;
  x: number;
  y: number;
}

function getTouchDistance(t1: Touch, t2: Touch) {
  return Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
}

function getTouchMidpoint(t1: Touch, t2: Touch) {
  return {
    x: (t1.clientX + t2.clientX) / 2,
    y: (t1.clientY + t2.clientY) / 2,
  };
}

/**
 * Natural multi-touch pinch-to-zoom, desktop Ctrl/Meta+wheel zoom,
 * double-tap zoom toggle, and single-finger pan when zoomed in.
 */
export function PinchZoomCanvas({
  scale,
  onScaleChange,
  rotationDeg = 0,
  minScale = 1,
  maxScale = 4,
  disabled = false,
  className = '',
  children,
}: {
  scale: number;
  onScaleChange: (scale: number) => void;
  rotationDeg?: number;
  minScale?: number;
  maxScale?: number;
  disabled?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const stateRef = useRef<PinchZoomState>({ scale, x: 0, y: 0 });
  const pinchRef = useRef<{
    startDist: number;
    startScale: number;
    startMidX: number;
    startMidY: number;
    origX: number;
    origY: number;
  } | null>(null);
  const panRef = useRef<{
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);
  const lastTapRef = useRef<{ time: number; x: number; y: number } | null>(null);
  const interactingRef = useRef(false);

  const applyTransform = useCallback(
    (next: PinchZoomState, animate = false) => {
      const el = contentRef.current;
      stateRef.current = next;
      if (!el) return;
      el.style.transition = animate ? 'transform 180ms cubic-bezier(0.2, 0.8, 0.2, 1)' : 'none';
      el.style.transform = `translate3d(${next.x}px, ${next.y}px, 0) scale(${next.scale}) rotate(${rotationDeg}deg)`;
    },
    [rotationDeg]
  );

  const clampPan = useCallback((s: number, x: number, y: number) => {
    const vp = viewportRef.current;
    const content = contentRef.current;
    if (!vp || !content || s <= 1.01) return { x: 0, y: 0 };
    const vpW = vp.clientWidth;
    const vpH = vp.clientHeight;
    const contentW = content.offsetWidth * s;
    const contentH = content.offsetHeight * s;
    const maxX = Math.max(0, (contentW - vpW) / 2 + 48);
    const maxY = Math.max(0, (contentH - vpH) / 2 + 48);
    return {
      x: Math.max(-maxX, Math.min(maxX, x)),
      y: Math.max(-maxY, Math.min(maxY, y)),
    };
  }, []);

  // Sync external resets (e.g., user taps Reset pill or switches document)
  useEffect(() => {
    if (Math.abs(scale - stateRef.current.scale) > 0.005) {
      const clampedScale = Math.max(minScale, Math.min(maxScale, scale));
      const nextPos = clampedScale <= 1.01 ? { x: 0, y: 0 } : clampPan(clampedScale, stateRef.current.x, stateRef.current.y);
      applyTransform({ scale: clampedScale, ...nextPos }, true);
    } else {
      applyTransform(stateRef.current, false);
    }
  }, [scale, minScale, maxScale, rotationDeg, applyTransform, clampPan]);

  useEffect(() => {
    const vp = viewportRef.current;
    if (!vp || disabled) return;

    const zoomAroundPoint = (clientX: number, clientY: number, nextScaleRaw: number, animate = false) => {
      const rect = vp.getBoundingClientRect();
      const vpCenterX = rect.left + rect.width / 2;
      const vpCenterY = rect.top + rect.height / 2;
      const prev = stateRef.current;
      const nextScale = Math.max(minScale, Math.min(maxScale, nextScaleRaw));
      if (nextScale <= 1.01) {
        applyTransform({ scale: 1, x: 0, y: 0 }, animate);
        onScaleChange(1);
        return;
      }
      const ratio = nextScale / prev.scale;
      const cursorOffsetX = clientX - vpCenterX;
      const cursorOffsetY = clientY - vpCenterY;
      const rawX = cursorOffsetX - (cursorOffsetX - prev.x) * ratio;
      const rawY = cursorOffsetY - (cursorOffsetY - prev.y) * ratio;
      const clamped = clampPan(nextScale, rawX, rawY);
      applyTransform({ scale: nextScale, ...clamped }, animate);
      onScaleChange(nextScale);
    };

    const onWheel = (e: WheelEvent) => {
      // Desktop trackpad pinch fires wheel with ctrlKey=true; also allow metaKey+wheel
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        const factor = Math.exp(-e.deltaY * 0.008);
        zoomAroundPoint(e.clientX, e.clientY, stateRef.current.scale * factor, false);
      }
    };

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 2) {
        e.preventDefault();
        interactingRef.current = true;
        panRef.current = null;
        const mid = getTouchMidpoint(e.touches[0], e.touches[1]);
        pinchRef.current = {
          startDist: getTouchDistance(e.touches[0], e.touches[1]),
          startScale: stateRef.current.scale,
          startMidX: mid.x,
          startMidY: mid.y,
          origX: stateRef.current.x,
          origY: stateRef.current.y,
        };
      } else if (e.touches.length === 1) {
        const touch = e.touches[0];
        // Detect double-tap to toggle zoom
        const now = Date.now();
        const last = lastTapRef.current;
        if (last && now - last.time < 280 && Math.hypot(touch.clientX - last.x, touch.clientY - last.y) < 28) {
          e.preventDefault();
          lastTapRef.current = null;
          const targetScale = stateRef.current.scale > 1.25 ? 1 : 2.1;
          zoomAroundPoint(touch.clientX, touch.clientY, targetScale, true);
          return;
        }
        lastTapRef.current = { time: now, x: touch.clientX, y: touch.clientY };

        if (stateRef.current.scale > 1.02) {
          // Only hijack 1-finger pan when zoomed in so vertical page scroll works normally at 100%
          const target = e.target as HTMLElement | null;
          if (target?.closest('input, textarea, select, button, a, table, audio, video')) return;
          interactingRef.current = true;
          panRef.current = {
            startX: touch.clientX,
            startY: touch.clientY,
            origX: stateRef.current.x,
            origY: stateRef.current.y,
          };
        }
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length === 2 && pinchRef.current) {
        e.preventDefault();
        const dist = getTouchDistance(e.touches[0], e.touches[1]);
        const mid = getTouchMidpoint(e.touches[0], e.touches[1]);
        const nextScale = Math.max(
          minScale,
          Math.min(maxScale, pinchRef.current.startScale * (dist / Math.max(1, pinchRef.current.startDist)))
        );
        const rect = vp.getBoundingClientRect();
        const vpCenterX = rect.left + rect.width / 2;
        const vpCenterY = rect.top + rect.height / 2;
        const scaleRatio = nextScale / pinchRef.current.startScale;
        const focalX = pinchRef.current.startMidX - vpCenterX;
        const focalY = pinchRef.current.startMidY - vpCenterY;
        const rawX = focalX - (focalX - pinchRef.current.origX) * scaleRatio + (mid.x - pinchRef.current.startMidX);
        const rawY = focalY - (focalY - pinchRef.current.origY) * scaleRatio + (mid.y - pinchRef.current.startMidY);
        const clamped = nextScale <= 1.01 ? { x: 0, y: 0 } : clampPan(nextScale, rawX, rawY);
        applyTransform({ scale: nextScale, ...clamped }, false);
        onScaleChange(nextScale);
      } else if (e.touches.length === 1 && panRef.current && stateRef.current.scale > 1.02) {
        e.preventDefault();
        const dx = e.touches[0].clientX - panRef.current.startX;
        const dy = e.touches[0].clientY - panRef.current.startY;
        const clamped = clampPan(stateRef.current.scale, panRef.current.origX + dx, panRef.current.origY + dy);
        applyTransform({ scale: stateRef.current.scale, ...clamped }, false);
      }
    };

    const onTouchEnd = () => {
      if (pinchRef.current && stateRef.current.scale < 1.04) {
        applyTransform({ scale: 1, x: 0, y: 0 }, true);
        onScaleChange(1);
      }
      pinchRef.current = null;
      panRef.current = null;
      interactingRef.current = false;
    };

    const onDoubleClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('input, textarea, select, button, a, table, audio, video')) return;
      const targetScale = stateRef.current.scale > 1.25 ? 1 : 2;
      zoomAroundPoint(e.clientX, e.clientY, targetScale, true);
    };

    vp.addEventListener('wheel', onWheel, { passive: false });
    vp.addEventListener('touchstart', onTouchStart, { passive: false });
    vp.addEventListener('touchmove', onTouchMove, { passive: false });
    vp.addEventListener('touchend', onTouchEnd);
    vp.addEventListener('touchcancel', onTouchEnd);
    vp.addEventListener('dblclick', onDoubleClick);

    return () => {
      vp.removeEventListener('wheel', onWheel);
      vp.removeEventListener('touchstart', onTouchStart);
      vp.removeEventListener('touchmove', onTouchMove);
      vp.removeEventListener('touchend', onTouchEnd);
      vp.removeEventListener('touchcancel', onTouchEnd);
      vp.removeEventListener('dblclick', onDoubleClick);
    };
  }, [disabled, minScale, maxScale, applyTransform, clampPan, onScaleChange]);

  const handleMouseDown = (e: React.MouseEvent) => {
    if (disabled || stateRef.current.scale <= 1.02 || e.button !== 0) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('input, textarea, select, button, a, table, audio, video')) return;
    const startX = e.clientX;
    const startY = e.clientY;
    const origX = stateRef.current.x;
    const origY = stateRef.current.y;

    const onMove = (ev: MouseEvent) => {
      const clamped = clampPan(stateRef.current.scale, origX + (ev.clientX - startX), origY + (ev.clientY - startY));
      applyTransform({ scale: stateRef.current.scale, ...clamped }, false);
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  return (
    <div
      ref={viewportRef}
      onMouseDown={handleMouseDown}
      className={`w-full overflow-x-hidden flex justify-center ${
        scale > 1.02 ? 'cursor-grab active:cursor-grabbing' : ''
      } ${className}`}
      style={{ touchAction: scale > 1.02 ? 'none' : 'pan-y pinch-zoom' }}
    >
      <div
        ref={contentRef}
        className="w-full origin-center will-change-transform"
      >
        {children}
      </div>
    </div>
  );
}
