import { portfolioData, type Competition } from './portfolio';

export type ArenaTier = 'champion' | 'podium' | 'contender';

export interface ArenaStation {
  id: string;
  index: number;
  code: string;
  competition: Competition;
  tier: ArenaTier;
  accentColor: string;
  /** World-space position along the circular colosseum ring */
  worldPosition: [number, number, number];
  /** Radial angle around the central arena dais (radians) */
  angle: number;
  /** Optional genuine extended metadata — only rendered when actually present */
  team?: string;
  challenge?: string;
  solution?: string;
  photos?: { url: string; caption?: string }[];
  demoUrl?: string;
  repoUrl?: string;
  presentationUrl?: string;
}

export interface ArenaChronicleEra {
  year: string;
  count: number;
  firstStationIndex: number;
}

function classifyTier(placement: string): ArenaTier {
  const lower = placement.toLowerCase();
  if (lower === 'winner' || lower === 'best speaker') return 'champion';
  if (lower.includes('runner')) return 'podium';
  return 'contender';
}

function accentForTier(tier: ArenaTier): string {
  if (tier === 'champion') return '#ff1e3c';
  if (tier === 'podium') return '#e2e8f0';
  return '#94a3b8';
}

function slugify(value: string, idx: number): string {
  const base = value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `${base}-${idx + 1}`;
}

const ARENA_RING_RADIUS = 12.6;

/**
 * Strictly preserves every single competition in `portfolioData.competitions`
 * with zero fabricated details, dates, rankings, or awards.
 */
export const ARENA_STATIONS: ArenaStation[] = portfolioData.competitions.map(
  (competition, idx, list) => {
    // Start at front-center (-PI/2 in XZ -> facing +Z camera) and wrap clockwise cleanly
    const angle = (idx / list.length) * Math.PI * 2;
    const x = Math.sin(angle) * ARENA_RING_RADIUS;
    const z = Math.cos(angle) * ARENA_RING_RADIUS;
    const tier = classifyTier(competition.placement);
    // Subtle colosseum height alternation for dramatic 3D silhouette
    const baseY = tier === 'champion' ? 0.35 : 0.0;

    return {
      id: slugify(competition.event, idx),
      index: idx,
      code: String(idx + 1).padStart(2, '0'),
      competition,
      tier,
      accentColor: accentForTier(tier),
      worldPosition: [x, baseY, z],
      angle,
    };
  }
);

export const ARENA_CHRONICLE_ERAS: ArenaChronicleEra[] = (() => {
  const map = new Map<string, ArenaChronicleEra>();
  ARENA_STATIONS.forEach((st) => {
    const existing = map.get(st.competition.year);
    if (existing) {
      existing.count++;
    } else {
      map.set(st.competition.year, {
        year: st.competition.year,
        count: 1,
        firstStationIndex: st.index,
      });
    }
  });
  return Array.from(map.values());
})();

export const ARENA_STATION_MAP = new Map(ARENA_STATIONS.map((s) => [s.id, s]));
