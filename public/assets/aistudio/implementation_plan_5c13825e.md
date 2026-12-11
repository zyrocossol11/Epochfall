# Epochfall — Civilization Idle & Boss Strategy Plan

**Epochfall** evolves classic *CivClicker* settlement management into a focused, multi-epoch active-idle strategy game with a concrete endgame: guide a fledgling camp across five historical eras, balance economy, diplomacy, and military upkeep, and defeat the awakening **Ancient World-Eater** before the apocalypse consumes your empire. It runs offline as an installable Progressive Web App with smooth 60fps pixel-art visuals, procedural audio, upgradeable AFK progression, daily challenges, optional Google cloud syncing, and global leaderboards.

---

## User Review & Critical Decisions

> [!IMPORTANT]
> **Confirmed Choices from Clarification**
> - **Theme & Final Boss**: Historical epochs (Neolithic Dawn → Bronze Kingdom → Iron Empire → Industrial Citadel → Sovereign Zenith) culminating in a final apocalyptic battle against the **Ancient World-Eater (Jörmun-Kael)**.
> - **Combat Style**: Real-time **auto-battle with timed tactical power-ups** (react to telegraphed enemy strikes and boss phases with Shield Wall, Artillery Barrage, Field Apothecary, War Horn, and consumable Astral Aegis boosts).
> - **Default Appearance**: Automatically follows the user's **device theme** (`System` light or dark mode) on launch, with manual overrides (`System`, `Light`, `Dark`) inside Settings.
> - **Cloud Sync & Accounts**: **Instant offline play** saved locally on launch, with optional **Google Sign-In** to unlock cross-device cloud syncing and live global leaderboard submissions.

> [!NOTE]
> **Upcoming Interactive Step During Build**
> - Once you approve this plan, I will trigger the platform's **Firebase setup dialog** to provision Authentication (Google Sign-In) and Firestore for cloud saves and global leaderboards. If you prefer to play strictly offline, declining will still leave full local persistence intact.

---

## 1. Overview & Core Concept

- **What It Does**: Combines active clicking/tapping with deep incremental automation across five core pillars:
  1. **Tiered Economy & Realistic Upkeep**: Gather **Food, Wood, and Stone** (capped by Barns and Stockpiles), recover secondary byproducts (**Skins, Herbs, Ore**), assign specialists in workshops to craft **Leather, Metal, Piety, and Knowledge**, and earn **Gold** (via visiting merchant caravans, treaties, and conquest) plus **Astral Shards** (via achievements, stage clears, and daily challenges). Population requires Housing and Land, consumes Food continuously (with starvation warnings and casualties if neglected), and generates unrest/plague pressure mitigated by Morale, Graveyards, and Apothecaries.
  2. **Branching Tech Tree**: A connected visual technology graph divided into three doctrines—**Agronomy & Industry**, **Diplomacy & Civic Law**, and **Military & Siegecraft**—spanning all five epochs. Includes meaningful prerequisite paths and mutually exclusive doctrine milestones (such as *Feudal Levy* vs. *Standing Army* or *Trade Guilds* vs. *State Granaries*) that shape each run.
  3. **Neighboring Diplomacy**: Negotiate with four rival civilizations (*Verdant League*, *Ashen Syndicate*, *Aurelian Enclave*, and *Steppe Khanate*) featuring live Standing meters, gifts, Non-Aggression Pacts, Trade Routes, Research Accords, and Military Alliances. Allied factions reduce Doom acceleration and deploy active reinforcement perks during the World-Eater battle.
  4. **Campaign Conquest & Apocalyptic Boss**: Recruit balanced forces (Militia, Archers, Cavalry, Siege Engines, Vanguard Knights) with realistic resource upkeep to conquer **8 escalating stages** that expand Land and unlock higher epochs. Simultaneously, a rising **Doom Clock** tracks the awakening of the Ancient World-Eater. Clearing the final bastion triggers a **3-phase boss encounter** (*Tectonic Maw*, *Ash Storm*, *Eclipse Core*) with animated telegraphs where timing defensive and offensive power-ups determines survival.
  5. **Retention, Meta-Progression & Competition**: Features timestamped **AFK offline progression** (with a Welcome Back earnings summary), a **Shop** to upgrade offline efficiency, max AFK hours, and tactical charges, **18+ progressive Achievements**, **3 rotating daily challenges** synced to UTC midnight with a countdown timer, an in-app **Chronicle & critical alerts** feed (plus opt-in browser notifications), and a **Global Leaderboard**.
- **Target Audience**: Fans of deep incremental/idle management games (*CivClicker*, *Kittens Game*, *A Dark Room*) who want a crisp modern interface, genuine endgame tension, and seamless continuity between desktop and mobile play.
- **Key Value**: Removes the spreadsheet fatigue and endless aimlessness of classic text clickers while preserving satisfying resource chains, strategic tension, and real-time flow clarity.

---

## 2. User Experience & Visual Design

### Key User Flows
1. **First Launch (Title Overlay → Immediate Play)**: Opens directly to a crisp atmospheric pixel-art vista with the **Epochfall** title, concise premise, and a single `"Start Empire"` action (plus `"Continue Empire"` whenever a local save exists, and an unobtrusive optional Google Sign-In trigger). Choosing start drops straight into the active **Empire** workspace—zero forced sign-in walls or arrival popups.
2. **Active-Idle Loop (Empire View)**: Players tap primary gather controls with instant tactile feedback and floating pixel popups, construct Housing/Storage/Workshops, and assign workers with `×1 / ×10 / Max` steppers. Live net flow indicators (`+12.4/s` or `-2.1/s`) and inline mini-sparklines track production and growth in real time.
3. **Strategic Planning (Research & Diplomacy Views)**: Switch smoothly between the horizontal/pannable branching tech tree (filterable by doctrine, showing locked/available/researched states via text labels and icons, not color alone) and the Diplomacy board with faction cards, trade caravan offers, and coalition progress toward the World-Eater.
4. **Combat & Endgame (Campaign View)**: Select the next unlocked Conquest level (showing enemy power, terrain modifier, and rewards) or launch the **Ancient World-Eater** raid. The live battle canvas animates marching armies, projectiles, damage numbers, phase shifts, and boss warning telegraphs while five large bottom-anchored tactical power-up buttons show radial/linear cooldown states.
5. **Progression & Utility Hubs**: Secondary tools—**Shop** (offline speed, AFK cap, tactical edicts), **Daily Challenges**, and **Achievements**—are neatly segmented under clear workspace sub-tabs so navigation never bloats. **Rankings** shows filtered global leaderboards (`Empire Power`, `World-Eater Clears`, `Daily Score`). **Settings & Account** opens in a clean drawer/sheet housing Theme (`System / Light / Dark`), Music & SFX toggles + volume sliders, browser alert toggle, Google Sign-In & Cloud Sync status, PWA **Install App** button (with iOS Safari guide), Export/Import JSON backup, and Restart/Ascend controls.
6. **Victory & Replayability**: Slaying the World-Eater opens a dedicated victory summary highlighting elapsed time, Empire Power, casualties, treaties signed, and leaderboard rank, with direct actions to **Submit Score**, **Continue Endless Mode**, or **Ascend** into a new cycle with a permanent Legacy multiplier.

### Visual Identity & Theme
- **Aesthetic Direction**: Modern minimalist strategy framing paired with rich, hand-crafted pixel-art diorama scenes—restrained, editorial clarity around the numbers so the animated pixel settlement and boss arena serve as the single visual focal point.
- **Color Palette & Mood (60-30-10 Budget, Dual-Theme)**:
  - *Light Mode (Alabaster Stone)*: `--background` `#F5F6F8` (60% cool-tinted neutral canvas), `--surface` `#FFFFFF` with subtle `#E2E6EC` hairline borders (30% structural panels), `--foreground` `#111827`, `--muted` `#525C6A`, `--accent` `#B45309` (10% forged bronze-amber for primary actions and active states).
  - *Dark Mode (Dusk Slate)*: `--background` `#0E1116` (60% deep neutral slate), `--surface` `#161B22` with `#262D37` hairline borders (30% panels, delta ≤ 12%), `--foreground` `#F1F5F9` (with subtle optical tracking compensation), `--muted` `#8B949E`, `--accent` `#E0912D` (10% luminous ember-amber).
  - *Semantic Feedback*: Positive growth / allied states (`emerald`), caution / storage cap / boss telegraph (`amber`), deficit / famine / threat (`crimson`)—always accompanied by explicit signs, icons, or text labels (e.g., `Shortage`, `Full`, `Telegraph: Slam`) for color-blind clarity.
- **Typography & Hierarchy (2+1 Pairing)**:
  - *Display*: **Cinzel** (SemiBold/Bold) reserved strictly for the wordmark, epoch titles, victory header, and boss name—with balanced line wrapping (`text-wrap: balance`).
  - *Body & Controls*: **Plus Jakarta Sans** (Regular 400, SemiBold 600) for clean, single-line UI buttons, tabs, tooltips, and concise chronicle entries.
  - *Metrics & Ledgers*: **JetBrains Mono** with `tabular-nums` for all resource totals, per-second rates, timers, cooldowns, costs, and leaderboard scores.
- **Pixel Art & 4K / 60fps Presentation**:
  - A single batched set of **5 high-resolution generated pixel-art backdrops/plates** (Title panorama, Settlement backdrop, Ancient World-Eater arena, Diplomacy council banner, and Conquest frontier map) provides rich visual atmosphere with resilient CSS/SVG fallbacks.
  - A **device-pixel-ratio (DPR)-aware HTML5 Canvas overlay** renders animated pixel settlement structures scaling with empire size, wandering pixel villagers, smoke/ember particles, day/epoch sky tinting, dynamic battle sprites, projectiles, shockwaves, and floating gather/combat numbers at a smooth 60fps (`requestAnimationFrame` decoupled from throttled React UI updates, honoring `prefers-reduced-motion`).
- **Responsive Layout & Spatial Discipline**:
  - *Desktop (`1440px` baseline)*: Strict one-row, three-zone top bar (`Epochfall` wordmark — 5 single-line text tabs: `Empire`, `Research`, `Diplomacy`, `Campaign`, `Rankings` — 1 primary `Settings` button). Below sits a full-width structured layout pairing a sleek **Resource Ledger** sidebar with the panoramic settlement/battle canvas and two-column management panels—single-level surface elevation, hairline dividers, zero pill clutter (unboxed inline metadata separated by `·`), and zero nested card stacks.
  - *Mobile (`375px–430px`)*: Compact sticky top header (`48px`) + fixed ergonomic 5-destination bottom tab bar (`56px`), keeping combined sticky chrome compact and within mobile viewport ergonomics. All tappable controls enforce a minimum `44×44px` hitbox, `×1/×10/Max` controls sit cleanly inside natural thumb reach, and drawers open as slide-up bottom sheets.

### Interactive Feedback & Motion
- Button presses, tab transitions, and gather actions use crisp compositor-only animations (`transform`, `opacity`) settling within `100–200ms`.
- Active gathering spawns lightweight canvas floating numbers and subtle recoil; boss telegraphs display a clear charging bar and screen-shake burst (disabled under `prefers-reduced-motion`).
- Non-intrusive toast stack surfaces critical events (famine, caravan arrival, treaty shifts, boss tremor, achievements) without blocking gameplay controls, backed by a scrollable Chronicle panel.

---

## 3. Key Product Decisions & Trade-Offs

- **Decoupled Simulation Loop vs. Per-Frame React State**
  - *Chosen Approach*: Run the simulation ticker and canvas animation in dedicated engine refs (`requestAnimationFrame` for 60fps visuals, fixed-timestep simulation accumulation at 4 logic steps/sec for React HUD snapshots).
  - *Why*: Eliminates React re-render jank on mobile devices and keeps 4K/Retina canvas animations locked at 60fps even when dozens of workers, particles, and battle projectiles are active.
  - *Alternatives Considered*: Driving all counters and animations directly in React `setInterval` state, which drains battery and causes frame drops on phones.
- **High-DPI Pixel Art & Procedural Sprites for 4K Crispness**
  - *Chosen Approach*: Pair high-resolution generated pixel-art panoramas with DPR-scaled canvas pixel sprites (`imageSmoothingEnabled = false` on sprite layers) instead of shipping massive uncompressed video/4K sprite sheets.
  - *Why*: Preserves razor-sharp edges on 4K desktop monitors and Retina phones while keeping initial load fast and offline PWA cache footprints small.
- **Local-First Persistence + Debounced Firestore Cloud Sync**
  - *Chosen Approach*: Auto-save locally every few seconds and on visibility change for instant zero-latency offline play. When signed in with Google, synchronize to Firestore on explicit `"Sync Now"`, major milestones (conquest clear, epoch advance, ascension), and a gentle cooldown interval (`≥ 60s`, skipping no-op writes).
  - *Why*: Guarantees reliable offline progression, honors instant guest play, handles offline-to-online recovery cleanly (with a save conflict chooser if cloud timestamp is newer), and stays well within Firestore free-tier daily write/read quotas.
- **Procedural Web Audio Synthesizer vs. External Audio Files**
  - *Chosen Approach*: Generate both crisp retro sound effects and adaptive ambient chiptune background music natively using the Web Audio API with independent Music/SFX toggles and gain sliders.
  - *Why*: Works 100% offline with zero broken audio URLs, instant zero-buffering playback on rapid clicks, minimal bundle overhead, and dynamic musical layering when switching between calm empire building and the World-Eater boss fight.
- **Safe-Floor AFK Offline Simulation**
  - *Chosen Approach*: On return (after `≥ 30s` away), clamp elapsed time to the player's upgraded AFK cap, multiply by their upgraded Offline Speed rate, respect storage caps, and prevent offline food deficits from dropping population below a safe recovery threshold (while clearly reporting the shortfall in the Welcome Back drawer).
  - *Why*: Keeps realistic upkeep tension meaningful without punishing casual players by returning to a completely dead save.

---

## 4. Technical Architecture & Data Strategy *(Technical Reference)*

### System & Component Architecture

```text
┌──────────────────────────────────────────────────────────────────────────┐
│                         APP SHELL & PROVIDERS                            │
│  ErrorBoundary → Theme Manager (System/Light/Dark) → Auth & Sync Gate    │
│  PWA Service Worker (Workbox Precaching) · Online/Offline Watcher        │
└───────────────────────────────┬──────────────────────────────────────────┘
                                │
        ┌───────────────────────┼───────────────────────┐
        ▼                       ▼                       ▼
┌───────────────────┐  ┌─────────────────────┐  ┌──────────────────────────┐
│  SIMULATION CORE  │  │  MEDIA & FEEDBACK   │  │   PERSISTENCE & CLOUD    │
│ • Fixed-step tick │  │ • 60fps DPR Canvas  │  │ • Local Save & Backups   │
│ • Economy/Upkeep  │  │   (City & Battle)   │  │ • AFK Catch-Up Engine    │
│ • Tech & Modifiers│  │ • Generated Pixel   │  │ • Firebase Auth (Google) │
│ • Diplomacy Engine│  │   Backdrops (5)     │  │ • Firestore Cloud Saves  │
│ • Battle & Boss AI│  │ • Web Audio Synth   │  │   (per-user private doc) │
│ • Daily/Achieve   │  │   (BGM + SFX foley) │  │ • Firestore Leaderboards │
│ • Sparkline Ring  │  │ • Toast & Web Alert │  │   (public read, guarded) │
└─────────┬─────────┘  └──────────┬──────────┘  └─────────────┬────────────┘
          └───────────────────────┼───────────────────────────┘
                                  ▼
┌──────────────────────────────────────────────────────────────────────────┐
│                     RESPONSIVE VIEWPORT INTERFACE                        │
│  Top Bar (Desktop 3-Zone) / Compact Header + Bottom Thumb Bar (Mobile)   │
│  ┌─────────────────┐ ┌────────────────────────────────────────────────┐  │
│  │ Resource Ledger │ │ Active Primary View                            │  │
│  │ • Tiered counts │ │ • Empire   (Canvas · Gather · Build · Workers  │  │
│  │ • Net flow /s   │ │             · Sub-tabs: Shop / Daily / Medals) │  │
│  │ • Sparklines    │ │ • Research (3-Branch Interactive Tech Tree)    │  │
│  │ • Doom gauge    │ │ • Diplomacy(4 Factions · Treaties · Caravan)   │  │
│  │ • Chronicle log │ │ • Campaign (Battle Canvas · 8 Stages · Boss    │  │
│  └─────────────────┘ │             · Army Recruit · 5 Power-Ups)      │  │
│                      │ • Rankings (Global Leaderboard + Category Tabs)│  │
│                      └────────────────────────────────────────────────┘  │
│  Slide-Over Drawers / Bottom Sheets:                                     │
│  • Settings & Cloud Account (Theme, Audio, Alerts, PWA Install, Reset)   │
│  • Welcome Back AFK Summary · Save Conflict Resolver · Victory Screen    │
└──────────────────────────────────────────────────────────────────────────┘
```

### Data Model & State
- **Empire State (Local Storage & Private Cloud Save)**:
  - Identity & meta: Empire name, current epoch (`1–5`), run start timestamp, last active timestamp, ascension count, legacy multiplier, endless mode flag, version schema tag.
  - Resources & capacities: Current stock for all 11 currencies (`food`, `wood`, `stone`, `skins`, `herbs`, `ore`, `leather`, `metal`, `piety`, `knowledge`, `gold`, `shards`), computed storage limits, and short rolling history arrays (kept in-memory only, never written to disk/cloud) for real-time sparklines.
  - Population & civic health: Total population, idle workers, housing count, total land, used land, assigned job map (Farmers, Woodcutters, Miners, Tanners, Blacksmiths, Apothecaries, Clerics, Scholars), morale (`0–100`), unburied casualties, tax posture (`Low / Balanced / Heavy`).
  - Buildings & upgrades: Owned building counts, unlocked technology IDs, exclusive doctrine selections, shop upgrade levels (`offlineRateLevel`, `offlineCapLevel`, `gatherBoostLevel`, consumable `powerupCharges`, active timed edicts).
  - Diplomacy & world state: Per-faction standing (`-100..100`), active treaty flags, action cooldowns, visiting merchant caravan offer timer, Doom meter (`0–100%`).
  - Military & campaign: Garrison unit counts, active battle snapshot (stage/boss index, player/enemy HP, boss phase `1–3`, telegraph timer & incoming attack type, power-up cooldown timers), cleared stage indices, World-Eater victory record (cleared flag, fastest clear duration in seconds).
  - Progression logs: Unlocked achievement IDs, active UTC date key with daily challenge progress/claimed flags and cumulative daily score, recent bounded Chronicle entries (capped at 40 entries).
- **Cloud Security Boundaries (Firestore)**:
  - *Private Save Collection* (keyed by authenticated user UID): Strict owner-only read and write access with field-type, size, and payload-bound validation matching the blueprint schema verbatim. Contains serialized compact empire snapshot + updated timestamp + display name. No PII beyond the user's chosen empire/display label is exposed publicly.
  - *Public Leaderboard Collection* (keyed by authenticated user UID): Readable by anyone (or authenticated clients depending on guest preview—public read with bounded `limit(50)` ordered queries lets offline players view rankings immediately), writable strictly by the owning authenticated user with validated numeric ranges, monotonic/bounded sanity limits, and string length constraints.
- **User Preferences (Local Only)**: Theme mode (`system | light | dark`), music enabled + volume, SFX enabled + volume, browser notifications enabled, step buy multiplier (`1 | 10 | max`).

### Interactive Component & State Mapping
- **Gather & Stepper Controls** → Validate storage headroom, trigger crit chance roll, increment basic stock + secondary byproduct probability roll, emit canvas popup + SFX chime, record daily challenge progress.
- **Building & Worker Steppers** → Compute bulk geometric pricing for `×1 / ×10 / Max`, enforce affordability & land/housing/building-slot caps, mutate state cleanly with immediate rate recalculation and clear inline reason text when disabled (`Needs 12 Wood`, `Needs 1 Land`).
- **Branching Tech Tree** → Track prerequisite completion and exclusive branch locks; clicking an eligible node opens/confirms purchase inline, deducts Knowledge/Gold/resources, updates global modifier cache, unlocks gated buildings/units/epochs, and triggers epoch celebration when threshold milestones finish.
- **Diplomacy Actions & Caravan** → Enforce cooldown timers and Gold/resource cost validation; update faction standing, toggle recurring treaty upkeep/bonuses, apply coalition buffs when allied, and resolve merchant bulk trades with instant rollback-safe checks.
- **Campaign & Boss Arena** → Launch validates at least 1 living unit; auto-battle loop ticks army DPS vs. enemy DPS, schedules telegraphed heavy strikes (`Shield Wall` reduces damage by 80% and reflects stagger), handles phase transitions at 66% and 33% boss HP, awards Land/Gold/Shards on win, handles orderly retreat/defeat with casualty calculation (never soft-locking the empire), and triggers the Victory modal upon boss defeat.
- **Shop, Daily Challenges & Achievements** → Automatic passive listener flags completed challenges/achievements with one-click Claim buttons for Gold/Shards (preventing double claims via claimed ID sets); Shop upgrades deduct Gold/Shards and immediately scale AFK calculations or refill tactical charges.
- **Auth, Cloud Sync & Leaderboard** → Startup connectivity verification + structured Firestore error handling wrapped in an ErrorBoundary. Google popup sign-in fetches cloud save metadata, opens a **Choose Keep Local / Load Cloud** prompt if divergent, guards leaderboard queries with `limit(50)` and `documentId()` deterministic ordering, and renders explicit loading, offline-cached, empty, and error states.
- **PWA & Settings Drawer** → Captures browser install prompt event to show the `Install App` CTA (auto-hides in standalone mode; shows guided Share → Add to Home Screen modal on iOS Safari), toggles dark class on root synced with `prefers-color-scheme` media listener when set to `System`, wires live Web Audio gain changes, requests Notification permission strictly when toggled on, and validates imported JSON saves before replacing state.
