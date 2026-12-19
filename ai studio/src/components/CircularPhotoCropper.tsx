import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Icon } from './DocBadges';

const CROP_VIEWPORT_SIZE = 280;
const EXPORT_SIZE = 512;

interface Transform {
  scale: number;
  x: number;
  y: number;
  rotation: number; // 0, 90, 180, 270
}

function getTouchDistance(t1: Touch, t2: Touch) {
  return Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
}

export function CircularPhotoCropper({
  imageSrc,
  onCancel,
  onApply,
}: {
  imageSrc: string;
  onCancel: () => void;
  onApply: (croppedDataUrl: string) => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const [naturalSize, setNaturalSize] = useState<{ w: number; h: number } | null>(null);
  const [transform, setTransform] = useState<Transform>({
    scale: 1,
    x: 0,
    y: 0,
    rotation: 0,
  });
  const [isInteracting, setIsInteracting] = useState(false);

  const dragRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(null);
  const pinchRef = useRef<{ startDist: number; startScale: number } | null>(null);
  const transformRef = useRef<Transform>(transform);
  transformRef.current = transform;

  // Load image dimensions
  useEffect(() => {
    let cancelled = false;
    const img = new Image();
    img.onload = () => {
      if (cancelled) return;
      imgRef.current = img;
      setNaturalSize({ w: img.naturalWidth || 1, h: img.naturalHeight || 1 });
      setTransform({ scale: 1, x: 0, y: 0, rotation: 0 });
    };
    img.onerror = () => {
      if (!cancelled) onCancel();
    };
    img.src = imageSrc;
    return () => {
      cancelled = true;
    };
  }, [imageSrc, onCancel]);

  // Compute minimum base dimensions so the rotated image covers the circular aperture completely
  const getBaseDisplaySize = useCallback(
    (rot: number) => {
      if (!naturalSize) return { baseW: CROP_VIEWPORT_SIZE, baseH: CROP_VIEWPORT_SIZE };
      const isSwapped = rot % 180 !== 0;
      const effW = isSwapped ? naturalSize.h : naturalSize.w;
      const effH = isSwapped ? naturalSize.w : naturalSize.h;
      const coverScale = Math.max(CROP_VIEWPORT_SIZE / effW, CROP_VIEWPORT_SIZE / effH);
      return {
        baseW: effW * coverScale,
        baseH: effH * coverScale,
        natCoverScale: coverScale,
      };
    },
    [naturalSize]
  );

  // Clamp pan offsets so the circular viewport never exposes empty background
  const clampTransform = useCallback(
    (next: Transform): Transform => {
      const clampedScale = Math.max(1, Math.min(4, next.scale));
      const { baseW, baseH } = getBaseDisplaySize(next.rotation);
      const maxX = Math.max(0, (baseW * clampedScale - CROP_VIEWPORT_SIZE) / 2);
      const maxY = Math.max(0, (baseH * clampedScale - CROP_VIEWPORT_SIZE) / 2);
      return {
        ...next,
        scale: clampedScale,
        x: Math.max(-maxX, Math.min(maxX, next.x)),
        y: Math.max(-maxY, Math.min(maxY, next.y)),
      };
    },
    [getBaseDisplaySize]
  );

  // Non-passive touch & wheel listeners so pinch-to-zoom inside cropper feels native (like Telegram)
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const delta = -e.deltaY * 0.0022;
      setTransform((prev) => clampTransform({ ...prev, scale: prev.scale * (1 + delta) }));
    };

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 2) {
        e.preventDefault();
        setIsInteracting(true);
        dragRef.current = null;
        pinchRef.current = {
          startDist: getTouchDistance(e.touches[0], e.touches[1]),
          startScale: transformRef.current.scale,
        };
      } else if (e.touches.length === 1) {
        e.preventDefault();
        setIsInteracting(true);
        pinchRef.current = null;
        dragRef.current = {
          startX: e.touches[0].clientX,
          startY: e.touches[0].clientY,
          origX: transformRef.current.x,
          origY: transformRef.current.y,
        };
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length === 2 && pinchRef.current) {
        e.preventDefault();
        const dist = getTouchDistance(e.touches[0], e.touches[1]);
        const ratio = dist / Math.max(1, pinchRef.current.startDist);
        const nextScale = pinchRef.current.startScale * ratio;
        setTransform((prev) => clampTransform({ ...prev, scale: nextScale }));
      } else if (e.touches.length === 1 && dragRef.current) {
        e.preventDefault();
        const dx = e.touches[0].clientX - dragRef.current.startX;
        const dy = e.touches[0].clientY - dragRef.current.startY;
        const origX = dragRef.current.origX;
        const origY = dragRef.current.origY;
        setTransform((prev) => clampTransform({ ...prev, x: origX + dx, y: origY + dy }));
      }
    };

    const onTouchEnd = () => {
      if (pinchRef.current || dragRef.current) {
        pinchRef.current = null;
        dragRef.current = null;
        setIsInteracting(false);
      }
    };

    el.addEventListener('wheel', onWheel, { passive: false });
    el.addEventListener('touchstart', onTouchStart, { passive: false });
    el.addEventListener('touchmove', onTouchMove, { passive: false });
    el.addEventListener('touchend', onTouchEnd);
    el.addEventListener('touchcancel', onTouchEnd);

    return () => {
      el.removeEventListener('wheel', onWheel);
      el.removeEventListener('touchstart', onTouchStart);
      el.removeEventListener('touchmove', onTouchMove);
      el.removeEventListener('touchend', onTouchEnd);
      el.removeEventListener('touchcancel', onTouchEnd);
    };
  }, [clampTransform]);

  // Escape to cancel
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onCancel]);

  const handleMouseDown = (e: React.MouseEvent) => {
    e.preventDefault();
    setIsInteracting(true);
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: transform.x,
      origY: transform.y,
    };

    const onMove = (ev: MouseEvent) => {
      if (!dragRef.current) return;
      const dx = ev.clientX - dragRef.current.startX;
      const dy = ev.clientY - dragRef.current.startY;
      const origX = dragRef.current.origX;
      const origY = dragRef.current.origY;
      setTransform((prev) => clampTransform({ ...prev, x: origX + dx, y: origY + dy }));
    };

    const onUp = () => {
      dragRef.current = null;
      setIsInteracting(false);
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const handleRotate = () => {
    setTransform((prev) => {
      const nextRot = (prev.rotation + 90) % 360;
      return clampTransform({ ...prev, rotation: nextRot, x: 0, y: 0 });
    });
  };

  const handleReset = () => {
    setTransform({ scale: 1, x: 0, y: 0, rotation: 0 });
  };

  const handleApply = () => {
    const img = imgRef.current;
    if (!img || !naturalSize) return;

    const canvas = document.createElement('canvas');
    canvas.width = EXPORT_SIZE;
    canvas.height = EXPORT_SIZE;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Export high-res square matching exact circular aperture
    const ratio = EXPORT_SIZE / CROP_VIEWPORT_SIZE;
    const { natCoverScale = 1 } = getBaseDisplaySize(transform.rotation);
    const drawScale = natCoverScale * transform.scale * ratio;

    ctx.fillStyle = '#0F1115';
    ctx.fillRect(0, 0, EXPORT_SIZE, EXPORT_SIZE);

    ctx.save();
    ctx.translate(EXPORT_SIZE / 2 + transform.x * ratio, EXPORT_SIZE / 2 + transform.y * ratio);
    ctx.rotate((transform.rotation * Math.PI) / 180);
    ctx.scale(drawScale, drawScale);
    ctx.drawImage(img, -naturalSize.w / 2, -naturalSize.h / 2, naturalSize.w, naturalSize.h);
    ctx.restore();

    const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
    onApply(dataUrl);
  };

  // Unrotated natural cover dimensions scaled to fit cleanly before CSS rotate()
  const rawCoverScale = naturalSize
    ? (() => {
        const isSwapped = transform.rotation % 180 !== 0;
        const effW = isSwapped ? naturalSize.h : naturalSize.w;
        const effH = isSwapped ? naturalSize.w : naturalSize.h;
        return Math.max(CROP_VIEWPORT_SIZE / effW, CROP_VIEWPORT_SIZE / effH);
      })()
    : 1;

  const imgW = naturalSize ? naturalSize.w * rawCoverScale : CROP_VIEWPORT_SIZE;
  const imgH = naturalSize ? naturalSize.h * rawCoverScale : CROP_VIEWPORT_SIZE;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Adjust profile photo"
      className="fixed inset-0 z-[80] bg-[#0B0D12] text-white flex flex-col select-none animate-fade-in"
    >
      {/* Top Bar */}
      <div className="h-14 px-4 flex items-center justify-between border-b border-white/10">
        <button
          type="button"
          onClick={onCancel}
          className="h-9 px-3 rounded-full text-sm font-medium text-white/80 hover:bg-white/10 transition-colors"
        >
          Cancel
        </button>
        <span className="font-title text-sm font-semibold tracking-wide text-white">
          Adjust Profile Photo
        </span>
        <button
          type="button"
          onClick={handleReset}
          className="h-9 px-3 rounded-full text-sm font-medium text-white/75 hover:bg-white/10 transition-colors"
        >
          Reset
        </button>
      </div>

      {/* Circular Crop Stage */}
      <div
        ref={containerRef}
        onMouseDown={handleMouseDown}
        className="flex-1 relative overflow-hidden flex items-center justify-center cursor-grab active:cursor-grabbing touch-none"
      >
        {naturalSize && (
          <img
            src={imageSrc}
            alt="Crop preview"
            draggable={false}
            className="max-w-none pointer-events-none select-none will-change-transform"
            style={{
              width: `${imgW}px`,
              height: `${imgH}px`,
              transform: `translate(${transform.x}px, ${transform.y}px) scale(${transform.scale}) rotate(${transform.rotation}deg)`,
              transition: isInteracting ? 'none' : 'transform 140ms ease-out',
            }}
          />
        )}

        {/* Telegram-style circular mask scrim */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 flex items-center justify-center"
        >
          <div
            className="rounded-full border-2 border-white/90 relative"
            style={{
              width: `${CROP_VIEWPORT_SIZE}px`,
              height: `${CROP_VIEWPORT_SIZE}px`,
              boxShadow: '0 0 0 9999px rgba(11, 13, 18, 0.72)',
            }}
          >
            {/* Subtle alignment grid shown while dragging or zooming */}
            <div
              className={`absolute inset-0 rounded-full overflow-hidden transition-opacity duration-200 ${
                isInteracting ? 'opacity-65' : 'opacity-0'
              }`}
            >
              <div className="absolute left-1/3 top-0 bottom-0 w-px bg-white/70" />
              <div className="absolute left-2/3 top-0 bottom-0 w-px bg-white/70" />
              <div className="absolute top-1/3 left-0 right-0 h-px bg-white/70" />
              <div className="absolute top-2/3 left-0 right-0 h-px bg-white/70" />
            </div>
          </div>
        </div>

        {/* Helper caption */}
        <div className="pointer-events-none absolute bottom-5 left-1/2 -translate-x-1/2 px-3.5 py-1.5 rounded-full bg-black/55 backdrop-blur-sm text-xs text-white/85 whitespace-nowrap">
          Drag to move · Pinch or scroll to zoom
        </div>
      </div>

      {/* Bottom Controls */}
      <div className="px-5 py-4 border-t border-white/10 bg-[#10131A] flex flex-col gap-4 max-w-lg w-full mx-auto">
        <div className="flex items-center gap-3">
          <Icon name="photo_size_select_small" size={18} className="text-white/60 shrink-0" />
          <input
            type="range"
            min={1}
            max={4}
            step={0.01}
            value={transform.scale}
            aria-label="Zoom photo"
            onChange={(e) => {
              const nextScale = Number(e.target.value);
              setTransform((prev) => clampTransform({ ...prev, scale: nextScale }));
            }}
            className="flex-1 accent-[#6B7CFF] h-1.5 bg-white/20 rounded-full cursor-pointer"
          />
          <Icon name="photo_size_select_large" size={18} className="text-white/60 shrink-0" />
        </div>

        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={handleRotate}
            className="h-11 px-4 rounded-full bg-white/10 hover:bg-white/15 text-white inline-flex items-center gap-2 text-sm font-medium transition-colors"
          >
            <Icon name="rotate_right" size={19} />
            <span>Rotate</span>
          </button>

          <button
            type="button"
            onClick={handleApply}
            className="h-11 px-6 rounded-full bg-light-primary hover:opacity-95 text-white inline-flex items-center gap-2 text-sm font-semibold shadow-lg transition-all active:scale-[0.98]"
          >
            <Icon name="check" size={19} />
            <span>Apply Photo</span>
          </button>
        </div>
      </div>
    </div>
  );
}
