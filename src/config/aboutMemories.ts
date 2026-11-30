import { portfolioData, type Experience } from './portfolio';

export interface MemoryPhotograph {
  id: string;
  imageUrl: string;
  title: string;
  subtitle: string;
  /** Exact verbatim description pulled directly from existing portfolio data — zero fabrication */
  associatedText: string;
  /** 3D position in the Memory Universe constellation */
  worldPosition: [number, number, number];
  /** Slight organic rotation [rx, ry, rz] */
  worldRotation: [number, number, number];
  /** Aspect ratio (width / height) */
  aspect: number;
  /** Chapter index this photograph anchors */
  chapterIndex: number;
}

export interface YearMemorySlide {
  id: string;
  yearLabel: string;
  period: string;
  title: string;
  organization: string;
  location: string;
  /** Drop your real photo at this path in `public/memories/` to replace the placeholder automatically */
  imageUrl: string;
  /** File path hint displayed on the darkroom placeholder until the real photo is added */
  placeholderPath: string;
  /** Set to false once your photo is placed, or leave true — real existing images still render automatically */
  isPlaceholder: boolean;
  /** Exact verbatim authentic details from portfolioData */
  details: string[];
}

/**
 * Strictly authentic personal photographs & verbatim content from portfolioData.
 */
export const MEMORY_PHOTOGRAPHS: MemoryPhotograph[] = [
  {
    id: 'portrait-night',
    imageUrl: portfolioData.personal.avatarUrl, // /pfp.jpeg
    title: portfolioData.personal.name,
    subtitle: `${portfolioData.personal.title} ${portfolioData.personal.highlightTitle}`,
    associatedText: portfolioData.personal.aboutParagraphs[0],
    worldPosition: [3.2, 0.45, -19],
    worldRotation: [0.03, -0.26, -0.02],
    aspect: 1.0,
    chapterIndex: 1,
  },
  {
    id: 'portrait-formal',
    imageUrl: '/profilecard.jpeg',
    title: portfolioData.personal.name,
    subtitle: 'Socially Awkward or Awkwardly Social ?',
    associatedText: portfolioData.personal.aboutParagraphs[1],
    worldPosition: [-3.3, 0.35, -39],
    worldRotation: [-0.02, 0.28, 0.02],
    aspect: 1.33,
    chapterIndex: 2,
  },
];

// Pull exact verbatim experience records from portfolioData
const eduVcet = portfolioData.experience[0];
const eduPoly = portfolioData.experience[1];
const eduCambridge = portfolioData.experience[2];

/**
 * Chapter IV: Photo Slide Through the Years.
 * Placeholder slots automatically switch to your real photographs the moment you
 * drop the matching image files into `public/memories/` (or update `imageUrl`).
 */
export const YEAR_MEMORY_SLIDES: YearMemorySlide[] = [
  {
    id: 'slide-2014-2022',
    yearLabel: '2014 – 2022',
    period: eduCambridge.period,
    title: eduCambridge.role,
    organization: eduCambridge.company,
    location: eduCambridge.location,
    imageUrl: '/memories/2014-2022.jpg',
    placeholderPath: 'public/memories/2014-2022.jpg',
    isPlaceholder: true,
    details: eduCambridge.description,
  },
  {
    id: 'slide-2022-2023',
    yearLabel: '2022 – 2023',
    period: 'Sep 2022 – 2023',
    title: eduPoly.role,
    organization: eduPoly.company,
    location: eduPoly.location,
    imageUrl: '/memories/2022-2023.jpg',
    placeholderPath: 'public/memories/2022-2023.jpg',
    isPlaceholder: true,
    details: [eduPoly.description[3], eduPoly.description[4]],
  },
  {
    id: 'slide-2023-2025',
    yearLabel: '2023 – 2025',
    period: eduPoly.period,
    title: eduPoly.role,
    organization: eduPoly.company,
    location: eduPoly.location,
    imageUrl: '/memories/2023-2025.jpg',
    placeholderPath: 'public/memories/2023-2025.jpg',
    isPlaceholder: true,
    details: [eduPoly.description[0], eduPoly.description[1], eduPoly.description[2]],
  },
  {
    id: 'slide-2025-2028',
    yearLabel: '2025 – 2028',
    period: eduVcet.period,
    title: eduVcet.role,
    organization: eduVcet.company,
    location: eduVcet.location,
    imageUrl: '/profilecard.jpeg',
    placeholderPath: 'public/memories/2025-2028.jpg',
    isPlaceholder: false,
    details: eduVcet.description,
  },
  {
    id: 'slide-present',
    yearLabel: 'Present',
    period: 'Ongoing',
    title: `${portfolioData.personal.title} ${portfolioData.personal.highlightTitle}`,
    organization: portfolioData.personal.name,
    location: 'Mumbai, India',
    imageUrl: portfolioData.personal.avatarUrl,
    placeholderPath: 'public/memories/present.jpg',
    isPlaceholder: false,
    details: [portfolioData.personal.extraSubTitle, portfolioData.personal.subTitle],
  },
];

export interface MemoryChapter {
  index: number;
  code: string;
  title: string;
  kicker: string;
  /** Normalized progress along the Memory Universe camera spline */
  splineStop: number;
  kind: 'intro' | 'story' | 'timeline' | 'return';
  paragraph?: string;
  photoId?: string;
  experiences?: Experience[];
}

/**
 * Chronological + narrative chapters inside the Memory Universe.
 */
export const MEMORY_CHAPTERS: MemoryChapter[] = [
  {
    index: 0,
    code: 'I',
    title: portfolioData.personal.name,
    kicker: 'The Person Behind the Universe',
    splineStop: 0.0,
    kind: 'intro',
    photoId: 'portrait-night',
  },
  {
    index: 1,
    code: 'II',
    title: 'About Me',
    kicker: 'Introduction',
    splineStop: 0.23,
    kind: 'story',
    paragraph: portfolioData.personal.aboutParagraphs[0],
    photoId: 'portrait-night',
  },
  {
    index: 2,
    code: 'III',
    title: 'Beyond Academics',
    kicker: 'Curiosity & Hands-On Innovation',
    splineStop: 0.48,
    kind: 'story',
    paragraph: portfolioData.personal.aboutParagraphs[1],
    photoId: 'portrait-formal',
  },
  {
    index: 3,
    code: 'IV',
    title: 'Through the Years',
    kicker: 'Photo Slides · 2014 – Present',
    splineStop: 0.73,
    kind: 'timeline',
    experiences: [...portfolioData.experience].reverse(),
  },
  {
    index: 4,
    code: 'V',
    title: 'Return to Multiverse',
    kicker: 'Reverse Dimensional Gateway',
    splineStop: 0.96,
    kind: 'return',
  },
];
