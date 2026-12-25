import { useEffect, useRef, useState } from 'react';
import { MoveHorizontal, Pause, Play } from 'lucide-react';

interface SpinViewer360Props {
  frames: string[];
  alt: string;
  compact?: boolean;
}

export default function SpinViewer360({ frames, alt, compact = false }: SpinViewer360Props) {
  const [frameIndex, setFrameIndex] = useState(0);
  const [autoSpin, setAutoSpin] = useState(true);
  const dragRef = useRef<{ active: boolean; startX: number; startIdx: number }>({
    active: false,
    startX: 0,
    startIdx: 0,
  });

  const count = frames.length;

  useEffect(() => {
    setFrameIndex(0);
  }, [count]);

  useEffect(() => {
    if (!autoSpin || count <= 1) return;
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const timer = window.setInterval(() => {
      if (!dragRef.current.active) {
        setFrameIndex((prev) => (prev + 1) % count);
      }
    }, 150);
    return () => window.clearInterval(timer);
  }, [autoSpin, count]);

  if (count === 0) return null;

  const currentSrc = frames[frameIndex % count] || frames[0];

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = { active: true, startX: e.clientX, startIdx: frameIndex };
    setAutoSpin(false);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active || count <= 1) return;
    const dx = e.clientX - dragRef.current.startX;
    const pxPerFrame = compact ? 14 : 20;
    const deltaFrames = Math.round(dx / pxPerFrame);
    const next = ((dragRef.current.startIdx - deltaFrames) % count + count) % count;
    if (next !== frameIndex) setFrameIndex(next);
  };

  const handlePointerUp = () => {
    dragRef.current.active = false;
  };

  return (
    <div
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      className="relative h-full w-full overflow-hidden bg-[#14110f] select-none touch-pan-y cursor-grab active:cursor-grabbing"
      aria-label={`Interactive 360 degree view of ${alt}`}
    >
      <img
        src={currentSrc}
        alt={alt}
        draggable={false}
        referrerPolicy="no-referrer"
        className="h-full w-full object-cover pointer-events-none"
      />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#14110f]/70 via-transparent to-transparent" />

      {/* Top-right spin cue */}
      <div className="pointer-events-none absolute top-4 right-4 inline-flex items-center gap-1.5 rounded-md border border-white/15 bg-[#14110f]/80 px-2.5 py-1 text-[11px] font-medium text-[#e8dfd5]">
        <MoveHorizontal className="h-3.5 w-3.5 text-[#d6b07c]" />
        <span>Drag to spin 360°</span>
      </div>

      {/* Minimal bottom control bar */}
      <div
        onPointerDown={(e) => e.stopPropagation()}
        className="absolute bottom-3 left-1/2 -translate-x-1/2 inline-flex items-center gap-2 rounded-lg border border-white/12 bg-[#1a1512]/90 px-3 py-1.5 text-[11px] text-[#f4ede4]"
      >
        <button
          type="button"
          onClick={() => setAutoSpin((v) => !v)}
          className="inline-flex items-center gap-1 font-medium text-[#f4ede4] hover:text-[#d6b07c]"
        >
          {autoSpin ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
          <span>{autoSpin ? 'Pause' : 'Auto-spin'}</span>
        </button>
        <span className="text-white/25">|</span>
        <span className="tabular-nums text-[#c9beb2]">
          {frameIndex + 1} / {count}
        </span>
      </div>
    </div>
  );
}
