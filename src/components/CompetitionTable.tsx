import React from 'react';
import { motion } from 'framer-motion';
import { portfolioData } from '../config/portfolio';
import { Trophy, Award, Medal } from 'lucide-react';

const placementStyle = (placement: string) => {
  const p = placement.toLowerCase();
  if (p === 'winner' || p === 'best speaker')
    return { color: '#fbbf24', icon: <Trophy size={14} style={{ flexShrink: 0 }} /> };
  if (p.includes('1st runner') || p === 'runner up')
    return { color: '#c0c0c0', icon: <Award size={14} style={{ flexShrink: 0 }} /> };
  if (p.includes('2nd runner'))
    return { color: '#cd7f32', icon: <Medal size={14} style={{ flexShrink: 0 }} /> };
  return { color: '#9ca3af', icon: null };
};

const levelBadgeColor = (level: string) => {
  const l = level.toLowerCase();
  if (l === 'national') return { bg: 'rgba(239, 68, 68, 0.12)', border: 'rgba(239, 68, 68, 0.3)', text: '#f87171' };
  if (l === 'state') return { bg: 'rgba(251, 191, 36, 0.10)', border: 'rgba(251, 191, 36, 0.3)', text: '#fbbf24' };
  if (l === 'inter-college' || l === 'inter-school') return { bg: 'rgba(139, 92, 246, 0.10)', border: 'rgba(139, 92, 246, 0.3)', text: '#a78bfa' };
  return { bg: 'rgba(6, 182, 212, 0.10)', border: 'rgba(6, 182, 212, 0.3)', text: '#22d3ee' };
};

export const CompetitionTable: React.FC = () => {
  const competitions = portfolioData.competitions;

  return (
    <div className="max-w-4xl mx-auto">
      {/* Table wrapper for horizontal scroll on mobile */}
      <div style={{ overflowX: 'auto' }} className="rounded-2xl border border-white-04">
        <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: '640px' }}>
          <thead>
            <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
              {['Event', 'Placement', 'Level', 'Year', 'Prize'].map((h) => (
                <th
                  key={h}
                  style={{
                    padding: '0.875rem 1rem',
                    textAlign: 'left',
                    fontSize: '11px',
                    fontWeight: 700,
                    textTransform: 'uppercase',
                    letterSpacing: '0.08em',
                    color: '#6b7280',
                    background: 'rgba(255,255,255,0.02)',
                  }}
                  className="font-mono"
                >
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {competitions.map((comp, index) => {
              const ps = placementStyle(comp.placement);
              const lb = levelBadgeColor(comp.level);
              return (
                <motion.tr
                  key={`${comp.event}-${index}`}
                  initial={{ opacity: 0, y: 8 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.3, delay: index * 0.03 }}
                  style={{
                    borderBottom: '1px solid rgba(255,255,255,0.04)',
                    transition: 'background 0.2s ease',
                  }}
                  onMouseEnter={(e) => {
                    (e.currentTarget as HTMLElement).style.background = 'rgba(255,255,255,0.03)';
                  }}
                  onMouseLeave={(e) => {
                    (e.currentTarget as HTMLElement).style.background = 'transparent';
                  }}
                >
                  {/* Event */}
                  <td style={{ padding: '0.75rem 1rem', fontSize: '0.8125rem', fontWeight: 500, color: '#f3f4f6' }}>
                    {comp.event}
                  </td>

                  {/* Placement */}
                  <td style={{ padding: '0.75rem 1rem' }}>
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        fontSize: '0.8125rem',
                        fontWeight: 600,
                        color: ps.color,
                      }}
                    >
                      {ps.icon}
                      {comp.placement}
                    </span>
                  </td>

                  {/* Level */}
                  <td style={{ padding: '0.75rem 1rem' }}>
                    <span
                      style={{
                        display: 'inline-block',
                        fontSize: '10px',
                        fontWeight: 600,
                        textTransform: 'uppercase',
                        letterSpacing: '0.05em',
                        padding: '3px 10px',
                        borderRadius: '6px',
                        background: lb.bg,
                        border: `1px solid ${lb.border}`,
                        color: lb.text,
                      }}
                      className="font-mono"
                    >
                      {comp.level}
                    </span>
                  </td>

                  {/* Year */}
                  <td
                    style={{ padding: '0.75rem 1rem', fontSize: '0.8125rem', color: '#9ca3af' }}
                    className="font-mono"
                  >
                    {comp.year}
                  </td>

                  {/* Prize */}
                  <td
                    style={{
                      padding: '0.75rem 1rem',
                      fontSize: '0.8125rem',
                      fontWeight: comp.prize ? 600 : 400,
                      color: comp.prize ? '#34d399' : '#4b5563',
                    }}
                    className="font-mono"
                  >
                    {comp.prize || '—'}
                  </td>
                </motion.tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};
