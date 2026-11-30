export interface BuildSystem {
  id: string;
  code: string;
  name: string;
  accent: string;
  accentTint: string;
  summary: string;
}

export interface SnapshotExtraLink {
  label: string;
  url: string;
}

export interface VersionSnapshot {
  id: string;
  label: string;
  title: string;
  snapshotDate: string;
  entryUrl: string;
  buildLogUrl: string;
  previewImage: string;
  stack: string;
  artStyle: string;
  scope: string;
  audio: string;
  controls: string;
  summary: string;
  highlights: string[];
  extras?: SnapshotExtraLink[];
}

export interface GameSystemTrack {
  systemId: string;
  workingTitle: string;
  approachSummary: string;
  versions: VersionSnapshot[];
}

export interface GameProject {
  id: string;
  title: string;
  tagline: string;
  premise: string;
  genre: string;
  setting: string;
  tracks: GameSystemTrack[];
}

export const SYSTEMS: Record<string, BuildSystem> = {
  cc: {
    id: 'cc',
    code: 'cc',
    name: 'Claude Code',
    accent: '#C2410C',
    accentTint: '#FFF4ED',
    summary: 'Agentic CLI build workflow focused on Phaser 4, data-driven regions, and automated verification.',
  },
  agy: {
    id: 'agy',
    code: 'agy',
    name: 'Antigravity',
    accent: '#0F766E',
    accentTint: '#ECFDF7',
    summary: 'Agentic IDE build workflow focused on Phaser 3, bespoke gouache art direction, and tactile mini-puzzles.',
  },
};

export const GAMES: GameProject[] = [
  {
    id: 'cozy-hakuba',
    title: 'Cozy Hakuba',
    tagline: 'Move from Tokyo to Hakuba, revive the valley, and grow a mobile van-life business across winter and green seasons.',
    premise:
      'One shared cozy-game brief inspired by Spiritfarer and Cozy Grove: restore Hakuba village region by region without combat, customize a camper van that serves as home and storefront, and keep the valley thriving when easy winter ski traffic gives way to the quieter green season.',
    genre: 'Cozy village revival and van-life sim',
    setting: 'Hakuba Valley, Nagano',
    tracks: [
      {
        systemId: 'cc',
        workingTitle: 'Hakuba Wake-Up',
        approachSummary:
          'Built out the full 10-region valley arc, van chassis tiers, balance simulator, and a hand-composed sampled band soundtrack with an automated Gemini audio critique loop.',
        versions: [
          {
            id: 'v0',
            label: 'V0',
            title: 'Initial prototype',
            snapshotDate: '2026-11-29',
            entryUrl: '/builds/cozy-hakuba/cc/v0/index.html',
            buildLogUrl: '/builds/cozy-hakuba/cc/v0/build-log.md',
            previewImage: '/previews/cozy-hakuba-cc-v0.png',
            stack: 'Phaser 4, TypeScript, Vite',
            artStyle: 'Crisp SVG diorama sprites and Zen Maru Gothic HUD',
            scope: 'All 10 Hakuba regions, 3 van chassis tiers, helpers, and festival ending',
            audio: 'Sampled live-band soundtrack plus synthesized UI and seasonal ambience',
            controls: 'WASD or arrow keys to walk, E or Space to interact, Esc for pause menu, M to mute',
            summary:
              'Complete end-to-end prototype covering all 10 Hakuba sub-regions from Train Station to Lake Aokiko, with save slots, seasonal reports, café and soba trades, and custom sampled music.',
            highlights: [
              'All 10 Hakuba sub-regions implemented through data-driven layouts and mini-game configs',
              'Modular van interior with 3 chassis tiers, café and soba businesses, and village helpers',
              'Winter and green season cycling backed by a headless balance simulation',
              'Hand-composed multi-instrument soundtrack using CC0 bass, drum, and guitar samples',
            ],
            extras: [
              { label: 'Asset catalog', url: '/builds/cozy-hakuba/cc/v0/catalog.html' },
              { label: 'Music audition', url: '/builds/cozy-hakuba/cc/v0/audition.html' },
            ],
          },
        ],
      },
      {
        systemId: 'agy',
        workingTitle: 'Cozy Hakuba: Van Life & Village Restoration',
        approachSummary:
          'Focused on an editorial Shinshu travel-zine art direction, an Oito Line boarding pass character creator, and handcrafted interactive mini-puzzles across the first three regions.',
        versions: [
          {
            id: 'v0',
            label: 'V0',
            title: 'Initial prototype',
            snapshotDate: '2026-11-29',
            entryUrl: '/builds/cozy-hakuba/agy/v0/index.html',
            buildLogUrl: '/builds/cozy-hakuba/agy/v0/build-log.md',
            previewImage: '/previews/cozy-hakuba-agy-v0.png',
            stack: 'Phaser 3, TypeScript, Vite',
            artStyle: 'Shinshu travel zine UI and Canvas2D gouache overworld diorama',
            scope: 'Phase 1 vertical slice (3 regions), camper van studio, and 4 tactile mini-puzzles',
            audio: 'Procedural dream-pop band engine with sampled guitars, bass, drums, and hall reverb',
            controls: 'Click to explore and interact, bottom dock for quests, van studio, and valley map',
            summary:
              'Visual vertical slice across Train Station, Snow Peak Land Station, and Happo-One Bus Terminal with bespoke gouache sprites, a cutaway Kei van studio, and upgraded tactile puzzles.',
            highlights: [
              'Shinshu Travel Zine editorial UI with an Oito Line boarding pass character creator',
              'Radial color-wake overworld diorama with custom Canvas2D gouache sprites',
              'Upgraded tactile puzzles: Onsen pipe conduit flow, Takibi firepit blowpipe, and Shuttle dispatch logic board',
              'Sampled guitar, bass, and drum audio engine with toggleable background music',
            ],
          },
        ],
      },
    ],
  },
];

export function getSystem(systemId: string): BuildSystem {
  return (
    SYSTEMS[systemId] ?? {
      id: systemId,
      code: systemId,
      name: systemId.toUpperCase(),
      accent: '#1D4ED8',
      accentTint: '#EFF6FF',
      summary: 'Experimental game build system.',
    }
  );
}
