import React from 'react';
import { CollapsibleSection } from './CollapsibleSection';
import { GAME_BACKDROPS } from '../game/assets';
import { FACTIONS, GIFT_COOLDOWN_MS, RESOURCE_MAP, TREATY_META } from '../game/catalog';
import { canAfford, getModifiers } from '../game/engine';
import { formatDuration, formatNumber } from '../game/format';
import type { EmpireState, FactionId, TreatyType } from '../game/types';

interface DiplomacyViewProps {
  state: EmpireState;
  nowMs: number;
  collapsedSections: Record<string, boolean>;
  onToggleSection: (id: string) => void;
  onGift: (factionId: FactionId) => void;
  onSignTreaty: (factionId: FactionId, treaty: TreatyType) => void;
  onAcceptCaravan: () => void;
}

const TREATY_ORDER: TreatyType[] = ['nap', 'trade', 'research', 'alliance'];

export const DiplomacyView: React.FC<DiplomacyViewProps> = ({
  state,
  nowMs,
  collapsedSections,
  onToggleSection,
  onGift,
  onSignTreaty,
  onAcceptCaravan,
}) => {
  const mods = getModifiers(state, nowMs);
  const doomCutPct = Math.round(Math.min(75, mods.alliedCount * 18));
  const caravan = state.caravan;
  const caravanLeft = Math.max(0, Math.ceil((caravan.expiresAt - nowMs) / 1000));
  const nextCaravanIn = Math.max(0, Math.ceil((caravan.nextArrivalAt - nowMs) / 1000));
  const caravanAfford = caravan.active && canAfford(state.resources, { [caravan.giveKey]: caravan.giveAmount }).ok;

  return (
    <div className="space-y-5">
      {/* Council Banner Plate */}
      <div className="relative h-[160px] sm:h-[195px] rounded-xl overflow-hidden border border-[var(--border)] bg-[#1A2029]">
        <img
          src={GAME_BACKDROPS.diplomacy}
          alt="Grand diplomatic council hall displaying four heraldic faction banners"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover pixel-art"
        />
        <div
          className="absolute inset-0 flex items-end justify-between flex-wrap gap-3 p-4 sm:p-5"
          style={{ background: 'linear-gradient(to top, rgba(11,14,20,0.9) 0%, rgba(11,14,20,0.35) 65%, transparent 100%)' }}
        >
          <div>
            <h1 className="font-display text-xl sm:text-2xl font-bold text-[#F8FAFC] hud-text-shadow">
              Council of Realms
            </h1>
            <p className="text-xs text-[#E2E8F0] hud-text-shadow">
              Military Alliances curb the Doom Clock and reinforce your host against Jörmun-Kael.
            </p>
          </div>
          <p className="font-ledger text-xs text-[#FDE68A] hud-text-shadow">
            Coalition {mods.alliedCount}/4 · Doom slowed {doomCutPct}%
          </p>
        </div>
      </div>

      {state.crucible.zealotry >= 75 ? (
        <p className="rounded-xl border border-amber-600/45 bg-amber-600/10 px-4 py-2.5 text-xs text-amber-800 dark:text-amber-300">
          Fanatical Zealotry ({Math.round(state.crucible.zealotry)}%) unsettles foreign envoys and reduces Knowledge output by 28%. Assign Scholars to temper dogma.
        </p>
      ) : null}

      {/* Merchant Caravan Strip */}
      <CollapsibleSection
        id="diplomacy-caravan"
        title={caravan.active ? `Caravan: ${caravan.traderName}` : 'Merchant Caravan'}
        summary={caravan.active ? `${formatDuration(caravanLeft)} left` : `In ${formatDuration(nextCaravanIn)}`}
        collapsed={Boolean(collapsedSections['diplomacy-caravan'])}
        onToggle={onToggleSection}
      >
        <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          {caravan.active ? (
            <>
              <p className="font-ledger text-xs text-[var(--muted)]">
                Give {formatNumber(caravan.giveAmount)} {RESOURCE_MAP[caravan.giveKey].label} for{' '}
                <strong className="text-[var(--fg)]">
                  {formatNumber(caravan.receiveAmount)} {RESOURCE_MAP[caravan.receiveKey].label}
                </strong>
              </p>
              <button
                type="button"
                disabled={!caravanAfford}
                onClick={onAcceptCaravan}
                className={`min-h-[44px] px-4 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                  caravanAfford
                    ? 'accent-btn'
                    : 'bg-[var(--surface-subtle)] text-[var(--muted)] cursor-not-allowed opacity-70'
                }`}
              >
                Accept Trade
              </button>
            </>
          ) : (
            <p className="text-xs text-[var(--muted)]">
              No merchant caravan in court. Next convoy arrives in{' '}
              <span className="font-ledger text-[var(--fg)]">{formatDuration(nextCaravanIn)}</span>.
            </p>
          )}
        </div>
      </CollapsibleSection>

      {/* Four Rival Civilizations */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {FACTIONS.map((fac) => {
          const fs = state.factions[fac.id];
          const cdSec = Math.max(0, Math.ceil((GIFT_COOLDOWN_MS - (nowMs - fs.lastGiftAt)) / 1000));
          const canGift = cdSec === 0 && canAfford(state.resources, { [fac.giftResource]: fac.giftAmount }).ok;
          const standingPct = ((fs.standing + 100) / 200) * 100;
          const relationLabel =
            fs.treaties.alliance
              ? 'Allied'
              : fs.standing >= 55
              ? 'Cordial'
              : fs.standing >= 15
              ? 'Neutral'
              : fs.standing >= -20
              ? 'Wary'
              : 'Hostile';

          return (
            <section key={fac.id} className="surface-panel rounded-xl overflow-hidden flex flex-col">
              <div className="h-1.5 w-full" style={{ backgroundColor: fac.bannerColor }} />
              <div className="p-4 space-y-3.5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="text-base font-semibold text-[var(--fg)]">{fac.name}</h2>
                    <p className="text-xs text-[var(--muted)]">
                      {fac.archetype} · {relationLabel}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={!canGift}
                    onClick={() => onGift(fac.id)}
                    className={`min-h-[40px] px-3 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                      canGift
                        ? 'accent-btn'
                        : 'bg-[var(--surface-subtle)] text-[var(--muted)] cursor-not-allowed opacity-70'
                    }`}
                  >
                    {cdSec > 0
                      ? `Wait ${cdSec}s`
                      : `Gift ${fac.giftAmount} ${RESOURCE_MAP[fac.giftResource].label}`}
                  </button>
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[var(--muted)]">Standing</span>
                    <span className="font-ledger font-semibold text-[var(--fg)]">{fs.standing} / 100</span>
                  </div>
                  <div className="h-2 w-full bg-[var(--surface-subtle)] overflow-hidden">
                    <div
                      className="h-full origin-left transition-transform duration-200"
                      style={{ width: '100%', transform: `scaleX(${standingPct / 100})`, backgroundColor: fac.bannerColor }}
                    />
                  </div>
                </div>

                <p className="text-xs text-[var(--muted)] leading-relaxed">
                  {fac.tradeSummary} <span className="text-[var(--fg)]">Alliance perk: {fac.alliancePerk}</span>
                </p>

                <div className="divide-y divide-[var(--border)] border-t border-[var(--border)] pt-1">
                  {TREATY_ORDER.map((tk) => {
                    const meta = TREATY_META[tk];
                    const active = fs.treaties[tk];
                    const meetsStanding = fs.standing >= meta.standingReq;
                    const meetsGold = state.resources.gold >= meta.goldCost;
                    const ready = !active && meetsStanding && meetsGold;
                    return (
                      <div key={tk} className="py-2.5 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[var(--fg)]">{meta.label}</p>
                          <p className="text-[11px] text-[var(--muted)]">
                            {active ? meta.desc : `Requires ${meta.standingReq} Standing · ${meta.goldCost} Gold`}
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={!ready}
                          onClick={() => onSignTreaty(fac.id, tk)}
                          className={`min-h-[38px] px-3 rounded-md text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                            active
                              ? 'text-emerald-700 dark:text-emerald-400 bg-[var(--surface-subtle)] cursor-default'
                              : ready
                              ? 'accent-btn'
                              : 'text-[var(--muted)] bg-[var(--surface-subtle)] opacity-65 cursor-not-allowed'
                          }`}
                        >
                          {active ? 'Active' : 'Sign'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
};
