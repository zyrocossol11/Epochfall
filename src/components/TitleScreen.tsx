import React, { useEffect, useRef } from 'react';
import { GAME_BACKDROPS } from '../game/assets';

interface TitleScreenProps {
  hasSave: boolean;
  savedEmpireName?: string;
  savedEpoch?: number;
  savedCycle?: number;
  savedOathstones?: number;
  savedTorments?: number;
  userName?: string | null;
  onStart: (continueExisting: boolean) => void;
  onSignIn: () => void;
  signingIn: boolean;
  authError?: string | null;
}

interface Ember {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  life: number;
  maxLife: number;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  hasSave,
  savedEmpireName,
  savedEpoch,
  savedCycle,
  savedOathstones,
  savedTorments,
  userName,
  onStart,
  onSignIn,
  signingIn,
  authError,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onStart(hasSave);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [hasSave, onStart]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return;

    const pool: Ember[] = Array.from({ length: 34 }, () => ({
      x: 0.45 + Math.random() * 0.55,
      y: 0.4 + Math.random() * 0.6,
      vx: -0.008 - Math.random() * 0.012,
      vy: -0.018 - Math.random() * 0.025,
      size: Math.random() > 0.65 ? 3 : 2,
      alpha: 0.25 + Math.random() * 0.55,
      life: Math.random() * 6,
      maxLife: 4 + Math.random() * 5,
    }));

    let raf = 0;
    let last = performance.now();

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      ctx.clearRect(0, 0, w, h);

      for (let i = 0; i < pool.length; i++) {
        const p = pool[i];
        p.life += dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.life >= p.maxLife || p.y < 0.05 || p.x < 0.15) {
          p.x = 0.48 + Math.random() * 0.52;
          p.y = 0.62 + Math.random() * 0.38;
          p.life = 0;
        }
        const fade = Math.sin((p.life / p.maxLife) * Math.PI);
        ctx.fillStyle = `rgba(236, 165, 68, ${(p.alpha * fade).toFixed(3)})`;
        ctx.fillRect(Math.round(p.x * w), Math.round(p.y * h), p.size, p.size);
      }
      raf = window.requestAnimationFrame(tick);
    };
    raf = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, []);

  return (
    <div className="relative min-h-screen w-full overflow-hidden bg-[#141A24] text-[#F1F5F9] flex flex-col justify-between">
      <img
        src={GAME_BACKDROPS.title}
        alt="Epochfall terraced citadel overlooking a misty valley and the awakened obsidian serpent"
        referrerPolicy="no-referrer"
        className="absolute inset-0 h-full w-full object-cover object-[70%_55%] pixel-art select-none"
      />
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'linear-gradient(102deg, rgba(12, 16, 23, 0.86) 0%, rgba(12, 16, 23, 0.58) 38%, rgba(12, 16, 23, 0.12) 72%, rgba(12, 16, 23, 0.32) 100%)',
        }}
      />
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="absolute inset-0 h-full w-full pointer-events-none"
      />

      {/* Asymmetric upper-left focal lockup anchored over twilight sky negative space */}
      <main className="relative z-10 w-full max-w-7xl mx-auto px-6 sm:px-12 pt-14 sm:pt-20 md:pt-24 flex-1 flex flex-col justify-start">
        <div className="max-w-md space-y-6">
          <div className="space-y-4">
            {/* Bespoke inline SVG crest emblem: eclipsed bronze sun above three-spire citadel crown */}
            <svg
              width="52"
              height="52"
              viewBox="0 0 64 64"
              fill="none"
              aria-hidden="true"
              className="block"
            >
              <circle cx="32" cy="26" r="15" stroke="#E0912D" strokeWidth="3" />
              <circle cx="32" cy="26" r="10.5" fill="#121721" />
              <path d="M12 49L20 35L26 40.5L32 28.5L38 40.5L44 35L52 49H12Z" fill="#E0912D" />
              <rect x="14" y="52.5" width="36" height="3" fill="#F1F5F9" />
            </svg>

            <h1 className="font-display text-5xl sm:text-6xl font-bold tracking-[0.06em] text-[#F8FAFC] leading-none hud-text-shadow">
              Epochfall
            </h1>
            <p className="text-[15px] sm:text-base leading-relaxed text-[#CBD5E1] max-w-sm">
              Endure ash winters, parry relentless gatekeepers, and claim Oathstones across punishing cycles.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-3 pt-1">
            {hasSave ? (
              <>
                <button
                  type="button"
                  data-start="true"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onStart(true);
                  }}
                  className="min-h-[46px] px-6 py-3 rounded-lg bg-[#E0912D] hover:bg-[#C87B1B] text-[#0E1116] font-semibold text-sm tracking-tight pressable whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Continue Empire
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onStart(false);
                  }}
                  className="min-h-[46px] px-5 py-3 rounded-lg bg-[#161B22]/90 hover:bg-[#1E2530] border border-[#3B4454] text-[#F1F5F9] font-semibold text-sm pressable whitespace-nowrap shrink-0 cursor-pointer"
                >
                  New Empire
                </button>
              </>
            ) : (
              <button
                type="button"
                data-start="true"
                onClick={(e) => {
                  e.currentTarget.blur();
                  onStart(false);
                }}
                className="min-h-[46px] px-7 py-3 rounded-lg bg-[#E0912D] hover:bg-[#C87B1B] text-[#0E1116] font-semibold text-sm tracking-tight pressable whitespace-nowrap shrink-0 cursor-pointer"
              >
                Start Empire
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-[#CBD5E1]">
            {hasSave && savedEmpireName ? (
              <>
                <span className="font-ledger">
                  {savedEmpireName} · Ep.{savedEpoch ?? 1} · Cycle {savedCycle ?? 1}
                  {(savedOathstones ?? 0) > 0 ? ` · ${savedOathstones} Oath` : ''}
                  {(savedTorments ?? 0) > 0 ? ` · T${savedTorments}` : ''}
                </span>
                <span aria-hidden="true" className="text-[#64748B]">
                  ·
                </span>
              </>
            ) : null}
            {userName ? (
              <span>Signed in as {userName}</span>
            ) : (
              <button
                type="button"
                disabled={signingIn}
                onClick={onSignIn}
                className="underline underline-offset-4 decoration-[#94A3B8] hover:text-white hover:decoration-white transition-colors py-1 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
              >
                {signingIn ? 'Signing in...' : 'Sign in with Google for cloud sync'}
              </button>
            )}
          </div>
          {authError ? (
            <p role="alert" className="text-xs text-amber-300 leading-relaxed max-w-sm">
              {authError}
            </p>
          ) : null}
        </div>
      </main>

      <div className="relative z-10 w-full max-w-7xl mx-auto px-6 sm:px-12 pb-6 pt-4">
        <p className="text-xs font-ledger text-[#CBD5E1]/85 hud-text-shadow">
          Enter Start · Space Gather / Deflect · Q/E Stance · F Flask · P Pause · T Focus
        </p>
      </div>
    </div>
  );
};
