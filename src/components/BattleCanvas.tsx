import React, { useEffect, useRef } from 'react';
import { GAME_BACKDROPS } from '../game/assets';
import { STAGES } from '../game/catalog';
import { formatNumber } from '../game/format';
import type { ActiveBattle, EmpireState } from '../game/types';

interface BattleCanvasProps {
  state: EmpireState;
  battle: ActiveBattle | null;
  selectedStageIndex: number;
}

interface Projectile {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  size: number;
}

export const BattleCanvas: React.FC<BattleCanvasProps> = ({ state, battle, selectedStageIndex }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const snapRef = useRef({ state, battle, selectedStageIndex });
  snapRef.current = { state, battle, selectedStageIndex };
  const ghostPlayerRef = useRef(1);
  const ghostEnemyRef = useRef(1);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const frontierImg = new Image();
    const bossImg = new Image();
    let frontierReady = false;
    let bossReady = false;
    frontierImg.onload = () => { frontierReady = true; };
    bossImg.onload = () => { bossReady = true; };
    frontierImg.src = GAME_BACKDROPS.frontier;
    bossImg.src = GAME_BACKDROPS.boss;

    const projectiles: Projectile[] = Array.from({ length: 24 }, () => ({
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      color: '#FDE68A',
      size: 4,
    }));
    let projIdx = 0;
    let volleyTimer = 0;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.imageSmoothingEnabled = false;
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    let raf = 0;
    let last = performance.now();

    const drawFighter = (x: number, y: number, color: string, accent: string, scale = 1, flash = false) => {
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fillRect(x - 4 * scale, y + 1, 10 * scale, 3 * scale);
      ctx.fillStyle = flash ? '#FFFFFF' : '#111827';
      ctx.fillRect(x - 4 * scale, y - 14 * scale, 8 * scale, 15 * scale);
      ctx.fillStyle = flash ? '#FFFFFF' : color;
      ctx.fillRect(x - 3 * scale, y - 13 * scale, 6 * scale, 9 * scale);
      ctx.fillStyle = flash ? '#FFFFFF' : accent;
      ctx.fillRect(x + 2 * scale, y - 12 * scale, 3 * scale, 7 * scale);
    };

    const draw = (now: number) => {
      const dt = reduced ? 0 : Math.min(0.05, (now - last) / 1000);
      last = now;
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      const { state: st, battle: bt, selectedStageIndex: selIdx } = snapRef.current;
      const isBossScene = bt ? bt.isBoss : selIdx === 8;

      const shakeAmt = !reduced && bt ? bt.screenTrauma * bt.screenTrauma * 9 : 0;
      const sx = shakeAmt > 0.2 ? (Math.random() - 0.5) * shakeAmt * 2 : 0;
      const sy = shakeAmt > 0.2 ? (Math.random() - 0.5) * shakeAmt * 2 : 0;

      ctx.save();
      ctx.clearRect(0, 0, w, h);
      ctx.translate(sx, sy);

      const img = isBossScene ? bossImg : frontierImg;
      const ready = isBossScene ? bossReady : frontierReady;
      if (ready && img.naturalWidth > 0) {
        const ir = img.naturalWidth / img.naturalHeight;
        const br = w / Math.max(1, h);
        let dw = w;
        let dh = h;
        let ox = 0;
        let oy = 0;
        if (br > ir) {
          dh = w / ir;
          oy = (h - dh) * 0.45;
        } else {
          dw = h * ir;
          ox = (w - dw) * 0.5;
        }
        ctx.drawImage(img, ox, oy, dw, dh);
      } else {
        ctx.fillStyle = isBossScene ? '#1E1418' : '#1F2937';
        ctx.fillRect(0, 0, w, h);
      }

      // Subtle phase tint in boss encounter
      if (bt?.isBoss) {
        if (bt.bossPhase === 2) {
          ctx.fillStyle = 'rgba(180, 83, 9, 0.16)';
          ctx.fillRect(0, 0, w, h);
        } else if (bt.bossPhase === 3) {
          ctx.fillStyle = 'rgba(153, 27, 27, 0.22)';
          ctx.fillRect(0, 0, w, h);
        }
      }

      if (bt) {
        const groundY = Math.round(h * 0.84);
        const s = Math.max(1, Math.min(1.5, w / 640));
        const pRatio = Math.max(0, bt.playerHp / Math.max(1, bt.playerMaxHp));
        const eRatio = Math.max(0, bt.enemyHp / Math.max(1, bt.enemyMaxHp));
        ghostPlayerRef.current += (pRatio - ghostPlayerRef.current) * Math.min(1, dt * 4);
        ghostEnemyRef.current += (eRatio - ghostEnemyRef.current) * Math.min(1, dt * 4);

        const totalUnits = Math.max(1, Math.min(9, Math.ceil((st.army.militia + st.army.archer + st.army.cavalry + st.army.siege + st.army.vanguard) / 2)));
        for (let i = 0; i < totalUnits; i++) {
          const lunge = bt.outcome === 'ongoing' ? Math.sin(now * 0.012 + i * 0.9) * 5 : 0;
          const ux = Math.round(w * (0.14 + (i % 5) * 0.042) + lunge);
          const uy = groundY - Math.floor(i / 5) * 14 * s;
          drawFighter(ux, uy, '#E0912D', '#F8FAFC', s, bt.playerHitFlash > 0);
        }

        // Shield Wall / Astral Aegis barrier
        if (bt.shieldWallTimer > 0 || bt.astralAegisTimer > 0) {
          ctx.strokeStyle = bt.astralAegisTimer > 0 ? '#FDE047' : '#38BDF8';
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.arc(w * 0.25, groundY - 12 * s, 38 * s, -Math.PI * 0.45, Math.PI * 0.45);
          ctx.stroke();
        }

        // War Horn ground aura
        if (bt.warHornTimer > 0) {
          ctx.strokeStyle = 'rgba(245, 158, 11, 0.7)';
          ctx.lineWidth = 2;
          ctx.strokeRect(w * 0.1, groundY - 30 * s, w * 0.24, 34 * s);
        }

        // Enemy formation (or glowing impact pillar when fighting boss portrait in background)
        const enemyCount = bt.isBoss ? 1 : 6;
        if (bt.isBoss) {
          if (bt.enemyHitFlash > 0) {
            ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
            ctx.fillRect(w * 0.36, h * 0.08, w * 0.28, h * 0.62);
          }
          if (bt.telegraphActive) {
            const pulse = 0.35 + Math.abs(Math.sin(now * 0.018)) * 0.35;
            ctx.strokeStyle = `rgba(239, 68, 68, ${pulse.toFixed(2)})`;
            ctx.lineWidth = 3;
            ctx.strokeRect(w * 0.08, h * 0.56, w * 0.28, h * 0.34);
          }
        } else {
          for (let i = 0; i < enemyCount; i++) {
            const lunge = bt.outcome === 'ongoing' ? -Math.sin(now * 0.011 + i) * 5 : 0;
            const ex = Math.round(w * (0.72 + (i % 3) * 0.045) + lunge);
            const ey = groundY - Math.floor(i / 3) * 14 * s;
            drawFighter(ex, ey, '#DC2626', '#475569', s * 1.05, bt.enemyHitFlash > 0);
          }
        }

        // Pooled battle projectiles
        if (!reduced && bt.outcome === 'ongoing') {
          volleyTimer += dt;
          if (volleyTimer > 0.22) {
            volleyTimer = 0;
            const p = projectiles[projIdx];
            projIdx = (projIdx + 1) % projectiles.length;
            const fromPlayer = projIdx % 2 === 0;
            p.active = true;
            p.x = fromPlayer ? w * 0.28 : bt.isBoss ? w * 0.52 : w * 0.72;
            p.y = fromPlayer ? groundY - 14 * s : bt.isBoss ? h * 0.36 : groundY - 16 * s;
            const targetX = fromPlayer ? (bt.isBoss ? w * 0.52 : w * 0.75) : w * 0.22;
            const targetY = fromPlayer ? (bt.isBoss ? h * 0.38 : groundY - 12 * s) : groundY - 10 * s;
            p.vx = (targetX - p.x) * 2.1;
            p.vy = (targetY - p.y) * 2.1;
            p.color = fromPlayer ? (bt.warHornTimer > 0 ? '#FBBF24' : '#FEF3C7') : '#F87171';
            p.size = fromPlayer ? 4 : 5;
          }
          for (let i = 0; i < projectiles.length; i++) {
            const p = projectiles[i];
            if (!p.active) continue;
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            if (p.x < w * 0.05 || p.x > w * 0.95 || p.y < 0 || p.y > h) {
              p.active = false;
              continue;
            }
            ctx.fillStyle = p.color;
            ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size - 1);
          }
        }
      } else {
        ghostPlayerRef.current = 1;
        ghostEnemyRef.current = 1;
      }

      ctx.restore();
      raf = window.requestAnimationFrame(draw);
    };

    raf = window.requestAnimationFrame(draw);
    return () => {
      window.cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, []);

  const stage = STAGES[battle ? battle.stageIndex : selectedStageIndex] ?? STAGES[0];
  const playerPct = battle ? Math.max(0, Math.min(100, (battle.playerHp / Math.max(1, battle.playerMaxHp)) * 100)) : 100;
  const enemyPct = battle ? Math.max(0, Math.min(100, (battle.enemyHp / Math.max(1, battle.enemyMaxHp)) * 100)) : 100;
  const telegraphPct = battle && battle.telegraphActive
    ? Math.max(0, Math.min(100, (1 - battle.telegraphWindup / Math.max(0.1, stage.telegraphWindup)) * 100))
    : 0;
  const bossPhaseName = battle?.bossPhase === 3 ? 'Eclipse Core' : battle?.bossPhase === 2 ? 'Ash Storm' : 'Tectonic Maw';

  return (
    <div className="relative w-full h-[220px] sm:h-[260px] lg:h-[290px] rounded-xl overflow-hidden border border-[var(--border)] bg-[#14171F]">
      <canvas
        ref={canvasRef}
        data-testid="battle-canvas"
        aria-label={battle ? `Active battle against ${stage.enemyName}` : `Preview of ${stage.name}`}
        className="w-full h-full block"
      />

      {battle ? (
        <>
          {/* Top combat HUD bars — zero backdrop-filter over canvas */}
          <div
            className="absolute inset-x-0 top-0 p-3 sm:p-4 grid grid-cols-2 gap-4 pointer-events-none"
            style={{ background: 'linear-gradient(to bottom, rgba(11,14,20,0.88) 0%, rgba(11,14,20,0.35) 75%, transparent 100%)' }}
          >
            <div className="space-y-1">
              <div className="flex items-baseline justify-between gap-2 text-xs text-[#F8FAFC] hud-text-shadow">
                <span className="font-semibold truncate">
                  {state.empireName} Host
                  {battle.shieldWallTimer > 0 ? ' · Shielded' : ''}
                  {battle.astralAegisTimer > 0 ? ' · Aegis' : ''}
                  {battle.ashBurnTimer > 0 ? ' · Burn' : ''}
                </span>
                <span className="font-ledger shrink-0">
                  {Math.round(battle.playerHp)}/{battle.playerMaxHp}
                </span>
              </div>
              <div className="h-2.5 w-full bg-[#0E1116]/90 border border-[#334155] rounded-xs overflow-hidden">
                <div
                  className="h-full bg-[#10B981] transition-transform duration-100 origin-left"
                  style={{ transform: `scaleX(${playerPct / 100})` }}
                />
              </div>
            </div>

            <div className="space-y-1">
              <div className="flex items-baseline justify-between gap-2 text-xs text-[#F8FAFC] hud-text-shadow">
                <span className="font-semibold truncate">
                  {stage.enemyName}
                  {battle.isBoss ? ` · P${battle.bossPhase} ${bossPhaseName}` : ''}
                  {battle.staggerTimer > 0 ? ' · Staggered' : ''}
                </span>
                <span className="font-ledger shrink-0">
                  {formatNumber(Math.ceil(battle.enemyHp))}/{formatNumber(battle.enemyMaxHp)}
                </span>
              </div>
              <div className="relative h-2.5 w-full bg-[#0E1116]/90 border border-[#334155] rounded-xs overflow-hidden">
                <div
                  className="h-full bg-[#DC2626] transition-transform duration-100 origin-left"
                  style={{ transform: `scaleX(${enemyPct / 100})` }}
                />
                {battle.isBoss ? (
                  <>
                    <div className="absolute top-0 bottom-0 left-[33.3%] w-px bg-[#F8FAFC]/60" />
                    <div className="absolute top-0 bottom-0 left-[66.6%] w-px bg-[#F8FAFC]/60" />
                  </>
                ) : null}
              </div>
            </div>
          </div>

          {battle.telegraphActive ? (
            <div className="absolute inset-x-4 sm:inset-x-auto sm:left-1/2 sm:-translate-x-1/2 bottom-3 sm:w-96 bg-[#450A0A]/95 border border-[#F59E0B] rounded-lg px-3.5 py-2 pointer-events-none">
              <div className="flex items-center justify-between text-xs font-semibold text-[#FEF3C7]">
                <span>Telegraph: {battle.telegraphLabel}</span>
                <span className="font-ledger">Shield [1] · {battle.telegraphWindup.toFixed(1)}s</span>
              </div>
              <div className="mt-1.5 h-1.5 w-full bg-[#1F0707] overflow-hidden">
                <div
                  className="h-full bg-[#F59E0B] origin-left"
                  style={{ transform: `scaleX(${telegraphPct / 100})` }}
                />
              </div>
            </div>
          ) : null}
        </>
      ) : (
        <div
          className="absolute inset-x-0 bottom-0 px-4 py-3 flex flex-wrap items-end justify-between gap-2 pointer-events-none"
          style={{ background: 'linear-gradient(to top, rgba(11,14,20,0.9) 0%, rgba(11,14,20,0.4) 65%, transparent 100%)' }}
        >
          <div>
            <p className="font-display text-lg sm:text-xl font-bold text-[#F8FAFC] leading-tight hud-text-shadow">
              {stage.name}
            </p>
            <p className="text-xs text-[#E2E8F0] hud-text-shadow">
              {stage.region} · {stage.terrainNote}
            </p>
          </div>
          <p className="font-ledger text-xs text-[#FDE68A] hud-text-shadow">
            Enemy HP {formatNumber(stage.enemyHp)} · DPS {stage.enemyDps}
          </p>
        </div>
      )}
    </div>
  );
};
