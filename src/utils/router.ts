import { findPortalByPath, type AppRouteView } from '../config/portals';

export interface ResolvedAppRoute {
  view: AppRouteView;
  sectionId?: string;
  /** Clean canonical path (always starts with '/', never contains '#') */
  canonicalPath: string;
}

const PROFESSIONAL_SECTIONS = new Set([
  'home',
  'about',
  'skills',
  'certifications',
  'projects',
  'experience',
  'competitions',
  'contact',
]);

function normalizeProfessionalSection(raw: string): string | undefined {
  const clean = raw.toLowerCase().trim();
  if (!clean || clean === 'home') return undefined;
  if (clean === 'journey') return 'experience';
  if (clean === 'achievements') return 'projects';
  if (clean === 'connect') return 'contact';
  return PROFESSIONAL_SECTIONS.has(clean) ? clean : undefined;
}

/**
 * Resolves a clean pathname (and optional legacy hash for automatic backwards-compatible
 * migration) into a concrete application view, optional section ID, and clean canonical path.
 */
export function resolveRouteFromLocation(
  rawPathname: string,
  rawHash = ''
): ResolvedAppRoute {
  const path = rawPathname.replace(/\/+$/, '').toLowerCase() || '/';
  const hashClean = rawHash.replace(/^#\/?/, '').replace(/\/+$/, '').toLowerCase().trim();

  // 1. Professional Site clean routes (/professional or /professional/<section>)
  if (path === '/professional' || path.startsWith('/professional/')) {
    const subSegment = path.startsWith('/professional/')
      ? path.slice('/professional/'.length).split('/')[0]
      : '';
    const sectionFromPath = normalizeProfessionalSection(subSegment);
    const sectionFromHash = !sectionFromPath && hashClean
      ? normalizeProfessionalSection(hashClean)
      : undefined;
    const sectionId = sectionFromPath ?? sectionFromHash;

    return {
      view: 'portfolio',
      sectionId,
      canonicalPath: sectionId ? `/professional/${sectionId}` : '/professional',
    };
  }

  // 2. Legacy root hash URLs (e.g. /#about, /#projects, /#professional, /#journey, /#contact)
  //    Automatically resolved and migrated to their clean canonical path!
  if (path === '/' && hashClean) {
    if (hashClean === 'professional' || hashClean.startsWith('professional/')) {
      const sub = hashClean.includes('/') ? hashClean.split('/')[1] : '';
      const sectionId = normalizeProfessionalSection(sub);
      return {
        view: 'portfolio',
        sectionId,
        canonicalPath: sectionId ? `/professional/${sectionId}` : '/professional',
      };
    }

    if (hashClean === 'certifications') {
      return {
        view: 'portfolio',
        sectionId: 'certifications',
        canonicalPath: '/professional/certifications',
      };
    }

    if (hashClean === 'home' || hashClean === 'universe') {
      return { view: 'landing', canonicalPath: '/' };
    }

    const portalFromHash = findPortalByPath(`/${hashClean}`);
    if (portalFromHash && portalFromHash.status === 'active') {
      return {
        view: portalFromHash.targetView,
        sectionId: portalFromHash.sectionId,
        canonicalPath: portalFromHash.path,
      };
    }

    return { view: 'landing', canonicalPath: '/' };
  }

  // 3. Direct clean Multiverse routes (/about, /projects, /skills, /journey, /competitions, /contact)
  if (path === '/' || path === '/home' || path === '/universe') {
    return { view: 'landing', canonicalPath: '/' };
  }

  if (path === '/certifications') {
    return {
      view: 'portfolio',
      sectionId: 'certifications',
      canonicalPath: '/professional/certifications',
    };
  }

  const matchedPortal = findPortalByPath(path);
  if (matchedPortal && matchedPortal.status === 'active') {
    return {
      view: matchedPortal.targetView,
      sectionId: matchedPortal.sectionId,
      canonicalPath: matchedPortal.path,
    };
  }

  // Graceful fallback for unknown paths or future reserved portals (e.g. /playground)
  return { view: 'landing', canonicalPath: '/' };
}

/**
 * Resolves the current browser location and automatically migrates any legacy hash URL
 * or alias path to its clean canonical path via `history.replaceState` (zero reload!).
 */
export function resolveAndMigrateCurrentLocation(): ResolvedAppRoute {
  if (typeof window === 'undefined') {
    return { view: 'landing', canonicalPath: '/' };
  }

  const resolved = resolveRouteFromLocation(window.location.pathname, window.location.hash);
  const currentNormalized = window.location.pathname.replace(/\/+$/, '') || '/';
  const hasLegacyHash = Boolean(window.location.hash);

  if (hasLegacyHash || currentNormalized !== resolved.canonicalPath) {
    const nextUrl = `${resolved.canonicalPath}${window.location.search}`;
    window.history.replaceState(null, '', nextUrl);
  }

  return resolved;
}

/**
 * Client-side History API navigation helper (zero `#`, zero full-page reload).
 */
export function pushCleanPath(path: string, replace = false): void {
  if (typeof window === 'undefined') return;
  const clean = path.startsWith('/') ? path : `/${path}`;
  const normalized = clean === '/' ? '/' : clean.replace(/\/+$/, '');
  const current = window.location.pathname.replace(/\/+$/, '') || '/';
  const hasHash = Boolean(window.location.hash);

  if (current === normalized && !hasHash) return;

  const targetUrl = `${normalized}${window.location.search}`;
  if (replace) {
    window.history.replaceState(null, '', targetUrl);
  } else {
    window.history.pushState(null, '', targetUrl);
  }
}
