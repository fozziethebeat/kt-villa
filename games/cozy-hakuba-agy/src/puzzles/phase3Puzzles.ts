import { PersonalityId } from '../state/types';
import { PuzzleCallbacks } from './miniPuzzles';

/* ============================================================================
 * PHASE 3 PUZZLE 8 (Tsugaike Kogen): Mizubasho Boardwalk Joinery
 * Match each cedar plank span to the exact marshland gap width!
 * ========================================================================== */

interface BoardwalkGap {
  id: number;
  label: string;
  needMeters: number;
  placedMeters: number | null;
}

const PLANK_POOL = [
  { meters: 4, label: '4m Long Cedar' },
  { meters: 2, label: '2m Short Cedar' },
  { meters: 5, label: '5m Arch Beam' },
  { meters: 3, label: '3m Mid Cedar' },
];

export function mountTsugaikeBoardwalkPuzzle(
  container: HTMLElement,
  _personality: PersonalityId,
  callbacks: PuzzleCallbacks
): void {
  const gaps: BoardwalkGap[] = [
    { id: 0, label: 'Span A · 2m Bog', needMeters: 2, placedMeters: null },
    { id: 1, label: 'Span B · 5m Stream', needMeters: 5, placedMeters: null },
    { id: 2, label: 'Span C · 3m Reeds', needMeters: 3, placedMeters: null },
    { id: 3, label: 'Span D · 4m Pond', needMeters: 4, placedMeters: null },
  ];
  let selectedPlank: number | null = 2;
  let note = 'Select a cedar plank below, then click the marshland span with the matching width!';

  const render = () => {
    const usedMeters = new Set(gaps.map((g) => g.placedMeters).filter((v): v is number => v !== null));
    const solvedCount = gaps.filter((g) => g.placedMeters === g.needMeters).length;

    container.innerHTML = `
      <div class="puzzle-shell">
        <div class="puzzle-top-info">
          <p class="sub-note">${note}</p>
          <span class="chip-btn ${solvedCount === 4 ? 'active' : ''}">🪵 Spans: ${solvedCount} / 4</span>
        </div>

        <div class="boardwalk-marsh-row">
          ${gaps
            .map((g) => {
              const ok = g.placedMeters === g.needMeters;
              return `
              <button type="button" class="marsh-span-slot ${ok ? 'ok' : ''}" data-gap="${g.id}" ${ok ? 'disabled' : ''}>
                <span class="marsh-label">${g.label}</span>
                <span class="marsh-visual">${ok ? '🪵━━━🪵' : '🌊 🌿 🌊'}</span>
                <span class="sub-note">${ok ? `✓ ${g.placedMeters}m Fitted!` : `Needs ${g.needMeters}m plank`}</span>
              </button>
            `;
            })
            .join('')}
        </div>

        <div class="plank-picker-row">
          ${PLANK_POOL.map((p) => {
            const used = usedMeters.has(p.meters);
            const active = selectedPlank === p.meters && !used;
            return `
              <button type="button" class="chip-btn ${active ? 'active' : ''}" data-plank="${p.meters}" ${used ? 'disabled' : ''}>
                🪵 ${p.label}${used ? ' ✓' : ''}
              </button>
            `;
          }).join('')}
        </div>

        <div class="modal-footer-actions">
          <button type="button" id="btn-instant-solve-puzzle" class="secondary-btn">✨ Quick Joinery</button>
        </div>
      </div>
    `;

    container.querySelectorAll<HTMLButtonElement>('[data-plank]').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedPlank = Number(btn.dataset.plank);
        render();
      });
    });

    container.querySelectorAll<HTMLButtonElement>('[data-gap]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const gIdx = Number(btn.dataset.gap);
        const gap = gaps[gIdx];
        if (selectedPlank === null) {
          note = 'Pick a cedar plank first!';
          render();
          return;
        }
        if (selectedPlank === gap.needMeters) {
          gap.placedMeters = selectedPlank;
          const remaining = PLANK_POOL.find((p) => !gaps.some((x) => x.placedMeters === p.meters));
          selectedPlank = remaining ? remaining.meters : null;
          note = `✨ Snug cedar fit on ${gap.label}!`;
          render();
          if (gaps.every((x) => x.placedMeters === x.needMeters)) {
            callbacks.onToast('🔔 Tsugaike Mizubasho Boardwalk repaired! The summit bell chimes!');
            window.setTimeout(() => callbacks.onSolved(110), 500);
          }
        } else {
          note = `💡 Grandma Yumi smiles: "That ${selectedPlank}m plank doesn't match the ${gap.needMeters}m gap!"`;
          render();
        }
      });
    });

    container.querySelector('#btn-instant-solve-puzzle')?.addEventListener('click', () => {
      gaps.forEach((g) => {
        g.placedMeters = g.needMeters;
      });
      render();
      window.setTimeout(() => callbacks.onSolved(110), 450);
    });
  };

  render();
}

/* ============================================================================
 * PHASE 3 PUZZLE 9 (Oide Bridge): Shinshu Soba Slicing & Postcard Viewfinder
 * Step 1: Slice 3 even buckwheat soba ribbons on the cutting rhythm bar.
 * Step 2: Pan the viewfinder to frame Oide Suspension Bridge & Mt. Shirouma!
 * ========================================================================== */

export function mountOideSobaFramePuzzle(
  container: HTMLElement,
  _personality: PersonalityId,
  callbacks: PuzzleCallbacks
): void {
  let stage: 'soba' | 'frame' | 'done' = 'soba';
  let slices = 0;
  let knifePos = 15;
  let knifeDir = 1;
  let animId: number | null = null;
  let panX = 18; // Target sweet center: 45..55

  const stopLoop = () => {
    if (animId !== null) {
      cancelAnimationFrame(animId);
      animId = null;
    }
  };
  container.closest('dialog')?.addEventListener('close', () => stopLoop(), { once: true });

  const startSobaStage = () => {
    container.innerHTML = `
      <div class="puzzle-shell">
        <p class="sub-note"><strong>Step 1/2 · Shinshu Buckwheat Soba:</strong> Tap <strong>🔪 Slice Soba</strong> 3 times as the knife glides across the golden board!</p>
        <div class="blowpipe-stage">
          <div class="timing-bar-track">
            <div class="timing-sweet-spot" style="left: 34%; width: 32%">
              <span>★ EVEN RIBBON ZONE ★</span>
            </div>
            <div id="soba-knife-marker" class="timing-marker" style="left: 15%">🔪</div>
          </div>
          <div id="soba-count-note" class="sub-note">Slices completed: <strong>${slices} / 3</strong></div>
          <div class="modal-footer-actions">
            <button type="button" id="btn-slice-soba" class="primary-cta-btn" autofocus>🔪 Slice Soba</button>
            <button type="button" id="btn-instant-solve-puzzle" class="secondary-btn">✨ Quick Heritage Showcase</button>
          </div>
        </div>
      </div>
    `;

    const marker = container.querySelector('#soba-knife-marker') as HTMLElement | null;
    const countNote = container.querySelector('#soba-count-note');

    const step = () => {
      if (stage !== 'soba') return;
      knifePos += knifeDir * 1.35;
      if (knifePos >= 94) knifeDir = -1;
      if (knifePos <= 6) knifeDir = 1;
      if (marker) marker.style.left = `${knifePos}%`;
      animId = requestAnimationFrame(step);
    };
    animId = requestAnimationFrame(step);

    container.querySelector('#btn-slice-soba')?.addEventListener('click', () => {
      slices++;
      if (countNote) {
        countNote.innerHTML = `Slices completed: <strong>${slices} / 3</strong> ✨`;
      }
      if (slices >= 3) {
        stopLoop();
        stage = 'frame';
        renderFrameStage();
      }
    });

    container.querySelector('#btn-instant-solve-puzzle')?.addEventListener('click', () => {
      stopLoop();
      stage = 'done';
      callbacks.onSolved(120);
    });
  };

  const renderFrameStage = () => {
    const aligned = panX >= 44 && panX <= 56;
    container.innerHTML = `
      <div class="puzzle-shell">
        <p class="sub-note"><strong>Step 2/2 · Oide Postcard Framing:</strong> Pan the camera until <strong>🌉 Oide Bridge &amp; 🏔️ Three Peaks</strong> center inside the golden frame!</p>
        <div class="postcard-viewfinder">
          <div class="vf-scene" style="transform: translateX(${(50 - panX) * 2.4}px)">
            <span>🏔️ 🌉 🏡</span>
          </div>
          <div class="vf-reticle ${aligned ? 'aligned' : ''}">
            <span>${aligned ? '★ PERFECT COMPOSITION ★' : '[ Center the Bridge ]'}</span>
          </div>
        </div>
        <div class="plank-picker-row">
          <button type="button" id="btn-pan-left" class="secondary-btn">← Pan Left</button>
          <button type="button" id="btn-pan-right" class="secondary-btn">Pan Right →</button>
          <button type="button" id="btn-snap-postcard" class="primary-cta-btn">📷 Snap Postcard!</button>
        </div>
      </div>
    `;

    container.querySelector('#btn-pan-left')?.addEventListener('click', () => {
      panX = Math.max(10, panX - 8);
      renderFrameStage();
    });
    container.querySelector('#btn-pan-right')?.addEventListener('click', () => {
      panX = Math.min(90, panX + 8);
      renderFrameStage();
    });
    container.querySelector('#btn-snap-postcard')?.addEventListener('click', () => {
      if (panX >= 44 && panX <= 56) {
        stage = 'done';
        callbacks.onToast('📷 Gorgeous Oide Bridge postcard captured! Masaru is thrilled (+¥120)!');
        window.setTimeout(() => callbacks.onSolved(120), 450);
      } else {
        callbacks.onToast('📷 Pan a little closer to center Oide Bridge inside the frame!');
      }
    });
  };

  startSobaStage();
}

/* ============================================================================
 * PHASE 3 PUZZLE 10 (Lake Aokiko): Firefly Lantern Reflections
 * Rotate 4 floating cedar lantern buoys so their warm reflection beams point
 * along the sanctuary route: [→, ↓, →, ↑] guiding the fireflies home!
 * ========================================================================== */

interface BuoyNode {
  label: string;
  angle: number; // 0=→, 90=↓, 180=←, 270=↑
  targetAngle: number;
}

export function mountAokikoFireflyPuzzle(
  container: HTMLElement,
  _personality: PersonalityId,
  callbacks: PuzzleCallbacks
): void {
  const buoys: BuoyNode[] = [
    { label: 'Buoy 1 · Solar Pier', angle: 90, targetAngle: 0 },      // needs →
    { label: 'Buoy 2 · Mirror Cove', angle: 180, targetAngle: 90 },   // needs ↓
    { label: 'Buoy 3 · Deep Spring', angle: 270, targetAngle: 0 },    // needs →
    { label: 'Buoy 4 · Willow Bank', angle: 90, targetAngle: 270 },   // needs ↑
  ];
  let solved = false;

  const arrowFor = (deg: number) => (deg === 0 ? '→' : deg === 90 ? '↓' : deg === 180 ? '←' : '↑');

  const render = () => {
    const alignedCount = buoys.filter((b) => b.angle === b.targetAngle).length;
    container.innerHTML = `
      <div class="puzzle-shell">
        <div class="puzzle-top-info">
          <p class="sub-note">
            Rotate the 4 floating cedar lanterns on Lake Aokiko so their beams follow the firefly path:
            <strong>→  ↓  →  ↑</strong> toward the Sanctuary Willow!
          </p>
          <span class="chip-btn ${alignedCount === 4 ? 'active' : ''}">✨ Guided: ${alignedCount} / 4</span>
        </div>

        <div class="firefly-lake-board">
          ${buoys
            .map((b, idx) => {
              const ok = b.angle === b.targetAngle;
              return `
              <button type="button" class="buoy-tile ${ok ? 'aligned' : ''}" data-buoy="${idx}" ${solved ? 'disabled' : ''}>
                <span class="buoy-lantern">${ok ? '✨🏮' : '🏮'}</span>
                <span class="buoy-arrow">${arrowFor(b.angle)}</span>
                <span class="buoy-name">${b.label}</span>
              </button>
            `;
            })
            .join('')}
        </div>

        <div class="modal-footer-actions">
          <button type="button" id="btn-instant-solve-puzzle" class="secondary-btn">✨ Guide All Fireflies</button>
        </div>
      </div>
    `;

    container.querySelectorAll<HTMLButtonElement>('[data-buoy]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (solved) return;
        const idx = Number(btn.dataset.buoy);
        buoys[idx].angle = (buoys[idx].angle + 90) % 360;
        if (buoys.every((b) => b.angle === b.targetAngle)) {
          solved = true;
          render();
          callbacks.onToast('✨ Hundreds of fireflies dance across Lake Aokiko!');
          window.setTimeout(() => callbacks.onSolved(150), 550);
        } else {
          render();
        }
      });
    });

    container.querySelector('#btn-instant-solve-puzzle')?.addEventListener('click', () => {
      if (solved) return;
      buoys.forEach((b) => {
        b.angle = b.targetAngle;
      });
      solved = true;
      render();
      window.setTimeout(() => callbacks.onSolved(150), 450);
    });
  };

  render();
}
