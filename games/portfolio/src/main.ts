import './styles.css';
import { GAMES, getSystem, type GameProject, type GameSystemTrack, type VersionSnapshot } from './data/catalog';

// Conditional polyfills per modern-web-guidance (only loaded when native support is missing)
if (!Object.hasOwn(HTMLElement.prototype, 'popover')) {
  void import('@oddbird/popover-polyfill');
}
if (!Object.hasOwn(HTMLElement.prototype, 'focusGroup')) {
  void import('@microsoft/focusgroup-polyfill').then((mod) => {
    if (typeof mod.polyfill === 'function') mod.polyfill(document.body);
  });
}

interface SelectionState {
  gameId: string;
  systemId: string;
  versionId: string;
  isPlaying: boolean;
}

const el = {
  header: document.getElementById('site-header') as HTMLElement,
  headerInner: document.getElementById('header-inner') as HTMLElement,
  siteMenu: document.getElementById('site-menu') as HTMLElement,
  gameTablist: document.getElementById('game-tablist') as HTMLElement,
  systemTablist: document.getElementById('system-tablist') as HTMLElement,
  versionSelect: document.getElementById('version-select') as HTMLSelectElement,
  versionDate: document.getElementById('version-date') as HTMLElement,
  stageCoordinate: document.getElementById('stage-coordinate') as HTMLElement,
  btnReload: document.getElementById('btn-reload') as HTMLButtonElement,
  btnFullscreen: document.getElementById('btn-fullscreen') as HTMLButtonElement,
  linkStandalone: document.getElementById('link-standalone') as HTMLAnchorElement,
  btnNotes: document.getElementById('btn-notes') as HTMLButtonElement,
  stageFrameWrap: document.getElementById('stage-frame-wrap') as HTMLElement,
  stagePoster: document.getElementById('stage-poster') as HTMLElement,
  stageLive: document.getElementById('stage-live') as HTMLElement,
  posterImage: document.getElementById('poster-image') as HTMLImageElement,
  posterTitle: document.getElementById('poster-title') as HTMLElement,
  posterMeta: document.getElementById('poster-meta') as HTMLElement,
  btnLaunch: document.getElementById('btn-launch') as HTMLButtonElement,
  briefHeading: document.getElementById('brief-heading') as HTMLElement,
  briefSummary: document.getElementById('brief-summary') as HTMLElement,
  specList: document.getElementById('spec-list') as HTMLElement,
  highlightsList: document.getElementById('highlights-list') as HTMLElement,
  extrasBlock: document.getElementById('extras-block') as HTMLElement,
  extrasList: document.getElementById('extras-list') as HTMLElement,
  matrixIntro: document.getElementById('matrix-intro') as HTMLElement,
  matrixBody: document.getElementById('matrix-body') as HTMLElement,
  notesDialog: document.getElementById('notes-dialog') as HTMLDialogElement,
  notesDialogTitle: document.getElementById('notes-dialog-title') as HTMLElement,
  notesDialogSubtitle: document.getElementById('notes-dialog-subtitle') as HTMLElement,
  notesDialogBody: document.getElementById('notes-dialog-body') as HTMLElement,
  notesRawLink: document.getElementById('notes-raw-link') as HTMLAnchorElement,
};

function resolveInitialState(): SelectionState {
  const params = new URLSearchParams(window.location.search);
  const game = GAMES.find((g) => g.id === params.get('game')) ?? GAMES[0];
  const track = game.tracks.find((t) => t.systemId === params.get('system')) ?? game.tracks[0];
  const version = track.versions.find((v) => v.id === params.get('version')) ?? track.versions[0];
  return {
    gameId: game.id,
    systemId: track.systemId,
    versionId: version.id,
    isPlaying: params.get('play') === '1',
  };
}

const state: SelectionState = resolveInitialState();

function getActiveSelection(): {
  game: GameProject;
  track: GameSystemTrack;
  version: VersionSnapshot;
} {
  const game = GAMES.find((g) => g.id === state.gameId) ?? GAMES[0];
  const track = game.tracks.find((t) => t.systemId === state.systemId) ?? game.tracks[0];
  const version = track.versions.find((v) => v.id === state.versionId) ?? track.versions[0];
  state.gameId = game.id;
  state.systemId = track.systemId;
  state.versionId = version.id;
  return { game, track, version };
}

function syncUrl(): void {
  const url = new URL(window.location.href);
  url.searchParams.set('game', state.gameId);
  url.searchParams.set('system', state.systemId);
  url.searchParams.set('version', state.versionId);
  if (state.isPlaying) {
    url.searchParams.set('play', '1');
  } else {
    url.searchParams.delete('play');
  }
  window.history.replaceState(null, '', url.toString());
}

function renderGameTabs(): void {
  el.gameTablist.innerHTML = '';
  for (const game of GAMES) {
    const selected = game.id === state.gameId;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'tab-btn';
    btn.textContent = game.title;
    btn.setAttribute('aria-selected', String(selected));
    if (selected) btn.setAttribute('focusgroupstart', '');
    btn.addEventListener('click', () => {
      if (state.gameId === game.id) return;
      state.gameId = game.id;
      state.systemId = game.tracks[0].systemId;
      state.versionId = game.tracks[0].versions[0].id;
      state.isPlaying = false;
      renderAll();
      btn.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    });
    el.gameTablist.append(btn);
  }
}

function renderSystemTabs(game: GameProject): void {
  el.systemTablist.innerHTML = '';
  for (const track of game.tracks) {
    const sys = getSystem(track.systemId);
    const selected = track.systemId === state.systemId;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'tab-btn';
    btn.style.setProperty('--tab-accent', sys.accent);
    btn.setAttribute('aria-selected', String(selected));
    if (selected) btn.setAttribute('focusgroupstart', '');

    const dot = document.createElement('span');
    dot.className = 'tab-dot';
    dot.setAttribute('aria-hidden', 'true');

    const name = document.createElement('span');
    name.textContent = sys.name;

    const code = document.createElement('span');
    code.className = 'tab-code';
    code.textContent = `(${sys.code})`;

    btn.append(dot, name, code);
    btn.addEventListener('click', () => {
      if (state.systemId === track.systemId) return;
      state.systemId = track.systemId;
      state.versionId = track.versions[0].id;
      state.isPlaying = false;
      renderAll();
      btn.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    });
    el.systemTablist.append(btn);
  }
}

function renderVersionSelect(track: GameSystemTrack, version: VersionSnapshot): void {
  el.versionSelect.innerHTML = '';
  for (const v of track.versions) {
    const opt = document.createElement('option');
    opt.value = v.id;
    opt.textContent = `${v.label}: ${v.title}`;
    opt.selected = v.id === version.id;
    el.versionSelect.append(opt);
  }
  el.versionDate.textContent = `Archived ${version.snapshotDate}`;
}

function mountLiveGame(game: GameProject, version: VersionSnapshot, systemName: string): void {
  el.stagePoster.hidden = true;
  el.stageLive.hidden = false;
  el.btnReload.hidden = false;
  el.btnFullscreen.hidden = false;

  el.stageLive.innerHTML = '';
  const iframe = document.createElement('iframe');
  iframe.src = version.entryUrl;
  iframe.title = `${game.title} (${systemName} ${version.label})`;
  iframe.allow = 'autoplay; fullscreen';
  el.stageLive.append(iframe);
}

function unmountLiveGame(): void {
  el.stageLive.innerHTML = '';
  el.stageLive.hidden = true;
  el.stagePoster.hidden = false;
  el.btnReload.hidden = true;
  el.btnFullscreen.hidden = true;
}

function renderStageAndBrief(game: GameProject, track: GameSystemTrack, version: VersionSnapshot): void {
  const sys = getSystem(track.systemId);
  document.documentElement.style.setProperty('--system-accent', sys.accent);
  document.documentElement.style.setProperty('--system-tint', sys.accentTint);

  el.stageCoordinate.innerHTML = '';
  const dot = document.createElement('span');
  dot.className = 'coord-dot';
  dot.setAttribute('aria-hidden', 'true');
  const coordText = document.createElement('span');
  coordText.textContent = `${game.title} / ${sys.name} (${sys.code}) / ${version.label}`;
  el.stageCoordinate.append(dot, coordText);

  el.linkStandalone.href = version.entryUrl;

  el.posterImage.src = version.previewImage;
  el.posterImage.alt = `Gameplay preview of ${track.workingTitle} (${sys.name} ${version.label})`;
  el.posterTitle.textContent = track.workingTitle;
  el.posterMeta.textContent = `${sys.name} (${sys.code}) · ${version.label} · ${version.stack}`;
  el.btnLaunch.textContent = `Play ${version.label} snapshot`;

  if (state.isPlaying) {
    mountLiveGame(game, version, sys.name);
  } else {
    unmountLiveGame();
  }

  el.briefHeading.textContent = `${track.workingTitle} (${version.label})`;
  el.briefSummary.textContent = version.summary;

  const specs: Array<[string, string]> = [
    ['System', `${sys.name} (${sys.code})`],
    ['Version', `${version.label} (${version.snapshotDate})`],
    ['Engine', version.stack],
    ['Art style', version.artStyle],
    ['Audio', version.audio],
    ['Controls', version.controls],
  ];

  el.specList.innerHTML = '';
  for (const [label, value] of specs) {
    const row = document.createElement('div');
    row.className = 'spec-row';
    const dt = document.createElement('dt');
    dt.textContent = label;
    const dd = document.createElement('dd');
    dd.textContent = value;
    row.append(dt, dd);
    el.specList.append(row);
  }

  el.highlightsList.innerHTML = '';
  for (const item of version.highlights) {
    const li = document.createElement('li');
    li.textContent = item;
    el.highlightsList.append(li);
  }

  if (version.extras && version.extras.length > 0) {
    el.extrasBlock.hidden = false;
    el.extrasList.innerHTML = '';
    for (const extra of version.extras) {
      const li = document.createElement('li');
      const a = document.createElement('a');
      a.href = extra.url;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.textContent = extra.label;
      li.append(a);
      el.extrasList.append(li);
    }
  } else {
    el.extrasBlock.hidden = true;
    el.extrasList.innerHTML = '';
  }
}

function renderMatrix(game: GameProject): void {
  el.matrixIntro.textContent = `Comparing every build system and archived version for ${game.title}. Each system track can evolve through independent versions over time.`;
  el.matrixBody.innerHTML = '';

  for (const track of game.tracks) {
    const sys = getSystem(track.systemId);
    const latest = track.versions[track.versions.length - 1];
    const isActiveTrack = track.systemId === state.systemId;

    const tr = document.createElement('tr');
    if (isActiveTrack) tr.classList.add('is-active');

    const tdSys = document.createElement('td');
    const sysWrap = document.createElement('div');
    sysWrap.className = 'system-cell';
    const dot = document.createElement('span');
    dot.className = 'tab-dot';
    dot.style.setProperty('--tab-accent', sys.accent);
    dot.setAttribute('aria-hidden', 'true');
    const sysText = document.createElement('span');
    sysText.textContent = `${sys.name} (${sys.code})`;
    sysWrap.append(dot, sysText);
    tdSys.append(sysWrap);

    const tdVersions = document.createElement('td');
    const verWrap = document.createElement('div');
    verWrap.className = 'version-links';
    for (const v of track.versions) {
      const vBtn = document.createElement('button');
      vBtn.type = 'button';
      vBtn.className = 'version-link-btn';
      vBtn.textContent = v.label;
      vBtn.addEventListener('click', () => {
        state.systemId = track.systemId;
        state.versionId = v.id;
        state.isPlaying = false;
        renderAll();
        document.getElementById('stage')?.scrollIntoView({ behavior: 'smooth' });
      });
      verWrap.append(vBtn);
    }
    tdVersions.append(verWrap);

    const tdStack = document.createElement('td');
    tdStack.textContent = latest.stack;

    const tdArt = document.createElement('td');
    tdArt.textContent = latest.artStyle;

    const tdScope = document.createElement('td');
    tdScope.textContent = latest.scope;

    const tdActions = document.createElement('td');
    const actionsWrap = document.createElement('div');
    actionsWrap.className = 'matrix-actions';

    const playBtn = document.createElement('button');
    playBtn.type = 'button';
    playBtn.className = 'text-action';
    playBtn.textContent = `Play ${latest.label}`;
    playBtn.addEventListener('click', () => {
      state.systemId = track.systemId;
      state.versionId = latest.id;
      state.isPlaying = true;
      renderAll();
      document.getElementById('stage')?.scrollIntoView({ behavior: 'smooth' });
    });

    const logBtn = document.createElement('button');
    logBtn.type = 'button';
    logBtn.className = 'text-action';
    logBtn.textContent = 'Build log';
    logBtn.addEventListener('click', () => {
      void openBuildLogDialog(game, track, latest);
    });

    actionsWrap.append(playBtn, logBtn);
    tdActions.append(actionsWrap);

    tr.append(tdSys, tdVersions, tdStack, tdArt, tdScope, tdActions);
    el.matrixBody.append(tr);
  }
}

function escapeHtml(raw: string): string {
  return raw
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function renderSimpleMarkdown(md: string): string {
  const lines = md.split('\n');
  const out: string[] = [];
  let inList = false;

  const closeList = () => {
    if (inList) {
      out.push('</ul>');
      inList = false;
    }
  };

  const inlineFormat = (text: string) =>
    escapeHtml(text)
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/\*([^*]+)\*/g, '<em>$1</em>')
      .replace(/`([^`]+)`/g, '<code>$1</code>');

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line === '---') {
      closeList();
      continue;
    }
    if (line.startsWith('### ')) {
      closeList();
      out.push(`<h3>${inlineFormat(line.slice(4))}</h3>`);
    } else if (line.startsWith('## ')) {
      closeList();
      out.push(`<h2>${inlineFormat(line.slice(3))}</h2>`);
    } else if (line.startsWith('# ')) {
      closeList();
      out.push(`<h2>${inlineFormat(line.slice(2))}</h2>`);
    } else if (line.startsWith('> ')) {
      closeList();
      out.push(`<blockquote>${inlineFormat(line.slice(2))}</blockquote>`);
    } else if (line.startsWith('- ') || line.startsWith('* ')) {
      if (!inList) {
        out.push('<ul>');
        inList = true;
      }
      out.push(`<li>${inlineFormat(line.slice(2))}</li>`);
    } else {
      closeList();
      out.push(`<p>${inlineFormat(line)}</p>`);
    }
  }
  closeList();
  return out.join('\n');
}

async function openBuildLogDialog(
  game: GameProject,
  track: GameSystemTrack,
  version: VersionSnapshot,
): Promise<void> {
  const sys = getSystem(track.systemId);
  el.notesDialogTitle.textContent = `${track.workingTitle} build log`;
  el.notesDialogSubtitle.textContent = `${game.title} / ${sys.name} (${sys.code}) / ${version.label} (${version.snapshotDate})`;
  el.notesRawLink.href = version.buildLogUrl;
  el.notesDialogBody.innerHTML = '<p>Loading build log...</p>';

  el.notesDialog.showModal();

  try {
    const res = await fetch(version.buildLogUrl);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const text = await res.text();
    const preview = text.length > 18000 ? `${text.slice(0, 18000)}\n\n... (truncated in preview; open raw markdown for full log)` : text;
    el.notesDialogBody.innerHTML = renderSimpleMarkdown(preview);
  } catch {
    el.notesDialogBody.innerHTML = '<p>Could not load the archived build log.</p>';
  }
}

function renderAll(): void {
  const { game, track, version } = getActiveSelection();
  renderGameTabs();
  renderSystemTabs(game);
  renderVersionSelect(track, version);
  renderStageAndBrief(game, track, version);
  renderMatrix(game);
  syncUrl();
}

// Event wiring
el.versionSelect.addEventListener('change', () => {
  state.versionId = el.versionSelect.value;
  state.isPlaying = false;
  renderAll();
});

el.btnLaunch.addEventListener('click', () => {
  state.isPlaying = true;
  const { game, track, version } = getActiveSelection();
  mountLiveGame(game, version, getSystem(track.systemId).name);
  syncUrl();
});

el.btnReload.addEventListener('click', () => {
  const { game, track, version } = getActiveSelection();
  mountLiveGame(game, version, getSystem(track.systemId).name);
});

el.btnFullscreen.addEventListener('click', () => {
  if (document.fullscreenElement) {
    void document.exitFullscreen();
  } else {
    void el.stageFrameWrap.requestFullscreen();
  }
});

el.btnNotes.addEventListener('click', () => {
  const { game, track, version } = getActiveSelection();
  void openBuildLogDialog(game, track, version);
});

// Reset dialog.returnValue on close per modern-web-guidance: dialog
el.notesDialog.addEventListener('close', () => {
  el.notesDialog.returnValue = '';
});

// Light-dismiss fallback for browsers without <dialog closedby="any">
if (!('closedBy' in HTMLDialogElement.prototype)) {
  const isOutside = (e: PointerEvent, dialog: HTMLDialogElement) => {
    const r = dialog.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  };
  let pressedOutside = false;
  el.notesDialog.addEventListener('pointerdown', (e) => {
    pressedOutside = isOutside(e, el.notesDialog);
  });
  el.notesDialog.addEventListener('pointerup', (e) => {
    if (pressedOutside && isOutside(e, el.notesDialog)) {
      el.notesDialog.close();
    }
  });
}

// Responsive navbar measurement (modern-web-guidance: navbar)
let lastHeaderWidth = 0;

function updateNavbarLayout(force = false): void {
  const currentWidth = el.header.clientWidth;
  const isCurrentlyWide = el.header.classList.contains('is-wide');
  if (!force && !isCurrentlyWide && currentWidth <= lastHeaderWidth) {
    lastHeaderWidth = currentWidth;
    return;
  }
  lastHeaderWidth = currentWidth;

  const wasOpen = el.siteMenu.matches(':popover-open') || el.siteMenu.classList.contains(':popover-open');
  el.header.classList.add('is-measuring');
  el.header.classList.add('is-wide');
  el.siteMenu.removeAttribute('popover');

  const fits = el.headerInner.scrollWidth <= el.headerInner.clientWidth;
  if (!fits) {
    el.header.classList.remove('is-wide');
    el.siteMenu.setAttribute('popover', 'auto');
    if (wasOpen && typeof el.siteMenu.showPopover === 'function') {
      try {
        el.siteMenu.showPopover();
      } catch {
        // Ignore if already open
      }
    }
  }

  requestAnimationFrame(() => {
    el.header.classList.remove('is-measuring');
  });
}

const navObserver = new ResizeObserver(() => updateNavbarLayout(false));
navObserver.observe(el.header);
navObserver.observe(el.siteMenu);
updateNavbarLayout(true);

// Close mobile popover menu when clicking an in-page link
el.siteMenu.addEventListener('click', (e) => {
  const target = e.target as HTMLElement | null;
  if (target?.tagName === 'A' && !el.header.classList.contains('is-wide')) {
    if (typeof el.siteMenu.hidePopover === 'function') {
      try {
        el.siteMenu.hidePopover();
      } catch {
        // Ignore
      }
    }
  }
});

// Scrolled header separation + aria-current updates
const updateScrolledHeader = () => {
  el.header.classList.toggle('is-scrolled', window.scrollY > 12);
};
window.addEventListener('scroll', updateScrolledHeader, { passive: true });
updateScrolledHeader();

// Initial render
renderAll();
