import React, { useEffect, useImperativeHandle, useRef } from 'react';
import { GAME_BACKDROPS } from '../game/assets';
import { EPOCHS } from '../game/catalog';
import type { EmpireState, RateSummary } from '../game/types';

export interface SettlementCanvasHandle {
  spawnPopup: (text: string, color?: string, slot?: 'food' | 'wood' | 'stone' | 'center') => void;
}

interface SettlementCanvasProps {
  state: EmpireState;
  rates: RateSummary;
}

interface Villager {
  x: number;
  dir: number;
  speed: number;
  phase: number;
  coat: string;
}

interface SmokePuff {
  active: boolean;
  x: number;
  y: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
}

interface FloatingPopup {
  active: boolean;
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

export const SettlementCanvas = React.forwardRef<SettlementCanvasHandle, SettlementCanvasProps>(
  ({ state, rates }, ref) => {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const snapshotRef = useRef({ state, rates });
    snapshotRef.current = { state, rates };

    const popupsRef = useRef<FloatingPopup[]>(
      Array.from({ length: 28 }, () => ({
        active: false,
        x: 0.5,
        y: 0.65,
        vy: -38,
        text: '',
        color: '#F8FAFC',
        life: 0,
        maxLife: 1.0,
      }))
    );
    const popupCursorRef = useRef(0);

    useImperativeHandle(ref, () => ({
      spawnPopup(text: string, color = '#FEF3C7', slot = 'center') {
        const pool = popupsRef.current;
        const p = pool[popupCursorRef.current];
        popupCursorRef.current = (popupCursorRef.current + 1) % pool.length;
        const baseX = slot === 'wood' ? 0.24 : slot === 'food' ? 0.5 : slot === 'stone' ? 0.76 : 0.5;
        p.active = true;
        p.x = baseX + (Math.random() - 0.5) * 0.1;
        p.y = 0.68 + (Math.random() - 0.5) * 0.06;
        p.vy = -42;
        p.text = text;
        p.color = color;
        p.life = 0;
        p.maxLife = 0.95;
      },
    }));

    useEffect(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const bgImg = new Image();
      let bgLoaded = false;
      bgImg.onload = () => {
        bgLoaded = true;
      };
      bgImg.src = GAME_BACKDROPS.settlement;

      const coats = ['#D97706', '#2E7D5B', '#3B82F6', '#B91C1C', '#E2E8F0', '#92400E'];
      const villagers: Villager[] = Array.from({ length: 18 }, (_, i) => ({
        x: 0.14 + (i / 18) * 0.72,
        dir: i % 2 === 0 ? 1 : -1,
        speed: 0.018 + (i % 4) * 0.006,
        phase: i * 1.1,
        coat: coats[i % coats.length],
      }));

      const smokes: SmokePuff[] = Array.from({ length: 24 }, () => ({
        active: false,
        x: 0,
        y: 0,
        vy: -14,
        size: 4,
        life: 0,
        maxLife: 2.2,
      }));
      let smokeCursor = 0;
      let smokeTimer = 0;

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

      const drawTent = (x: number, y: number, s: number) => {
        ctx.fillStyle = '#5C4028';
        ctx.fillRect(x, y - 10 * s, 14 * s, 10 * s);
        ctx.fillStyle = '#C9A87C';
        ctx.fillRect(x + 1 * s, y - 9 * s, 12 * s, 8 * s);
        ctx.fillRect(x + 3 * s, y - 13 * s, 8 * s, 4 * s);
        ctx.fillRect(x + 5 * s, y - 15 * s, 4 * s, 2 * s);
        ctx.fillStyle = '#2B211A';
        ctx.fillRect(x + 5 * s, y - 6 * s, 4 * s, 6 * s);
      };

      const drawHouse = (x: number, y: number, s: number, stone: boolean, stories = 1) => {
        const h = (12 + (stories - 1) * 9) * s;
        const w = 18 * s;
        ctx.fillStyle = stone ? '#CBD5E1' : '#8B6240';
        ctx.fillRect(x, y - h, w, h);
        ctx.fillStyle = stone ? '#94A3B8' : '#6A482D';
        ctx.fillRect(x, y - h, 3 * s, h);
        ctx.fillStyle = stone ? '#475569' : '#7C2D12';
        ctx.fillRect(x - 2 * s, y - h - 5 * s, w + 4 * s, 5 * s);
        ctx.fillRect(x + 1 * s, y - h - 9 * s, w - 2 * s, 4 * s);
        ctx.fillStyle = '#F59E0B';
        ctx.fillRect(x + 4 * s, y - h + 3 * s, 3 * s, 3 * s);
        ctx.fillRect(x + 11 * s, y - h + 3 * s, 3 * s, 3 * s);
        ctx.fillStyle = '#292524';
        ctx.fillRect(x + 7 * s, y - 6 * s, 4 * s, 6 * s);
      };

      const drawBarn = (x: number, y: number, s: number) => {
        ctx.fillStyle = '#9A3412';
        ctx.fillRect(x, y - 16 * s, 24 * s, 16 * s);
        ctx.fillStyle = '#451A03';
        ctx.fillRect(x - 2 * s, y - 21 * s, 28 * s, 5 * s);
        ctx.fillRect(x + 3 * s, y - 25 * s, 18 * s, 4 * s);
        ctx.fillStyle = '#D6D3D1';
        ctx.fillRect(x + 8 * s, y - 9 * s, 8 * s, 9 * s);
      };

      const drawTower = (x: number, y: number, s: number, tall = false) => {
        const h = tall ? 40 * s : 28 * s;
        const w = tall ? 18 * s : 12 * s;
        ctx.fillStyle = '#64748B';
        ctx.fillRect(x, y - h, w, h);
        ctx.fillStyle = '#475569';
        ctx.fillRect(x - 2 * s, y - h - 4 * s, w + 4 * s, 4 * s);
        ctx.fillStyle = '#E0912D';
        ctx.fillRect(x + w / 2 - 1 * s, y - h - 12 * s, 2 * s, 8 * s);
        ctx.fillRect(x + w / 2 + 1 * s, y - h - 12 * s, 7 * s, 4 * s);
        ctx.fillStyle = '#FCD34D';
        ctx.fillRect(x + w / 2 - 1.5 * s, y - h + 5 * s, 3 * s, 4 * s);
      };

      const drawTemple = (x: number, y: number, s: number) => {
        ctx.fillStyle = '#E2E8F0';
        ctx.fillRect(x, y - 3 * s, 28 * s, 3 * s);
        for (let i = 0; i < 4; i++) {
          ctx.fillRect(x + (3 + i * 6.5) * s, y - 17 * s, 3 * s, 14 * s);
        }
        ctx.fillStyle = '#B45309';
        ctx.fillRect(x - 2 * s, y - 21 * s, 32 * s, 4 * s);
        ctx.fillRect(x + 4 * s, y - 25 * s, 20 * s, 4 * s);
        ctx.fillStyle = '#F59E0B';
        ctx.fillRect(x + 12 * s, y - 11 * s, 4 * s, 5 * s);
      };

      let raf = 0;
      let last = performance.now();

      const draw = (now: number) => {
        const dt = reduced ? 0 : Math.min(0.05, (now - last) / 1000);
        last = now;
        const w = canvas.clientWidth;
        const h = canvas.clientHeight;
        const { state: st } = snapshotRef.current;

        ctx.clearRect(0, 0, w, h);

        // Backdrop cover fit
        if (bgLoaded && bgImg.naturalWidth > 0) {
          const imgRatio = bgImg.naturalWidth / bgImg.naturalHeight;
          const boxRatio = w / Math.max(1, h);
          let dw = w;
          let dh = h;
          let ox = 0;
          let oy = 0;
          if (boxRatio > imgRatio) {
            dh = w / imgRatio;
            oy = (h - dh) * 0.62;
          } else {
            dw = h * imgRatio;
            ox = (w - dw) * 0.5;
          }
          ctx.imageSmoothingEnabled = false;
          ctx.drawImage(bgImg, ox, oy, dw, dh);
        } else {
          const grad = ctx.createLinearGradient(0, 0, 0, h);
          grad.addColorStop(0, '#9DB4CC');
          grad.addColorStop(0.58, '#D7DFDF');
          grad.addColorStop(0.6, '#6E825B');
          grad.addColorStop(1, '#526344');
          ctx.fillStyle = grad;
          ctx.fillRect(0, 0, w, h);
        }

        // Epoch atmosphere tint + subtle doom ember dusk
        const ep = EPOCHS[Math.min(EPOCHS.length - 1, Math.max(0, st.epoch - 1))];
        ctx.fillStyle = ep.skyTint;
        ctx.fillRect(0, 0, w, h);
        if (st.doom > 25) {
          const intensity = Math.min(0.32, ((st.doom - 25) / 75) * 0.32);
          ctx.fillStyle = `rgba(127, 29, 29, ${intensity.toFixed(3)})`;
          ctx.fillRect(0, 0, w, h * 0.58);
        }

        const groundY = Math.round(h * 0.84);
        const s = Math.max(1, Math.min(1.65, w / 680));

        // Crop patch for farmsteads
        const farms = Math.min(4, st.buildings.farmstead);
        for (let i = 0; i < farms; i++) {
          const fx = Math.round(w * (0.14 + i * 0.065));
          ctx.fillStyle = '#A16207';
          ctx.fillRect(fx, groundY + 1, 28 * s, 6 * s);
          ctx.fillStyle = '#CA8A04';
          ctx.fillRect(fx + 2, groundY - 2, 24 * s, 3 * s);
        }

        // Settlement skyline along meadow plateau
        const chimneys: Array<{ x: number; y: number }> = [];
        const tents = Math.min(5, st.buildings.tent);
        for (let i = 0; i < tents; i++) {
          drawTent(Math.round(w * (0.21 + i * 0.055)), groundY, s);
        }
        const huts = Math.min(4, st.buildings.woodenHut);
        for (let i = 0; i < huts; i++) {
          const hx = Math.round(w * (0.32 + i * 0.062));
          drawHouse(hx, groundY, s, false, 1);
        }
        const cottages = Math.min(4, st.buildings.cottage);
        for (let i = 0; i < cottages; i++) {
          const cx = Math.round(w * (0.44 + i * 0.065));
          drawHouse(cx, groundY, s, true, 1);
          chimneys.push({ x: cx + 14 * s, y: groundY - 21 * s });
        }
        if (st.buildings.estate > 0) {
          drawHouse(Math.round(w * 0.54), groundY, s * 1.12, true, 2);
        }
        if (st.buildings.barn > 0) {
          drawBarn(Math.round(w * 0.14), groundY, s);
        }
        if (st.buildings.temple > 0) {
          drawTemple(Math.round(w * 0.64), groundY, s);
        }
        if (st.buildings.library > 0) {
          drawHouse(Math.round(w * 0.72), groundY, s * 1.06, true, 2);
        }
        if (st.buildings.smithy > 0) {
          const sx = Math.round(w * 0.78);
          drawHouse(sx, groundY, s, true, 1);
          chimneys.push({ x: sx + 12 * s, y: groundY - 21 * s });
        }
        if (st.buildings.barracks > 0) {
          drawTower(Math.round(w * 0.84), groundY, s, false);
        }
        if (st.buildings.watchtower > 0) {
          drawTower(Math.round(w * 0.09), groundY, s, false);
        }
        if (st.buildings.citadel > 0) {
          drawTower(Math.round(w * 0.48), groundY, s * 1.2, true);
        }

        // Campfire at center-left for early warmth
        const fx = Math.round(w * 0.28);
        ctx.fillStyle = '#451A03';
        ctx.fillRect(fx, groundY - 2 * s, 8 * s, 3 * s);
        const flicker = Math.sin(now * 0.015) > 0 ? 1 : 0;
        ctx.fillStyle = '#F59E0B';
        ctx.fillRect(fx + 2 * s, groundY - (6 + flicker) * s, 4 * s, (4 + flicker) * s);
        ctx.fillStyle = '#FEF08A';
        ctx.fillRect(fx + 3 * s, groundY - 5 * s, 2 * s, 3 * s);
        chimneys.push({ x: fx + 4 * s, y: groundY - 8 * s });

        // Pooled chimney/hearth smoke
        if (!reduced) {
          smokeTimer += dt;
          if (smokeTimer > 0.28 && chimneys.length > 0) {
            smokeTimer = 0;
            const src = chimneys[smokeCursor % chimneys.length];
            const puff = smokes[smokeCursor];
            smokeCursor = (smokeCursor + 1) % smokes.length;
            puff.active = true;
            puff.x = src.x;
            puff.y = src.y;
            puff.vy = -12 - Math.random() * 8;
            puff.size = 3 * s;
            puff.life = 0;
            puff.maxLife = 2.0 + Math.random();
          }
          for (let i = 0; i < smokes.length; i++) {
            const p = smokes[i];
            if (!p.active) continue;
            p.life += dt;
            if (p.life >= p.maxLife) {
              p.active = false;
              continue;
            }
            p.y += p.vy * dt;
            p.x += Math.sin(p.life * 2.4 + i) * 5 * dt;
            const alpha = (1 - p.life / p.maxLife) * 0.38;
            ctx.fillStyle = `rgba(241, 245, 249, ${alpha.toFixed(3)})`;
            const sz = Math.round(p.size * (1 + p.life * 0.45));
            ctx.fillRect(Math.round(p.x), Math.round(p.y), sz, sz);
          }
        }

        // Wandering pixel villagers proportional to population (gait synced to speed)
        const visibleCount = Math.min(villagers.length, Math.max(2, Math.floor(Math.sqrt(st.population) * 2.1)));
        for (let i = 0; i < visibleCount; i++) {
          const v = villagers[i];
          const stepX = v.dir * v.speed * dt;
          v.x += stepX;
          v.phase += Math.abs(stepX) * 240;
          if (v.x < 0.08) {
            v.x = 0.08;
            v.dir = 1;
          } else if (v.x > 0.91) {
            v.x = 0.91;
            v.dir = -1;
          }
          const vx = Math.round(v.x * w);
          const bob = reduced ? 0 : Math.abs(Math.sin(v.phase)) > 0.5 ? -1 : 0;
          const vy = groundY + 4 + bob;
          ctx.fillStyle = 'rgba(0,0,0,0.28)';
          ctx.fillRect(vx - 1, groundY + 5, 5, 2);
          ctx.fillStyle = v.coat;
          ctx.fillRect(vx, vy - 5, 3, 5);
          ctx.fillStyle = '#FDE68A';
          ctx.fillRect(vx, vy - 8, 3, 3);
        }

        // Floating gather feedback popups
        const popups = popupsRef.current;
        ctx.font = '600 13px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        for (let i = 0; i < popups.length; i++) {
          const p = popups[i];
          if (!p.active) continue;
          p.life += dt || 0.016;
          if (p.life >= p.maxLife) {
            p.active = false;
            continue;
          }
          const alpha = Math.min(1, (1 - p.life / p.maxLife) * 1.4);
          const px = Math.round(p.x * w);
          const py = Math.round(p.y * h + p.vy * p.life);
          ctx.globalAlpha = alpha;
          ctx.fillStyle = 'rgba(14, 17, 22, 0.85)';
          ctx.fillText(p.text, px + 1, py + 1);
          ctx.fillStyle = p.color;
          ctx.fillText(p.text, px, py);
        }
        ctx.globalAlpha = 1;

        raf = window.requestAnimationFrame(draw);
      };

      raf = window.requestAnimationFrame(draw);
      return () => {
        window.cancelAnimationFrame(raf);
        ro.disconnect();
      };
    }, []);

    const epoch = EPOCHS[Math.min(EPOCHS.length - 1, Math.max(0, state.epoch - 1))];

    return (
      <div className="relative w-full h-[210px] sm:h-[250px] lg:h-[272px] rounded-xl overflow-hidden border border-[var(--border)] bg-[#1B222C]">
        <canvas
          ref={canvasRef}
          data-testid="settlement-canvas"
          aria-label={`Animated pixel-art diorama of ${state.empireName} in ${epoch.name}`}
          className="w-full h-full block"
        />
        <div
          className="absolute inset-x-0 bottom-0 px-4 py-3 flex flex-wrap items-end justify-between gap-2 pointer-events-none"
          style={{
            background: 'linear-gradient(to top, rgba(11, 15, 22, 0.88) 0%, rgba(11, 15, 22, 0.42) 60%, transparent 100%)',
          }}
        >
          <div>
            <p className="font-display text-lg sm:text-xl font-bold text-[#F8FAFC] leading-tight hud-text-shadow">
              {state.empireName}
            </p>
            <p className="text-xs text-[#E2E8F0] hud-text-shadow">
              Epoch {epoch.id}: {epoch.name}
            </p>
          </div>
          <div className="font-ledger text-xs text-[#F1F5F9] hud-text-shadow flex items-center gap-2">
            <span>
              Pop {state.population}/{rates.housingCap}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Land {state.usedLand}/{state.land}
            </span>
            <span aria-hidden="true">·</span>
            <span>Power {rates.empirePower}</span>
          </div>
        </div>
      </div>
    );
  }
);
SettlementCanvas.displayName = 'SettlementCanvas';
