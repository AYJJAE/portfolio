import { portfolioData, type Project } from './portfolio';

export type VaultWing = 'atrium' | 'projects' | 'return';

export type ArtifactArchetype =
  | 'flagship-knot'
  | 'crystal-octa'
  | 'data-gyro'
  | 'prism-ring'
  | 'bio-helix'
  | 'shield-cage'
  | 'orbit-core'
  | 'thermal-torus'
  | 'dna-lattice';

export interface VaultExhibitStop {
  stopIndex: number;
  id: string;
  code: string;
  wing: VaultWing;
  title: string;
  subtitle: string;
  /** World Z position of the 3D installation (camera frames ~11.5u ahead) */
  worldPosition: [number, number, number];
  /** Normalized progress along the Vault camera spline (0..1) */
  splineStop: number;
  accentColor: string;
  artifact?: ArtifactArchetype;
  project?: Project;
}

const ARTIFACT_ORDER: ArtifactArchetype[] = [
  'flagship-knot', // DHVANI
  'crystal-octa',  // KESO
  'data-gyro',     // DATAVIZ
  'prism-ring',    // EXPENSE-IQ
  'bio-helix',     // TREEVA
  'shield-cage',   // FACEPAY
  'orbit-core',    // MESSMATE
  'thermal-torus', // THERMORA
  'dna-lattice',   // METHYLPREDICT
];

/**
 * Previous Projects — The Legacy Vault Exhibit Registry (100% verbatim from `portfolioData.projects`).
 *  - Stop 0: Grand Arrival Atrium
 *  - Stops 1..9: The Engineering Archive (all 9 real projects)
 *  - Stop 10: Vault Return Portal
 */
const totalStops = 1 + portfolioData.projects.length + 1; // 11 stops (0..10)
const maxStopIdx = totalStops - 1; // 10

export const VAULT_EXHIBITS: VaultExhibitStop[] = [
  {
    stopIndex: 0,
    id: 'atrium',
    code: 'VAULT // 00',
    wing: 'atrium',
    title: 'Previous Projects',
    subtitle: 'The Legacy Vault · Engineering Archive',
    worldPosition: [0, 0, -4],
    splineStop: 0,
    accentColor: '#d4af37',
  },
  ...portfolioData.projects.map((project, idx): VaultExhibitStop => {
    const stopIndex = idx + 1;
    const isLeft = idx % 2 === 0;
    const z = -18 - idx * 14;
    return {
      stopIndex,
      id: `project-${project.id}`,
      code: `PROJ-${String(idx + 1).padStart(2, '0')}`,
      wing: 'projects',
      title: project.title,
      subtitle: project.isPeak
        ? 'Flagship Production Exhibit'
        : `Production Exhibit · ${project.category}`,
      worldPosition: [isLeft ? -2.9 : 2.9, 0, z],
      splineStop: stopIndex / maxStopIdx,
      accentColor: project.isPeak ? '#e5c158' : '#cbd5e1',
      artifact: ARTIFACT_ORDER[idx % ARTIFACT_ORDER.length],
      project,
    };
  }),
  {
    stopIndex: maxStopIdx,
    id: 'vault-return',
    code: 'EXIT // HUB',
    wing: 'return',
    title: 'Return to Multiverse',
    subtitle: 'Reverse Dimensional Gateway',
    worldPosition: [0, 0.6, -152],
    splineStop: 1.0,
    accentColor: '#22d3ee',
  },
];

export const FIRST_PROJECT_STOP = 1;
export const RETURN_PORTAL_STOP = maxStopIdx;
