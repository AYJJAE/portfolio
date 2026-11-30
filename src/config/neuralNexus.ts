import { portfolioData, type Certification, type Project } from './portfolio';

export interface NeuralCluster {
  id: string;
  index: number;
  code: string;
  title: string;
  color: string;
  anchor: [number, number, number];
  skillIds: string[];
}

export interface NeuralSkillNode {
  id: string;
  name: string;
  symbol: string;
  categoryId: string;
  categoryTitle: string;
  inProgress: boolean;
  color: string;
  position: [number, number, number];
  connectedSkillIds: string[];
  relatedProjectIds: string[];
  relatedCertIds: string[];
}

export interface NeuralCertNode {
  id: string;
  cert: Certification;
  position: [number, number, number];
  relatedSkillIds: string[];
  relatedProjectIds: string[];
}

export interface NeuralSynapse {
  id: string;
  from: [number, number, number];
  to: [number, number, number];
  fromId: string;
  toId: string;
  kind: 'core-skill' | 'skill-skill' | 'core-cert' | 'cert-skill';
  color: string;
}

const CATEGORY_META: Record<
  string,
  { id: string; code: string; color: string; anchor: [number, number, number] }
> = {
  'Software & Web Development': {
    id: 'software-web',
    code: 'CL-01',
    color: '#00e5ff',
    anchor: [-4.6, 2.25, 1.4],
  },
  'Hardware & Embedded Systems': {
    id: 'hardware-embedded',
    code: 'CL-04',
    color: '#3b82f6',
    anchor: [4.6, 2.05, 1.3],
  },
  '3D Animation & Design': {
    id: '3d-design',
    code: 'CL-02',
    color: '#7dd3fc',
    anchor: [-4.4, -2.05, -1.6],
  },
  'Post-Production & Productivity': {
    id: 'post-productivity',
    code: 'CL-03',
    color: '#60a5fa',
    anchor: [4.3, -2.05, -1.4],
  },
};

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function deriveSymbol(skillName: string): string {
  const lower = skillName.toLowerCase();
  if (lower.includes('programming')) return 'C++';
  if (lower.includes('app development')) return 'APP';
  if (lower.includes('website')) return 'WEB';
  if (lower.includes('game development')) return 'UE5';
  if (lower.includes('network')) return 'NET';
  if (lower.includes('3d modeling')) return '3D';
  if (lower.includes('motion graphics')) return 'AFX';
  if (lower.includes('graphic design')) return 'GFX';
  if (lower.includes('script writing')) return 'SCR';
  if (lower.includes('video editing')) return 'VID';
  if (lower.includes('productivity')) return 'OPS';
  if (lower.includes('pcb')) return 'PCB';
  if (lower.includes('vlsi')) return 'HDL';
  if (lower.includes('microcontrollers')) return 'MCU';
  if (lower.includes('embedded')) return 'IOT';
  return skillName.slice(0, 3).toUpperCase();
}

/**
 * Strictly derives project links from actual `portfolioData.projects` tags & descriptions.
 * Never fabricates project capabilities.
 */
function findRelatedProjectIds(skillName: string): string[] {
  const lower = skillName.toLowerCase();
  const projects = portfolioData.projects;

  const matchBy = (pred: (p: Project) => boolean) =>
    projects.filter(pred).map((p) => p.id);

  if (lower.includes('app development')) {
    return matchBy((p) =>
      p.tags.some((t) => t.toLowerCase().includes('react')) ||
      p.description.toLowerCase().includes('mobile app')
    );
  }
  if (lower.includes('website creation')) {
    return matchBy((p) => p.category === 'web');
  }
  if (lower.includes('programming')) {
    return matchBy((p) =>
      p.tags.some((t) =>
        ['typescript', 'node.js', 'machine learning', 'ai detection', 'd3.js'].includes(
          t.toLowerCase()
        )
      )
    );
  }
  if (lower.includes('embedded systems') || lower.includes('microcontrollers')) {
    return matchBy(
      (p) =>
        p.tags.some((t) => t.toLowerCase() === 'iot') ||
        p.description.toLowerCase().includes('embedded') ||
        p.description.toLowerCase().includes('hardware')
    );
  }
  if (lower.includes('network designing')) {
    return matchBy(
      (p) =>
        p.tags.some((t) => ['websockets', 'iot'].includes(t.toLowerCase())) ||
        p.description.toLowerCase().includes('bluetooth')
    );
  }
  return [];
}

/**
 * Strictly derives certification links from actual `portfolioData.certifications` tags & titles.
 */
function findRelatedCertIdsForSkill(skillName: string): string[] {
  const lower = skillName.toLowerCase();
  const certs = portfolioData.certifications;
  const matched: string[] = [];

  for (const cert of certs) {
    const bag = `${cert.title} ${cert.issuer} ${cert.tags.join(' ')}`.toLowerCase();
    if (
      lower.includes('programming') &&
      (bag.includes('machine learning') || bag.includes('generative ai') || bag.includes('prompt'))
    ) {
      matched.push(cert.id);
    } else if (
      lower.includes('productivity') &&
      (bag.includes('google') || bag.includes('productivity'))
    ) {
      matched.push(cert.id);
    } else if (
      lower.includes('script writing') &&
      bag.includes('prompt engineering')
    ) {
      matched.push(cert.id);
    }
  }
  return matched;
}

/**
 * Deterministic 3D spatial coordinates arranged around the central Neural Core (0, 0, 0).
 * Every node has generous separation for crisp visual hierarchy and effortless touchscreen tapping.
 */
const SKILL_OFFSETS: Record<string, [number, number, number][]> = {
  'software-web': [
    [-3.9, 3.05, 1.55],
    [-6.1, 2.35, 0.55],
    [-4.85, 0.95, 2.55],
    [-6.65, 0.65, -0.55],
    [-2.9, 1.55, 3.35],
  ],
  'hardware-embedded': [
    [3.85, 2.95, 1.45],
    [6.1, 2.25, 0.35],
    [4.95, 0.85, 2.45],
    [6.45, 0.55, -0.85],
  ],
  '3d-design': [
    [-3.75, -1.65, -1.85],
    [-6.15, -1.45, -1.05],
    [-4.9, -2.95, -0.35],
    [-3.05, -2.75, 1.35],
  ],
  'post-productivity': [
    [3.85, -1.75, -1.45],
    [5.85, -2.55, 0.25],
  ],
};

function buildNexusGraph(): {
  clusters: NeuralCluster[];
  skills: NeuralSkillNode[];
  certs: NeuralCertNode[];
  synapses: NeuralSynapse[];
} {
  const clusters: NeuralCluster[] = [];
  const skills: NeuralSkillNode[] = [];

  portfolioData.skills.forEach((cat, idx) => {
    const meta = CATEGORY_META[cat.title] ?? {
      id: slugify(cat.title),
      code: `CL-0${idx + 1}`,
      color: '#00e5ff',
      anchor: [(idx % 2 === 0 ? -1 : 1) * 4.5, idx < 2 ? 2 : -2, 0] as [number, number, number],
    };

    const offsets = SKILL_OFFSETS[meta.id] ?? [];
    const skillIds: string[] = [];

    cat.skills.forEach((sk, sIdx) => {
      const id = slugify(sk.name);
      skillIds.push(id);
      const pos: [number, number, number] = offsets[sIdx] ?? [
        meta.anchor[0] + Math.cos(sIdx * 1.4) * 1.8,
        meta.anchor[1] + Math.sin(sIdx * 1.4) * 1.4,
        meta.anchor[2] + (sIdx % 2 === 0 ? 0.9 : -0.9),
      ];

      skills.push({
        id,
        name: sk.name,
        symbol: deriveSymbol(sk.name),
        categoryId: meta.id,
        categoryTitle: cat.title,
        inProgress: Boolean(sk.inProgress),
        color: sk.inProgress ? '#fbbf24' : meta.color,
        position: pos,
        connectedSkillIds: [],
        relatedProjectIds: findRelatedProjectIds(sk.name),
        relatedCertIds: findRelatedCertIdsForSkill(sk.name),
      });
    });

    clusters.push({
      id: meta.id,
      index: idx,
      code: meta.code,
      title: cat.title,
      color: meta.color,
      anchor: meta.anchor,
      skillIds,
    });
  });

  // Build authentic intra-cluster + cross-cluster skill connections
  const byId = new Map(skills.map((s) => [s.id, s]));
  const linkPair = (a: string, b: string) => {
    const sa = byId.get(a);
    const sb = byId.get(b);
    if (!sa || !sb || a === b) return;
    if (!sa.connectedSkillIds.includes(b)) sa.connectedSkillIds.push(b);
    if (!sb.connectedSkillIds.includes(a)) sb.connectedSkillIds.push(a);
  };

  // Connect adjacent nodes within each cluster into a coherent constellation
  clusters.forEach((c) => {
    for (let i = 0; i < c.skillIds.length; i++) {
      const curr = c.skillIds[i];
      const next = c.skillIds[(i + 1) % c.skillIds.length];
      if (c.skillIds.length > 1) linkPair(curr, next);
      if (i > 1) linkPair(c.skillIds[0], curr);
    }
  });

  // Authentic cross-discipline engineering pathways
  const findId = (needle: string) =>
    skills.find((s) => s.name.toLowerCase().includes(needle))?.id;

  const prog = findId('programming');
  const app = findId('app development');
  const web = findId('website');
  const game = findId('game development');
  const net = findId('network');
  const model3d = findId('3d modeling');
  const motion = findId('motion graphics');
  const gfx = findId('graphic design');
  const video = findId('video editing');
  const mcu = findId('microcontrollers');
  const iot = findId('embedded systems');
  const pcb = findId('pcb');
  const vlsi = findId('vlsi');

  if (prog && iot) linkPair(prog, iot);
  if (prog && mcu) linkPair(prog, mcu);
  if (net && iot) linkPair(net, iot);
  if (app && iot) linkPair(app, iot);
  if (game && model3d) linkPair(game, model3d);
  if (web && gfx) linkPair(web, gfx);
  if (motion && video) linkPair(motion, video);
  if (model3d && motion) linkPair(model3d, motion);
  if (pcb && mcu) linkPair(pcb, mcu);
  if (vlsi && pcb) linkPair(vlsi, pcb);

  // Build Verified Knowledge Certification Nodes from shared portfolioData.certifications
  const certs: NeuralCertNode[] = portfolioData.certifications.map((cert, idx) => {
    const spreadX = portfolioData.certifications.length === 1 ? 0 : idx === 0 ? -3.4 : 3.4;
    const relatedSkillIds = skills
      .filter((sk) => sk.relatedCertIds.includes(cert.id))
      .map((sk) => sk.id);
    const relatedProjectIds = portfolioData.projects
      .filter((p) =>
        p.tags.some((t) =>
          ['machine learning', 'ai detection'].includes(t.toLowerCase())
        )
      )
      .map((p) => p.id);

    return {
      id: cert.id,
      cert,
      position: [spreadX, 0.35, -13.2],
      relatedSkillIds,
      relatedProjectIds,
    };
  });

  // Build complete synapse edge list (deduplicated)
  const synapses: NeuralSynapse[] = [];
  const seenEdges = new Set<string>();
  const coreOrigin: [number, number, number] = [0, 0, 0];

  skills.forEach((sk) => {
    // Primary core-to-node neural trunk
    synapses.push({
      id: `core->${sk.id}`,
      from: coreOrigin,
      to: sk.position,
      fromId: 'core',
      toId: sk.id,
      kind: 'core-skill',
      color: sk.inProgress ? '#fbbf24' : '#00e5ff',
    });

    // Inter-skill synapses
    sk.connectedSkillIds.forEach((targetId) => {
      const key = [sk.id, targetId].sort().join('--');
      if (seenEdges.has(key)) return;
      seenEdges.add(key);
      const target = byId.get(targetId);
      if (!target) return;
      synapses.push({
        id: key,
        from: sk.position,
        to: target.position,
        fromId: sk.id,
        toId: target.id,
        kind: 'skill-skill',
        color: sk.categoryId === target.categoryId ? sk.color : '#38bdf8',
      });
    });
  });

  // Core -> Certification -> Associated Skill energy conduits
  certs.forEach((cNode) => {
    synapses.push({
      id: `core->${cNode.id}`,
      from: coreOrigin,
      to: cNode.position,
      fromId: 'core',
      toId: cNode.id,
      kind: 'core-cert',
      color: '#38bdf8',
    });

    cNode.relatedSkillIds.forEach((skId) => {
      const target = byId.get(skId);
      if (!target) return;
      synapses.push({
        id: `${cNode.id}->${skId}`,
        from: cNode.position,
        to: target.position,
        fromId: cNode.id,
        toId: skId,
        kind: 'cert-skill',
        color: '#22d3ee',
      });
    });
  });

  return { clusters, skills, certs, synapses };
}

const BUILT = buildNexusGraph();

export const NEXUS_CLUSTERS = BUILT.clusters;
export const NEXUS_SKILL_NODES = BUILT.skills;
export const NEXUS_CERT_NODES = BUILT.certs;
export const NEXUS_SYNAPSES = BUILT.synapses;

export const NEXUS_SKILL_MAP = new Map(NEXUS_SKILL_NODES.map((n) => [n.id, n]));
export const NEXUS_CERT_MAP = new Map(NEXUS_CERT_NODES.map((n) => [n.id, n]));
export const NEXUS_PROJECT_MAP = new Map(portfolioData.projects.map((p) => [p.id, p]));
