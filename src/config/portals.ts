export type AppRouteView =
  | 'landing'
  | 'about'
  | 'achievements'
  | 'skills'
  | 'portfolio'
  | 'informal'
  | 'playground';

export type PortalGeometryArchetype =
  | 'memory'
  | 'vault'
  | 'neural'
  | 'astrolabe'
  | 'eldritch'
  | 'lattice'
  | 'crown'
  | 'helix'
  | 'prism'
  | 'horizon'
  | 'beacon'
  | 'rift'
  | 'tesseract';

export interface PortalDefinition {
  id: string;
  sectorCode: string;
  label: string;
  subtitle: string;
  targetView: AppRouteView;
  sectionId?: string;
  hash: string;
  status: 'active' | 'future';
  /** Exact normalized camera stop along the 10-segment universe spline (k / 10) */
  scrollStop: number;
  /** World-space position in the 3D universe (spaced every 18 units along Z, framed at 15u ahead) */
  position: [number, number, number];
  /** Slight sculptural tilt [rx, ry, rz] in radians */
  rotation: [number, number, number];
  /** Visual radius scale */
  scale: number;
  /** Primary energy hue (hex) */
  primaryColor: string;
  /** Secondary plasma / rim hue (hex) */
  secondaryColor: string;
  /** Deep inner void hue (hex) */
  coreColor: string;
  /** Unique 3D sculptural ring architecture */
  archetype: PortalGeometryArchetype;
  /** Harmonic base frequency (Hz) for hover & warp sound design */
  harmonicHz: number;
  /** Unique shader seed for vortex noise */
  seed: number;
}

/**
 * Complete Multiverse Portal Registry (9 Portals along a 10-segment infinite corridor).
 * - Gate 01: About Me (Memory Universe)
 * - Gate 02: Playground (Future Dimension, brought forward to 2nd position)
 * - Gate 03: Previous Achievements (merged Projects & Certifications gateway)
 */
export const MULTIVERSE_PORTALS: PortalDefinition[] = [
  {
    id: 'about',
    sectorCode: '01',
    label: 'About Me',
    subtitle: 'The Memory Universe · Story & Photos',
    targetView: 'about',
    hash: '#about',
    status: 'active',
    scrollStop: 1 / 10,
    position: [-2.4, 0.7, -26],
    rotation: [0.05, 0.18, 0.03],
    scale: 1.24,
    primaryColor: '#f59e0b',
    secondaryColor: '#fde68a',
    coreColor: '#1b0d06',
    archetype: 'memory',
    harmonicHz: 293.66,
    seed: 1.13,
  },
  {
    id: 'playground',
    sectorCode: '02',
    label: 'Playground',
    subtitle: 'Future Dimension · Calibrating',
    targetView: 'playground',
    hash: '#playground',
    status: 'future',
    scrollStop: 2 / 10,
    position: [2.4, 0.55, -44],
    rotation: [-0.04, -0.2, 0.05],
    scale: 1.14,
    primaryColor: '#c084fc',
    secondaryColor: '#94a3b8',
    coreColor: '#0e071a',
    archetype: 'tesseract',
    harmonicHz: 329.63,
    seed: 19.43,
  },
  {
    id: 'projects',
    sectorCode: '03',
    label: 'Previous Projects',
    subtitle: 'The Legacy Vault · Engineering Archive',
    targetView: 'achievements',
    sectionId: 'projects',
    hash: '#projects',
    status: 'active',
    scrollStop: 3 / 10,
    position: [-2.5, 0.5, -62],
    rotation: [0.04, 0.2, -0.03],
    scale: 1.28,
    primaryColor: '#d4af37',
    secondaryColor: '#e2e8f0',
    coreColor: '#12100c',
    archetype: 'vault',
    harmonicHz: 246.94,
    seed: 2.71,
  },
  {
    id: 'skills',
    sectorCode: '04',
    label: 'Skills',
    subtitle: 'The Neural Nexus · Technical Architecture',
    targetView: 'skills',
    sectionId: 'skills',
    hash: '#skills',
    status: 'active',
    scrollStop: 4 / 10,
    position: [2.5, 0.45, -80],
    rotation: [-0.06, -0.22, 0.04],
    scale: 1.24,
    primaryColor: '#00e5ff',
    secondaryColor: '#3b82f6',
    coreColor: '#030b1c',
    archetype: 'neural',
    harmonicHz: 329.63,
    seed: 4.19,
  },
  {
    id: 'experience',
    sectorCode: '05',
    label: 'Journey',
    subtitle: 'Education & Leadership',
    targetView: 'portfolio',
    sectionId: 'experience',
    hash: '#experience',
    status: 'active',
    scrollStop: 5 / 10,
    position: [-2.5, 0.7, -98],
    rotation: [0.05, 0.22, 0.04],
    scale: 1.16,
    primaryColor: '#10b981',
    secondaryColor: '#06b6d4',
    coreColor: '#021c16',
    archetype: 'helix',
    harmonicHz: 349.23,
    seed: 7.41,
  },
  {
    id: 'competitions',
    sectorCode: '06',
    label: 'Competitions',
    subtitle: 'Competing Journey & Wins',
    targetView: 'portfolio',
    sectionId: 'competitions',
    hash: '#competitions',
    status: 'active',
    scrollStop: 6 / 10,
    position: [2.5, 0.5, -116],
    rotation: [-0.06, -0.22, -0.04],
    scale: 1.18,
    primaryColor: '#f43f5e',
    secondaryColor: '#fb923c',
    coreColor: '#26040c',
    archetype: 'prism',
    harmonicHz: 392.0,
    seed: 9.07,
  },
  {
    id: 'upcoming',
    sectorCode: '07',
    label: 'Upcoming',
    subtitle: 'Horizon Labs & Dhvani',
    targetView: 'portfolio',
    sectionId: 'upcoming',
    hash: '#upcoming',
    status: 'active',
    scrollStop: 7 / 10,
    position: [-2.5, 0.6, -134],
    rotation: [0.07, 0.2, 0.03],
    scale: 1.2,
    primaryColor: '#a855f7',
    secondaryColor: '#22d3ee',
    coreColor: '#160428',
    archetype: 'horizon',
    harmonicHz: 440.0,
    seed: 11.29,
  },
  {
    id: 'contact',
    sectorCode: '08',
    label: 'Connect',
    subtitle: 'Direct Signal & Links',
    targetView: 'portfolio',
    sectionId: 'contact',
    hash: '#contact',
    status: 'active',
    scrollStop: 8 / 10,
    position: [2.4, 0.7, -152],
    rotation: [-0.05, -0.2, 0.04],
    scale: 1.15,
    primaryColor: '#2dd4bf',
    secondaryColor: '#60a5fa',
    coreColor: '#031d1f',
    archetype: 'beacon',
    harmonicHz: 493.88,
    seed: 13.57,
  },
  {
    id: 'informal',
    sectorCode: '09',
    label: 'Informal',
    subtitle: 'Valorant & Cinema Console',
    targetView: 'informal',
    hash: '#informal',
    status: 'active',
    scrollStop: 9 / 10,
    position: [-2.3, 0.6, -170],
    rotation: [0.04, 0.18, -0.06],
    scale: 1.24,
    primaryColor: '#ec4899',
    secondaryColor: '#ff4655',
    coreColor: '#210314',
    archetype: 'rift',
    harmonicHz: 523.25,
    seed: 16.91,
  },
];

export function findPortalByHash(hash: string): PortalDefinition | undefined {
  const clean = hash.toLowerCase().trim();
  if (clean === '#projects' || clean === '#achievements' || clean === '#previous-projects') {
    return MULTIVERSE_PORTALS.find((p) => p.id === 'projects');
  }
  return MULTIVERSE_PORTALS.find((p) => p.hash === clean || `#${p.id}` === clean);
}
