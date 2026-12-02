import { portfolioData, type Experience } from './portfolio';

export interface TemporalChapter {
  id: string;
  index: number;
  roman: string;
  eraTag: string;
  yearRange: string;
  shortYear: string;
  chapterTitle: string;
  atmosphereLabel: string;
  isPresent?: boolean;
  isCurrentPursuit?: boolean;
  /** Exact preserved record from `portfolioData.experience` (undefined only for Present Horizon) */
  experience?: Experience;
  /** Optional real photograph from public/ lazily loaded when approaching this chapter */
  memoryPhotoUrl?: string;
  memoryPhotoCaption?: string;
  /** Normalized scroll stop along the Temporal Continuum (0.0 -> 1.0) */
  scrollStop: number;
  /** 3D position of the milestone installation along the Z-corridor */
  worldPosition: [number, number, number];
  /** Chapter atmospheric palette */
  primaryColor: string;
  secondaryColor: string;
  fogColor: string;
  accentGlow: string;
}

const byId = new Map<string, Experience>(portfolioData.experience.map((e) => [e.id, e]));
const eduFoundations = byId.get('edu-3') ?? portfolioData.experience[portfolioData.experience.length - 1];
const eduDiploma = byId.get('edu-2') ?? portfolioData.experience[1];
const eduDegree = byId.get('edu-1') ?? portfolioData.experience[0];

/**
 * Chronological Chapters of the Temporal Continuum (Earliest -> Present Horizon).
 * Every institution, role, period, location, and description is sourced verbatim from
 * `portfolioData.experience`. Zero fictional milestones or future achievements.
 */
export const TEMPORAL_CHAPTERS: TemporalChapter[] = [
  {
    id: 'chapter-foundations',
    index: 0,
    roman: 'I',
    eraTag: 'CHAPTER I · FOUNDATIONS',
    yearRange: '2014 – 2022',
    shortYear: '2014–22',
    chapterTitle: 'Origins & Leadership Foundations',
    atmosphereLabel: 'Nostalgic Amber Tesseract',
    experience: eduFoundations,
    memoryPhotoUrl: '/pfp.jpeg',
    memoryPhotoCaption: 'Aarya Joshi · Early Foundations',
    scrollStop: 0.06,
    worldPosition: [-2.2, 0.4, -18],
    primaryColor: '#f59e0b',
    secondaryColor: '#fde68a',
    fogColor: '#120a12',
    accentGlow: 'rgba(245, 158, 11, 0.32)',
  },
  {
    id: 'chapter-polytechnic',
    index: 1,
    roman: 'II',
    eraTag: 'CHAPTER II · EXPANSION',
    yearRange: '2022 – 2025',
    shortYear: '2022–25',
    chapterTitle: 'Electronics, Leadership & Campus Impact',
    atmosphereLabel: 'Violet Mirror Continuum',
    experience: eduDiploma,
    memoryPhotoUrl: '/profilecard.jpeg',
    memoryPhotoCaption: 'Aarya Joshi · Engineering & Stage',
    scrollStop: 0.4,
    worldPosition: [2.4, 0.65, -52],
    primaryColor: '#8b5cf6',
    secondaryColor: '#f59e0b',
    fogColor: '#0d061c',
    accentGlow: 'rgba(139, 92, 246, 0.34)',
  },
  {
    id: 'chapter-vlsi',
    index: 2,
    roman: 'III',
    eraTag: 'CHAPTER III · FRONTIER',
    yearRange: '2025 – 2028',
    shortYear: '2025–28',
    chapterTitle: 'VLSI & Semiconductor Architecture',
    atmosphereLabel: 'Iridescent Quantum Lattice',
    isCurrentPursuit: true,
    experience: eduDegree,
    scrollStop: 0.74,
    worldPosition: [-2.0, 0.85, -86],
    primaryColor: '#c084fc',
    secondaryColor: '#f8fafc',
    fogColor: '#080518',
    accentGlow: 'rgba(192, 132, 252, 0.36)',
  },
  {
    id: 'chapter-present',
    index: 3,
    roman: '∞',
    eraTag: 'THE PRESENT MOMENT',
    yearRange: 'PRESENT',
    shortYear: 'Now',
    chapterTitle: 'The journey is far from over.',
    atmosphereLabel: 'Open Cosmic Horizon',
    isPresent: true,
    scrollStop: 1.0,
    worldPosition: [0, 1.1, -118],
    primaryColor: '#f8fafc',
    secondaryColor: '#fbbf24',
    fogColor: '#050310',
    accentGlow: 'rgba(248, 250, 252, 0.28)',
  },
];

export const PRESENT_HORIZON_MESSAGE = 'The journey is far from over.';
