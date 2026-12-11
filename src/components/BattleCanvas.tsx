import React, { useEffect, useRef } from 'react';
import { GAME_BACKDROPS } from '../game/assets';
import { STAGES } from '../game/catalog';
import { INTENT_META, STAGE_SOULS_PROFILES } from '../game/crucibleData';
import { formatNumber } from '../game/format';
import type { ActiveBattle, EmpireState, EnemyIntentType } from '../game/types';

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

const INTENT_COLORS: Record<EnemyIntentType, string> = {
  cleave: '#F59E0B',
  sweep: '#38BDF8',
  crush: '#EF4444',
  blight: '#84CC16',
};

const FLOAT_COLORS = {
  neutral: '#E2E8F0',
  gold: '#F5C451',
  crimson: '#F87171',
  emerald: '#34D399',
  blight: '#A3E635',
} as const;

export const BattleCanvas: React.FC<BattleCanvasProps> = ({ state, battle, selectedStageIndex }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const snapRef = useRef({ state, battle, selectedStageIndex });
  snapRef.current = { state, battle, selectedStageIndex };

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

    const drawFighter = (
      x: number,
      y: number,
      color: string,
      accent: string,
      scale = 1,
      flash = false,
      staggered = false
    ) => {
      ctx.save();
      ctx.translate(x, y);
      if (staggered) ctx.rotate(-0.18);
      ctx.fillStyle = 'rgba(0,0,0,0.48)';
      ctx.fillRect(-4 * scale, 1, 10 * scale, 3 * scale);
      ctx.fillStyle = flash ? '#FFFFFF' : '#0B0F17';
      ctx.fillRect(-4 * scale, -14 * scale, 8 * scale, 15 * scale);
      ctx.fillStyle = flash ? '#FFFFFF' : color;
      ctx.fillRect(-3 * scale, -13 * scale, 6 * scale, 9 * scale);
      ctx.fillStyle = flash ? '#FFFFFF' : accent;
      ctx.fillRect(2 * scale, -12 * scale, 3 * scale, 7 * scale);
      ctx.restore();
    };

    const draw = (now: number) => {
      const rawDt = reduced ? 0 : Math.min(0.05, (now - last) / 1000);
      last = now;
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      const { state: st, battle: bt, selectedStageIndex: selIdx } = snapRef.current;
      const isBossScene = bt ? bt.isBoss : selIdx === 8;
      const frozen = Boolean(bt && (bt.paused || bt.hitStopTimer > 0));
      const dt = frozen ? 0 : bt?.slowMoActive ? rawDt * 0.35 : rawDt;

      const shakeAmt = !reduced && bt && !bt.paused ? bt.screenTrauma * bt.screenTrauma * 10 : 0;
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
        ctx.fillStyle = isBossScene ? '#160E12' : '#141923';
        ctx.fillRect(0, 0, w, h);
      }

      // Grim contrast scrim + slow-mo cool slate tint
      ctx.fillStyle = bt?.slowMoActive ? 'rgba(15, 23, 42, 0.46)' : 'rgba(10, 13, 18, 0.28)';
      ctx.fillRect(0, 0, w, h);

      if (bt?.bossPhase === 2) {
        ctx.fillStyle = 'rgba(154, 52, 18, 0.18)';
        ctx.fillRect(0, 0, w, h);
      } else if (bt?.bossPhase === 3) {
        ctx.fillStyle = 'rgba(127, 29, 29, 0.26)';
        ctx.fillRect(0, 0, w, h);
      }

      const groundY = Math.round(h * 0.82);
      const s = Math.max(1, Math.min(1.5, w / 640));

      // Bloodstain crimson lantern glow in the duel ground
      const showStain = bt
        ? bt.bloodstainAvailable
        : Boolean(st.crucible.bloodstain && st.crucible.bloodstain.stageIndex === selIdx);
      if (showStain) {
        const bx = w * 0.52;
        const by = groundY - 4 * s;
        const pulse = 12 + Math.sin(now * 0.008) * 3;
        ctx.fillStyle = 'rgba(220, 38, 38, 0.32)';
        ctx.beginPath();
        ctx.arc(bx, by - 6, pulse, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#EF4444';
        ctx.fillRect(bx - 2, by - 11, 4, 11);
        ctx.fillStyle = '#FCA5A5';
        ctx.fillRect(bx - 1, by - 13, 2, 3);
      }

      if (bt) {
        // Player host formation
        const totalUnits = Math.max(
          1,
          Math.min(9, Math.ceil((st.army.militia + st.army.archer + st.army.cavalry + st.army.siege + st.army.vanguard) / 2))
        );
        const stanceColor =
          bt.playerStance === 'bulwark' ? '#D9822B' : bt.playerStance === 'flank' ? '#10B981' : '#EF4444';
        for (let i = 0; i < totalUnits; i++) {
          const lunge = bt.outcome === 'ongoing' && !frozen ? Math.sin(now * 0.011 + i * 0.9) * 4.5 : 0;
          const ux = Math.round(w * (0.14 + (i % 5) * 0.042) + lunge);
          const uy = groundY - Math.floor(i / 5) * 14 * s;
          drawFighter(ux, uy, stanceColor, '#F8FAFC', s, bt.playerHitFlash > 0, bt.playerStaggerTimer > 0);
        }

        // Active parry flash arc / guard arc / Shield Wall / Aegis
        if (bt.parryWindowTimer > 0) {
          ctx.strokeStyle = '#F5C451';
          ctx.lineWidth = 5;
          ctx.beginPath();
          ctx.arc(w * 0.34, groundY - 14 * s, 32 * s, -Math.PI * 0.45, Math.PI * 0.45);
          ctx.stroke();
        } else if (bt.guardActiveTimer > 0) {
          ctx.strokeStyle = 'rgba(203, 213, 225, 0.65)';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(w * 0.33, groundY - 14 * s, 28 * s, -Math.PI * 0.4, Math.PI * 0.4);
          ctx.stroke();
        }

        if (bt.shieldWallTimer > 0 || bt.astralAegisTimer > 0) {
          ctx.strokeStyle = bt.astralAegisTimer > 0 ? '#FDE047' : '#38BDF8';
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.arc(w * 0.26, groundY - 12 * s, 40 * s, -Math.PI * 0.45, Math.PI * 0.45);
          ctx.stroke();
        }

        if (bt.warHornTimer > 0) {
          ctx.strokeStyle = 'rgba(245, 158, 11, 0.72)';
          ctx.lineWidth = 2;
          ctx.strokeRect(w * 0.1, groundY - 30 * s, w * 0.24, 34 * s);
        }

        // Enemy formation or boss hit column
        if (bt.isBoss) {
          if (bt.enemyHitFlash > 0) {
            ctx.fillStyle = 'rgba(255, 255, 255, 0.26)';
            ctx.fillRect(w * 0.38, h * 0.08, w * 0.26, h * 0.62);
          }
        } else {
          const enemyCount = bt.isGatekeeper ? 4 : 6;
          for (let i = 0; i < enemyCount; i++) {
            const isLeader = bt.isGatekeeper && i === 0;
            const lunge = bt.outcome === 'ongoing' && !frozen && bt.staggerTimer <= 0 ? -Math.sin(now * 0.01 + i) * 4.5 : 0;
            const ex = Math.round(w * (0.71 + (i % 3) * 0.048) + lunge);
            const ey = groundY - Math.floor(i / 3) * 14 * s;
            drawFighter(
              ex,
              ey,
              isLeader ? '#991B1B' : '#B91C1C',
              bt.staggerTimer > 0 ? '#F5C451' : '#64748B',
              isLeader ? s * 1.45 : s * 1.05,
              bt.enemyHitFlash > 0,
              bt.staggerTimer > 0
            );
          }
        }

        // Shrinking intent-colored telegraph timing ring (flashes gold inside parry window)
        if (bt.telegraphActive && bt.outcome === 'ongoing') {
          const frac = Math.max(0, Math.min(1, bt.telegraphWindup / Math.max(0.1, bt.telegraphMaxWindup)));
          const inParrySweetSpot = bt.telegraphWindup <= 0.34;
          const cx = w * 0.5;
          const cy = h * 0.54;
          const targetR = 20 * s;
          const outerR = targetR + frac * 42 * s;
          const intentColor = INTENT_COLORS[bt.enemyIntent];

          ctx.strokeStyle = 'rgba(248, 250, 252, 0.42)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(cx, cy, targetR, 0, Math.PI * 2);
          ctx.stroke();

          ctx.strokeStyle = inParrySweetSpot ? '#F5C451' : intentColor;
          ctx.lineWidth = inParrySweetSpot ? 4.5 : 3;
          ctx.beginPath();
          ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
          ctx.stroke();

          if (inParrySweetSpot) {
            ctx.fillStyle = 'rgba(245, 196, 81, 0.24)';
            ctx.beginPath();
            ctx.arc(cx, cy, targetR, 0, Math.PI * 2);
            ctx.fill();
          }
        }

        // Riposte execution crest pulse when enemy posture broken
        if (bt.riposteReady && bt.staggerTimer > 0) {
          const cx = bt.isBoss ? w * 0.5 : w * 0.72;
          const cy = bt.isBoss ? h * 0.45 : groundY - 16 * s;
          const r = 18 * s + Math.sin(now * 0.025) * 4;
          ctx.strokeStyle = '#F5C451';
          ctx.lineWidth = 3.5;
          ctx.beginPath();
          ctx.arc(cx, cy, r, 0, Math.PI * 2);
          ctx.stroke();
        }

        // Ambient duel projectiles (+ upper-left watchtower arrows during raid defense)
        if (!reduced && bt.outcome === 'ongoing' && !frozen) {
          volleyTimer += dt;
          if (volleyTimer > 0.26) {
            volleyTimer = 0;
            const p = projectiles[projIdx];
            projIdx = (projIdx + 1) % projectiles.length;
            const fromPlayer = projIdx % 2 === 0;
            const fromTower = bt.isRaidDefense && fromPlayer && projIdx % 4 === 0;
            p.active = true;
            p.x = fromTower ? w * 0.08 : fromPlayer ? w * 0.28 : bt.isBoss ? w * 0.52 : w * 0.71;
            p.y = fromTower ? h * 0.28 : fromPlayer ? groundY - 14 * s : bt.isBoss ? h * 0.36 : groundY - 16 * s;
            const targetX = fromPlayer ? (bt.isBoss ? w * 0.52 : w * 0.74) : w * 0.22;
            const targetY = fromPlayer ? (bt.isBoss ? h * 0.38 : groundY - 12 * s) : groundY - 10 * s;
            p.vx = (targetX - p.x) * 2.1;
            p.vy = (targetY - p.y) * 2.1;
            p.color = fromTower ? '#F59E0B' : fromPlayer ? '#E2E8F0' : '#F87171';
            p.size = fromTower ? 6 : 4;
          }
          for (let i = 0; i < projectiles.length; i++) {
            const p = projectiles[i];
            if (!p.active) continue;
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            if (p.x < w * 0.04 || p.x > w * 0.96 || p.y < 0 || p.y > h) {
              p.active = false;
              continue;
            }
            ctx.fillStyle = p.color;
            ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, 2);
          }
        }

        // Parry / riposte spark bursts
        for (let i = 0; i < bt.sparkBursts.length; i++) {
          const sp = bt.sparkBursts[i];
          const t = sp.age / Math.max(0.01, sp.ttl);
          const alpha = Math.max(0, 1 - t);
          const ox = sp.xNorm * w;
          const oy = sp.yNorm * h;
          ctx.globalAlpha = alpha;
          ctx.fillStyle = sp.color;
          for (let k = 0; k < sp.count; k++) {
            const ang = (k / sp.count) * Math.PI * 2 + sp.id * 0.7;
            const dist = (10 + (k % 3) * 9) * t * s * 2.2;
            ctx.fillRect(Math.round(ox + Math.cos(ang) * dist), Math.round(oy + Math.sin(ang) * dist), 3, 3);
          }
        }
        ctx.globalAlpha = 1;

        // Floating combat callouts
        ctx.font = '700 13px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        for (let i = 0; i < bt.floatingTexts.length; i++) {
          const ft = bt.floatingTexts[i];
          const t = ft.age / Math.max(0.01, ft.ttl);
          const fx = ft.side === 'player' ? w * 0.25 : ft.side === 'enemy' ? w * 0.73 : w * 0.5;
          const fy = (ft.side === 'center' ? h * 0.42 : h * 0.6) - t * 34 - (i % 3) * 14;
          ctx.globalAlpha = Math.max(0, Math.min(1, (1 - t) * 1.45));
          ctx.fillStyle = 'rgba(10, 13, 18, 0.9)';
          ctx.fillText(ft.text, Math.round(fx) + 1, Math.round(fy) + 1);
          ctx.fillStyle = FLOAT_COLORS[ft.tone];
          ctx.fillText(ft.text, Math.round(fx), Math.round(fy));
        }
        ctx.globalAlpha = 1;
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
  const prof = STAGE_SOULS_PROFILES[battle ? battle.stageIndex : selectedStageIndex] ?? STAGE_SOULS_PROFILES[0];
  const playerPct = battle ? Math.max(0, Math.min(100, (battle.playerHp / Math.max(1, battle.playerMaxHp)) * 100)) : 100;
  const enemyPct = battle ? Math.max(0, Math.min(100, (battle.enemyHp / Math.max(1, battle.enemyMaxHp)) * 100)) : 100;
  const enemyPoisePct = battle ? Math.max(0, Math.min(100, (battle.enemyPosture / Math.max(1, battle.enemyMaxPosture)) * 100)) : 0;
  const telegraphPct = battle && battle.telegraphActive
    ? Math.max(0, Math.min(100, (1 - battle.telegraphWindup / Math.max(0.1, battle.telegraphMaxWindup)) * 100))
    : 0;
  const intentMeta = battle ? INTENT_META[battle.enemyIntent] : null;
  const inSweetSpot = Boolean(battle && battle.telegraphActive && battle.telegraphWindup <= 0.34);

  return (
    <div className="relative w-full h-[200px] sm:h-[246px] lg:h-[276px] rounded-xl overflow-hidden border border-[var(--border)] bg-[#0E1117]">
      <canvas
        ref={canvasRef}
        data-testid="battle-canvas"
        aria-label={battle ? `Active battle against ${battle.enemyName}` : `Preview of ${stage.name}`}
        className="w-full h-full block"
      />

      {battle ? (
        <>
          <div
            className="absolute inset-x-0 top-0 p-3 sm:p-4 grid grid-cols-2 gap-3 sm:gap-4 pointer-events-none"
            style={{ background: 'linear-gradient(to bottom, rgba(10,13,18,0.9) 0%, rgba(10,13,18,0.4) 76%, transparent 100%)' }}
          >
            <div className="space-y-1">
              <div className="flex items-baseline justify-between gap-2 text-xs text-[#F8FAFC] hud-text-shadow">
                <span className="font-semibold truncate">
                  {state.empireName} Host
                  {battle.shieldWallTimer > 0 ? ' · Wall' : ''}
                  {battle.astralAegisTimer > 0 ? ' · Aegis' : ''}
                  {battle.blightDotTimer > 0 ? ' · Blight' : ''}
                </span>
                <span className="font-ledger shrink-0">
                  {Math.round(battle.playerHp)}/{battle.playerMaxHp}
                </span>
              </div>
              <div className="h-2.5 w-full bg-[#0A0D12]/95 border border-[#334155] rounded-xs overflow-hidden">
                <div
                  className="h-full bg-[#10B981] transition-transform duration-75 origin-left"
                  style={{ transform: `scaleX(${playerPct / 100})` }}
                />
              </div>
            </div>

            <div className="space-y-1">
              <div className="flex items-baseline justify-between gap-2 text-xs text-[#F8FAFC] hud-text-shadow">
                <span className="font-semibold truncate">
                  {battle.enemyName}
                  {battle.maxPhases > 1 ? ` · P${battle.bossPhase}/${battle.maxPhases}` : ''}
                </span>
                <span className="font-ledger shrink-0">
                  {formatNumber(Math.ceil(battle.enemyHp))}/{formatNumber(battle.enemyMaxHp)}
                </span>
              </div>
              <div className="relative h-2.5 w-full bg-[#0A0D12]/95 border border-[#334155] rounded-xs overflow-hidden">
                <div
                  className="h-full bg-[#DC2626] transition-transform duration-75 origin-left"
                  style={{ transform: `scaleX(${enemyPct / 100})` }}
                />
                {battle.maxPhases === 3 ? (
                  <>
                    <div className="absolute top-0 bottom-0 left-[33.3%] w-px bg-[#F8FAFC]/65" />
                    <div className="absolute top-0 bottom-0 left-[66.6%] w-px bg-[#F8FAFC]/65" />
                  </>
                ) : battle.maxPhases === 2 ? (
                  <div className="absolute top-0 bottom-0 left-[50%] w-px bg-[#F8FAFC]/65" />
                ) : null}
              </div>
              <div className="h-1 w-full bg-[#0A0D12]/90 overflow-hidden">
                <div
                  className={`h-full origin-left transition-colors ${battle.riposteReady || enemyPoisePct >= 80 ? 'bg-[#F5C451]' : 'bg-[#D97706]'}`}
                  style={{ transform: `scaleX(${enemyPoisePct / 100})` }}
                />
              </div>
            </div>
          </div>

          {battle.paused ? (
            <div className="absolute inset-0 bg-[#0A0D12]/65 flex items-center justify-center pointer-events-none">
              <div className="px-4 py-2 rounded-lg bg-[#121720] border border-[var(--border)] text-center">
                <p className="font-display text-sm font-bold tracking-widest uppercase text-[#F8FAFC]">Battle Paused</p>
                <p className="text-[11px] text-[#94A3B8]">Press P or Resume to continue</p>
              </div>
            </div>
          ) : battle.telegraphActive && intentMeta ? (
            <div
              className={`absolute inset-x-3 sm:inset-x-auto sm:left-1/2 sm:-translate-x-1/2 bottom-2.5 sm:w-[400px] rounded-lg px-3 py-1.5 border pointer-events-none ${
                inSweetSpot
                  ? 'bg-[#78350F]/95 border-[#F5C451]'
                  : 'bg-[#2B0A0D]/92 border-[#D97706]'
              }`}
            >
              <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-[#FEF3C7]">
                <span className="truncate">
                  {intentMeta.tag}: {battle.telegraphLabel}
                </span>
                <span className="font-ledger shrink-0">
                  {inSweetSpot ? 'DEFLECT NOW!' : `${intentMeta.counterHint} · ${battle.telegraphWindup.toFixed(1)}s`}
                </span>
              </div>
              <div className="mt-1 h-1.5 w-full bg-[#140506] overflow-hidden">
                <div
                  className={`h-full origin-left ${inSweetSpot ? 'bg-[#F5C451]' : 'bg-[#EF4444]'}`}
                  style={{ transform: `scaleX(${telegraphPct / 100})` }}
                />
              </div>
            </div>
          ) : null}
        </>
      ) : (
        <div
          className="absolute inset-x-0 bottom-0 px-4 py-3 flex flex-wrap items-end justify-between gap-2 pointer-events-none"
          style={{ background: 'linear-gradient(to top, rgba(10,13,18,0.92) 0%, rgba(10,13,18,0.45) 65%, transparent 100%)' }}
        >
          <div>
            <p className="font-display text-lg sm:text-xl font-bold text-[#F8FAFC] leading-tight hud-text-shadow">
              {prof.bossTitle ?? stage.name}
            </p>
            <p className="text-xs text-[#CBD5E1] hud-text-shadow">
              {stage.region} · {stage.terrainNote}
            </p>
          </div>
          <p className="font-ledger text-xs text-[#FDE68A] hud-text-shadow">
            HP {formatNumber(stage.enemyHp)} · Armor {Math.round(prof.armor * 100)}% · Poise {prof.maxPosture}
          </p>
        </div>
      )}
    </div>
  );
};
