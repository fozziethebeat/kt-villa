import { REGION_MAP } from '../state/content';
import { store } from '../state/store';
import { ActiveStationOrder, RegionId, Season, VanBuildSummary } from '../state/types';

interface CounterGuest {
  name: string;
  emoji: string;
  portraitUrl?: string;
  isStewardVip: boolean;
  station: ActiveStationOrder;
  wantsLocalIngredient: boolean;
  localIngredientName?: string;
  localIngredientIcon?: string;
  localBonusYen: number;
  cravingLine: string;
}

const WINTER_TRAVELERS = [
  { name: 'Mika (Snowboarder)', emoji: '🏂' },
  { name: 'Ken (Powder Skier)', emoji: '⛷️' },
  { name: 'Yuna (Oito Traveler)', emoji: '🧣' },
  { name: 'Riku (Backcountry)', emoji: '🎿' },
  { name: 'Hina (Onsen Guest)', emoji: '🧤' },
  { name: 'Sota (Local Guide)', emoji: '🏔️' },
];

const GREEN_TRAVELERS = [
  { name: 'Ren (MTB Rider)', emoji: '🚵' },
  { name: 'Saki (Alps Hiker)', emoji: '🥾' },
  { name: 'Haru (Photographer)', emoji: '📷' },
  { name: 'Mei (Camp Artist)', emoji: '🎨' },
  { name: 'Kaito (Kayaker)', emoji: '🛶' },
  { name: 'Aya (Tokyo Weekender)', emoji: '👒' },
];

export interface ServiceShiftResult {
  earnedYen: number;
  customersServed: number;
  servedStewardCraving: boolean;
}

export function mountTactileServiceCounter(
  container: HTMLElement,
  regionId: RegionId,
  season: Season,
  build: VanBuildSummary,
  onComplete: (result: ServiceShiftResult) => void
): void {
  const regDef = REGION_MAP[regionId];
  const regProg = store.getState().regions[regionId];
  const stations = build.activeStations;
  const totalGuests = Math.max(2, build.expectedCustomers);
  const travelers = season === 'winter' ? WINTER_TRAVELERS : GREEN_TRAVELERS;

  // Build guest queue: Guest #2 is the Regional Steward VIP if Beat 1 isn't complete yet!
  const queue: CounterGuest[] = Array.from({ length: totalGuests }, (_, idx) => {
    const station = stations[idx % stations.length];
    const isStewardVip = !regProg.stewardCravingServed && Boolean(regDef.stewardCravingName) && idx === 1;
    if (isStewardVip) {
      return {
        name: `${regDef.stewardName} (VIP)`,
        emoji: '🏮',
        portraitUrl: regDef.portraitUrl,
        isStewardVip: true,
        station,
        wantsLocalIngredient: Boolean(regDef.localIngredientName),
        localIngredientName: regDef.localIngredientName,
        localIngredientIcon: regDef.localIngredientIcon,
        localBonusYen: regDef.localIngredientBonusYen ?? 60,
        cravingLine: `One ${regDef.stewardCravingName || station.itemName}, made with local ${regDef.localIngredientName || 'care'}!`,
      };
    }

    const guest = travelers[idx % travelers.length];
    const wantsLocal = Boolean(regDef.localIngredientName) && idx % 2 === 0;
    return {
      name: guest.name,
      emoji: guest.emoji,
      isStewardVip: false,
      station,
      wantsLocalIngredient: wantsLocal,
      localIngredientName: wantsLocal ? regDef.localIngredientName : undefined,
      localIngredientIcon: wantsLocal ? regDef.localIngredientIcon : undefined,
      localBonusYen: wantsLocal ? (regDef.localIngredientBonusYen ?? 55) : 0,
      cravingLine: wantsLocal
        ? `${station.itemIcon} ${station.itemName} + ${regDef.localIngredientIcon} ${regDef.localIngredientName}!`
        : `${station.itemIcon} One ${station.itemName}, please!`,
    };
  });

  let guestIdx = 0;
  let pickedStationId: string | null = null;
  let pickedFinish: 'none' | 'standard' | 'local' = 'none';
  let streak = 0;
  let mochiShield = build.mochiAutoSave;
  let totalEarned = 0;
  let servedCount = 0;
  let servedStewardCraving = false;
  let timeLeft = build.shiftDurationSec;
  let finished = false;
  let feedback = 'Tap the matching Van Station → Pick a Garnish/Finish → Slide Order!';

  let timerId: number | null = window.setInterval(() => {
    if (finished) return;
    timeLeft = Math.max(0, timeLeft - 1);
    const timerEl = container.querySelector('#shift-timer-val');
    if (timerEl) timerEl.textContent = `⏱️ ${timeLeft}s`;
    if (timeLeft <= 0) {
      finishShift();
    }
  }, 1000);

  const cleanup = () => {
    if (timerId !== null) {
      window.clearInterval(timerId);
      timerId = null;
    }
  };
  container.closest('dialog')?.addEventListener('close', cleanup, { once: true });

  const finishShift = () => {
    if (finished) return;
    finished = true;
    cleanup();

    const rushGoal = regDef.rushRevenueGoal;
    const hitGoal = rushGoal ? totalEarned >= rushGoal : false;

    container.innerHTML = `
      <div class="service-receipt-card">
        <h3>🧾 End-of-Shift Receipt — ${regDef.name}</h3>
        <div class="van-build-stats-bar">
          <div class="build-stat-box">
            <span class="bs-label">👥 Served</span>
            <span class="bs-val">${servedCount} / ${queue.length}</span>
          </div>
          <div class="build-stat-box">
            <span class="bs-label">🔥 Best Streak</span>
            <span class="bs-val">${streak}×</span>
          </div>
          <div class="build-stat-box">
            <span class="bs-label">💰 Earned</span>
            <span class="bs-val">¥${totalEarned}</span>
          </div>
          <div class="build-stat-box">
            <span class="bs-label">🎯 Rush Goal</span>
            <span class="bs-val">${rushGoal ? (hitGoal ? '✓ Met!' : `¥${totalEarned}/¥${rushGoal}`) : '✓ Cozy'}</span>
          </div>
        </div>
        ${
          servedStewardCraving
            ? `<div class="season-warning-banner">💛 <strong>${regDef.stewardName} loved your signature craving!</strong> Check in with them for Beat 2 of their story!</div>`
            : ''
        }
        <div class="modal-footer-actions">
          <button type="button" id="btn-collect-shift-pay" class="primary-cta-btn" autofocus>💰 Collect ¥${totalEarned} &amp; Close Window</button>
        </div>
      </div>
    `;

    container.querySelector('#btn-collect-shift-pay')?.addEventListener('click', () => {
      onComplete({
        earnedYen: totalEarned,
        customersServed: servedCount,
        servedStewardCraving,
      });
    });
  };

  const render = () => {
    if (finished) return;
    const cur = queue[guestIdx];
    const inv = store.getState().inventory;
    const localName = regDef.localIngredientName;
    const localStock = localName ? inv[localName] || 0 : 0;
    const rushGoal = regDef.rushRevenueGoal;
    const rushPct = rushGoal ? Math.min(100, Math.round((totalEarned / rushGoal) * 100)) : 0;

    // Deduplicate station buttons by moduleId
    const uniqueStations: ActiveStationOrder[] = [];
    const seen = new Set<string>();
    for (const s of stations) {
      if (!seen.has(s.moduleId)) {
        seen.add(s.moduleId);
        uniqueStations.push(s);
      }
    }

    const canServe = pickedStationId !== null && pickedFinish !== 'none';

    container.innerHTML = `
      <div class="service-counter-stage">
        <div class="counter-top-hud">
          <span class="chip-btn active" id="shift-timer-val">⏱️ ${timeLeft}s</span>
          <span class="chip-btn">👥 Guest ${guestIdx + 1}/${queue.length}</span>
          <span class="chip-btn">🔥 Streak ${streak}×</span>
          <span class="chip-btn">💰 ¥${totalEarned}${rushGoal ? ` / ¥${rushGoal}` : ''}</span>
          ${mochiShield ? '<span class="buff-pill mochi-ready">🐕 Streak Shield</span>' : ''}
        </div>

        ${
          rushGoal
            ? `<div class="rush-progress-bar"><div class="rush-fill" style="width: ${rushPct}%"></div><span>Neighborhood Rush Goal: ¥${totalEarned} / ¥${rushGoal}</span></div>`
            : ''
        }

        <div class="customer-window-scene ${cur.isStewardVip ? 'vip-guest' : ''}">
          <div class="customer-avatar-pill">
            ${
              cur.portraitUrl
                ? `<img src="${cur.portraitUrl}" alt="${cur.name}" class="counter-portrait-img" />`
                : `<span class="cust-emoji">${cur.emoji}</span>`
            }
            <div>
              <strong>${cur.name}</strong>
              <div class="sub-note">${cur.isStewardVip ? '⭐ Steward Craving Visit!' : `Base Pay: ¥${cur.station.payout}`}</div>
            </div>
          </div>
          <div class="customer-speech-bubble">
            "${cur.cravingLine}"
          </div>
        </div>

        <div class="counter-tray-preview">
          <span><strong>Serving Tray:</strong></span>
          <span class="tray-slot ${pickedStationId ? 'filled' : ''}">
            ${
              pickedStationId
                ? `${uniqueStations.find((s) => s.moduleId === pickedStationId)?.itemIcon} ${
                    uniqueStations.find((s) => s.moduleId === pickedStationId)?.itemName
                  }`
                : '1. Pick Station'
            }
          </span>
          <span>+</span>
          <span class="tray-slot ${pickedFinish !== 'none' ? 'filled' : ''}">
            ${
              pickedFinish === 'local' && localName
                ? `${regDef.localIngredientIcon} ${localName} (+¥${regDef.localIngredientBonusYen})`
                : pickedFinish === 'standard'
                ? '✨ Standard Finish'
                : '2. Pick Garnish'
            }
          </span>
        </div>

        <div class="counter-workbench">
          <div class="wb-group">
            <span class="wb-label">1. Your Van Stations</span>
            <div class="wb-buttons">
              ${uniqueStations
                .map(
                  (s) => `
                <button type="button" class="wb-btn ${pickedStationId === s.moduleId ? 'selected' : ''}" data-pick-station="${s.moduleId}">
                  <span>${s.itemIcon}</span>
                  <span>${s.actionVerb}</span>
                </button>
              `
                )
                .join('')}
            </div>
          </div>

          <div class="wb-group">
            <span class="wb-label">2. Local Hakuba Pantry &amp; Finish</span>
            <div class="wb-buttons">
              <button type="button" class="wb-btn ${pickedFinish === 'standard' ? 'selected' : ''}" data-pick-finish="standard">
                <span>✨</span>
                <span>Standard Finish</span>
              </button>
              ${
                localName
                  ? `<button type="button" class="wb-btn local-btn ${pickedFinish === 'local' ? 'selected' : ''}" data-pick-finish="local" ${
                      localStock <= 0 ? 'disabled' : ''
                    }>
                      <span>${regDef.localIngredientIcon}</span>
                      <span>${localName} (${localStock})</span>
                    </button>`
                  : ''
              }
            </div>
          </div>
        </div>

        <div class="counter-footer">
          <span class="sub-note">${feedback}</span>
          <button type="button" id="btn-slide-order" class="primary-cta-btn" ${canServe ? '' : 'disabled'}>🛎️ Slide Across Counter!</button>
        </div>
      </div>
    `;

    container.querySelectorAll<HTMLButtonElement>('[data-pick-station]').forEach((btn) => {
      btn.addEventListener('click', () => {
        pickedStationId = btn.dataset.pickStation!;
        render();
      });
    });

    container.querySelectorAll<HTMLButtonElement>('[data-pick-finish]').forEach((btn) => {
      btn.addEventListener('click', () => {
        pickedFinish = btn.dataset.pickFinish as 'standard' | 'local';
        render();
      });
    });

    container.querySelector('#btn-slide-order')?.addEventListener('click', () => {
      if (!pickedStationId || pickedFinish === 'none') return;

      const rightStation = pickedStationId === cur.station.moduleId;
      let usedLocal = false;
      if (pickedFinish === 'local' && localName) {
        usedLocal = store.consumeIngredient(localName);
      }

      if (rightStation) {
        streak++;
        const streakBonus = 1 + Math.min(0.6, (streak - 1) * (build.mochiAutoSave ? 0.2 : 0.15));
        const localPay = usedLocal ? (regDef.localIngredientBonusYen ?? 55) : 0;
        const vipBonus = cur.isStewardVip ? 60 : 0;
        const orderTotal = Math.round(cur.station.payout * streakBonus + localPay + build.passivePerGuest + vipBonus);

        totalEarned += orderTotal;
        servedCount++;
        if (cur.isStewardVip) {
          servedStewardCraving = true;
          feedback = `💛 ${regDef.stewardName} beamed! "${cur.station.itemName} hits the spot!" (+¥${orderTotal})`;
        } else {
          feedback = `✨ Served ${cur.name} (+¥${orderTotal} · ${streak}× Streak!)`;
        }
      } else {
        if (mochiShield) {
          mochiShield = false;
          const fallbackPay = Math.round(cur.station.payout * 0.8 + build.passivePerGuest);
          totalEarned += fallbackPay;
          servedCount++;
          feedback = `🐕 Mochi charmed ${cur.name}—streak protected! (+¥${fallbackPay})`;
        } else {
          streak = 0;
          const fallbackPay = Math.round(cur.station.payout * 0.5);
          totalEarned += fallbackPay;
          servedCount++;
          feedback = `😅 Wrong station for ${cur.name} (wanted ${cur.station.itemName}) — +¥${fallbackPay}`;
        }
      }

      pickedStationId = null;
      pickedFinish = 'none';
      guestIdx++;

      if (guestIdx >= queue.length) {
        finishShift();
      } else {
        render();
      }
    });
  };

  render();
}
