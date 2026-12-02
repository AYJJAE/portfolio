import { portfolioData } from './portfolio';

export type CommChannelKind = 'email' | 'github' | 'linkedin' | 'resume';

export interface CommChannel {
  id: CommChannelKind;
  code: string;
  label: string;
  handle: string;
  protocol: string;
  description: string;
  url: string;
  secondaryUrl?: string;
  secondaryLabel?: string;
  copyValue?: string;
  accentColor: string;
  frequencyMhz: string;
  /** 3D position on the Observatory holographic terminal arc [x, y, z] */
  terminalPos: [number, number, number];
}

/**
 * Strictly grounded communication channels sourced verbatim from `portfolioData`.
 * Never fabricates phone numbers, social accounts, handles, or links.
 */
function buildCommChannels(): CommChannel[] {
  const channels: CommChannel[] = [];
  const email = portfolioData.personal.email || portfolioData.socials.email;

  if (email) {
    channels.push({
      id: 'email',
      code: 'CH-01',
      label: 'Direct Email',
      handle: email,
      protocol: 'SMTP // DIRECT UPLINK',
      description: 'Direct inbox relay for collaborations, engineering inquiries, and commissions.',
      url: `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(email)}`,
      secondaryUrl: `mailto:${email}`,
      secondaryLabel: 'Default Mail App',
      copyValue: email,
      accentColor: '#34d399',
      frequencyMhz: '1420.4 MHz',
      terminalPos: [-6.6, 1.85, -3.2],
    });
  }

  if (portfolioData.socials.github) {
    const cleanHandle = portfolioData.socials.github.replace(/^https?:\/\/(www\.)?github\.com\//i, '').replace(/\/+$/, '');
    channels.push({
      id: 'github',
      code: 'CH-02',
      label: 'GitHub',
      handle: cleanHandle ? `@${cleanHandle}` : portfolioData.socials.github,
      protocol: 'GIT // SOURCE REPOSITORY',
      description: 'Public repositories, engineering builds, experiments, and code archives.',
      url: portfolioData.socials.github,
      accentColor: '#e2e8f0',
      frequencyMhz: '2408.0 MHz',
      terminalPos: [-2.35, 2.35, -5.8],
    });
  }

  if (portfolioData.socials.linkedin) {
    channels.push({
      id: 'linkedin',
      code: 'CH-03',
      label: 'LinkedIn',
      handle: portfolioData.personal.name,
      protocol: 'NET // PROFESSIONAL RELAY',
      description: 'Professional profile, academic milestones, leadership roles, and connections.',
      url: portfolioData.socials.linkedin,
      accentColor: '#6ee7b7',
      frequencyMhz: '3112.8 MHz',
      terminalPos: [2.35, 2.35, -5.8],
    });
  }

  if (portfolioData.personal.resumeUrl) {
    channels.push({
      id: 'resume',
      code: 'CH-04',
      label: 'Resume / CV',
      handle: 'Verified Dossier (PDF)',
      protocol: 'DOC // CREDENTIAL PACKET',
      description: 'Official curriculum vitae covering education, projects, skills, and achievements.',
      url: portfolioData.personal.resumeUrl,
      accentColor: '#fef3c7',
      frequencyMhz: '4820.2 MHz',
      terminalPos: [6.6, 1.85, -3.2],
    });
  }

  return channels;
}

export const COMM_CHANNELS: CommChannel[] = buildCommChannels();

export const COMM_TRANSMISSION_CONFIG = {
  endpoint: 'https://api.web3forms.com/submit',
  accessKey: portfolioData.socials.web3formsKey ?? '',
  recipientName: portfolioData.personal.name,
  recipientEmail: portfolioData.personal.email,
} as const;
