export type AppRouteView =
  | 'landing'
  | 'about'
  | 'achievements'
  | 'skills'
  | 'journey'
  | 'competitions'
  | 'contact'
  | 'portfolio'
  | 'informal'
  | 'playground';

export type PortalGeometryArchetype =
  | 'memory'
  | 'vault'
  | 'neural'
  | 'temporal'
  | 'arena'
  | 'commArray'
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
  /** Clean canonical URL path (no # symbol), e.g. '/about', '/projects', '/journey' */
  path: string;
  status: 'active' | 'future';
  /** Exact normalized camera stop along the 8-segment universe spline (k / 8) */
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
 * Complete Multiverse Portal Registry (7 Active/Reserved Portals along an 8-segment infinite corridor).
 * Upcoming & Informal portals have been archived and removed with zero empty gaps.
 * - Gate 01: About Me (Memory Universe)
 * - Gate 02: Playground (Future Dimension — kept in 2nd position)
 * - Gate 03: Previous Projects (The Legacy Vault)
 * - Gate 04: Skills (The Neural Nexus)
 * - Gate 05: Journey (Education & Leadership)
 * - Gate 06: Competitions (The Arena)
 * - Gate 07: Connect (Direct Signal & Links)
 */
export const MULTIVERSE_PORTALS: PortalDefinition[] = [
  {
    id: 'about',
    sectorCode: '01',
    label: 'About Me',
    subtitle: 'The Memory Universe · Story & Photos',
    targetView: 'about',
    path: '/about',
    status: 'active',
    scrollStop: 1 / 8,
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
    path: '/playground',
    status: 'future',
    scrollStop: 2 / 8,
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
    path: '/projects',
    status: 'active',
    scrollStop: 3 / 8,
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
    path: '/skills',
    status: 'active',
    scrollStop: 4 / 8,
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
    subtitle: 'The Temporal Continuum · 2014 → Present',
    targetView: 'journey',
    sectionId: 'experience',
    path: '/journey',
    status: 'active',
    scrollStop: 5 / 8,
    position: [-2.5, 0.7, -98],
    rotation: [0.05, 0.22, 0.04],
    scale: 1.24,
    primaryColor: '#8b5cf6',
    secondaryColor: '#f59e0b',
    coreColor: '#0c041c',
    archetype: 'temporal',
    harmonicHz: 349.23,
    seed: 7.41,
  },
  {
    id: 'competitions',
    sectorCode: '06',
    label: 'Competitions',
    subtitle: 'The Arena · Championships & Hackathons',
    targetView: 'competitions',
    sectionId: 'competitions',
    path: '/competitions',
    status: 'active',
    scrollStop: 6 / 8,
    position: [2.5, 0.5, -116],
    rotation: [-0.06, -0.22, -0.04],
    scale: 1.26,
    primaryColor: '#ff1e3c',
    secondaryColor: '#e2e8f0',
    coreColor: '#1c0308',
    archetype: 'arena',
    harmonicHz: 392.0,
    seed: 9.07,
  },
  {
    id: 'contact',
    sectorCode: '07',
    label: 'Connect',
    subtitle: 'The Communication Array · Deep-Space Signal',
    targetView: 'contact',
    sectionId: 'contact',
    path: '/contact',
    status: 'active',
    scrollStop: 7 / 8,
    position: [-2.4, 0.65, -134],
    rotation: [0.05, 0.2, 0.04],
    scale: 1.24,
    primaryColor: '#10b981',
    secondaryColor: '#fef3c7',
    coreColor: '#021510',
    archetype: 'commArray',
    harmonicHz: 493.88,
    seed: 13.57,
  },
];

export function findPortalByPath(rawPath: string): PortalDefinition | undefined {
  const clean = rawPath.replace(/\/+$/, '').toLowerCase().trim() || '/';
  if (clean === '/projects' || clean === '/achievements' || clean === '/previous-projects') {
    return MULTIVERSE_PORTALS.find((p) => p.id === 'projects');
  }
  if (clean === '/competitions' || clean === '/arena') {
    return MULTIVERSE_PORTALS.find((p) => p.id === 'competitions');
  }
  if (clean === '/contact' || clean === '/connect' || clean === '/comms' || clean === '/array') {
    return MULTIVERSE_PORTALS.find((p) => p.id === 'contact');
  }
  if (clean === '/journey' || clean === '/experience' || clean === '/temporal' || clean === '/timeline') {
    return MULTIVERSE_PORTALS.find((p) => p.id === 'experience');
  }
  return MULTIVERSE_PORTALS.find((p) => p.path === clean || `/${p.id}` === clean);
}
