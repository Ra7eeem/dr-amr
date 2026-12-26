'use client';

import React, { useState, useEffect, useRef } from 'react';
import { Play, Pause, SkipBack, SkipForward } from 'lucide-react';

interface DicomCinePlayerProps {
  frames: string[];
  fps?: number;
  title?: string;
  maxHeightClass?: string;
  autoPlay?: boolean;
}

/**
 * Interactive Ultrasound DICOM Cine Loop Player
 * Plays multi-frame DICOM sequences smoothly with Play/Pause, Scrubber, Frame-step, and Speed control.
 */
export function DicomCinePlayer({
  frames,
  fps = 15,
  title,
  maxHeightClass = 'max-h-60',
  autoPlay = true,
}: DicomCinePlayerProps) {
  const [frameIdx, setFrameIdx] = useState(0);
  const [isPlaying, setIsPlaying] = useState(autoPlay && frames.length > 1);
  const [speed, setSpeed] = useState<0.5 | 1 | 2>(1);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    setFrameIdx(0);
    setIsPlaying(autoPlay && frames.length > 1);
  }, [frames, autoPlay]);

  useEffect(() => {
    if (!isPlaying || frames.length <= 1) return;
    const intervalMs = Math.max(20, Math.round(1000 / Math.max(2, fps * speed)));
    timerRef.current = window.setInterval(() => {
      setFrameIdx((prev) => (prev + 1) % frames.length);
    }, intervalMs);
    return () => {
      if (timerRef.current !== null) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [isPlaying, frames.length, fps, speed]);

  if (!frames || frames.length === 0) return null;

  const safeIdx = Math.min(frameIdx, frames.length - 1);

  return (
    <div className="w-full flex flex-col bg-black select-none">
      <div className={`relative w-full flex items-center justify-center bg-black ${maxHeightClass} overflow-hidden`}>
        <img
          src={frames[safeIdx]}
          alt={title || `DICOM frame ${safeIdx + 1}`}
          className={`w-full ${maxHeightClass} object-contain`}
          draggable={false}
        />
        <span
          dir="ltr"
          className="absolute top-2 right-2 px-2 py-0.5 rounded-md bg-black/70 text-cyan-300 text-[10px] font-mono font-bold border border-cyan-500/40"
        >
          DICOM Cine • {safeIdx + 1}/{frames.length}
        </span>
      </div>

      {frames.length > 1 && (
        <div
          dir="ltr"
          className="flex items-center gap-2 px-3 py-1.5 bg-slate-900 border-t border-slate-800 text-white"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            onClick={() => setIsPlaying((p) => !p)}
            className="p-1 rounded-md bg-cyan-600 hover:bg-cyan-500 text-white cursor-pointer"
            title={isPlaying ? 'إيقاف مؤقت' : 'تشغيل'}
          >
            {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
          </button>

          <button
            type="button"
            onClick={() => {
              setIsPlaying(false);
              setFrameIdx((prev) => (prev - 1 + frames.length) % frames.length);
            }}
            className="p-1 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
            title="الفريم السابق"
          >
            <SkipBack className="w-3 h-3" />
          </button>

          <input
            type="range"
            min={0}
            max={frames.length - 1}
            value={safeIdx}
            onChange={(e) => {
              setIsPlaying(false);
              setFrameIdx(Number(e.target.value));
            }}
            className="flex-1 accent-cyan-400 cursor-pointer h-1.5"
          />

          <button
            type="button"
            onClick={() => {
              setIsPlaying(false);
              setFrameIdx((prev) => (prev + 1) % frames.length);
            }}
            className="p-1 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
            title="الفريم التالي"
          >
            <SkipForward className="w-3 h-3" />
          </button>

          <button
            type="button"
            onClick={() => setSpeed((s) => (s === 1 ? 0.5 : s === 0.5 ? 2 : 1))}
            className="px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-[10px] font-mono font-bold text-cyan-300 cursor-pointer"
            title="سرعة العرض"
          >
            {speed}x
          </button>
        </div>
      )}
    </div>
  );
}
