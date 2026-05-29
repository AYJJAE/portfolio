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

const levelLetter = (level: string) => {
  const l = level.toLowerCase();
  if (l === 'national') return 'N';
  if (l === 'state') return 'S';
  if (l === 'inter-college') return 'IC';
  if (l === 'college') return 'C';
  if (l === 'inter-school') return 'IS';
  return l.substring(0, 2).toUpperCase();
};

export const CompetitionTable: React.FC = () => {
  const competitions = portfolioData.competitions;

  return (
    <div className="max-w-4xl mx-auto">
      {/* Legend */}
      <div 
        style={{ 
          display: 'flex', 
          flexWrap: 'wrap', 
          gap: '12px', 
          alignItems: 'center',
          justifyContent: 'flex-start', 
          marginBottom: '1rem', 
          padding: '0.625rem 1rem',
          background: 'rgba(255, 255, 255, 0.02)',
          border: '1px solid rgba(255, 255, 255, 0.05)',
          borderRadius: '12px',
          fontSize: '10px'
        }}
        className="font-mono text-text-secondary"
      >
        <span style={{ fontWeight: 600, color: '#f3f4f6', marginRight: '4px' }}>LEVEL LEGEND:</span>
        {[
          { text: 'National', key: 'N', color: levelBadgeColor('National') },
          { text: 'State', key: 'S', color: levelBadgeColor('State') },
          { text: 'Inter-College', key: 'IC', color: levelBadgeColor('Inter-College') },
          { text: 'College', key: 'C', color: levelBadgeColor('College') },
          { text: 'Inter-School', key: 'IS', color: levelBadgeColor('Inter-School') }
        ].map(item => (
          <div key={item.key} style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
            <span style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '8.5px',
              fontWeight: 800,
              padding: '1px 4.5px',
              borderRadius: '3px',
              background: item.color.bg,
              border: `1px solid ${item.color.border}`,
              color: item.color.text,
              minWidth: '15px',
              height: '14px'
            }}>{item.key}</span>
            <span>{item.text}</span>
          </div>
        ))}
      </div>

      {/* Table wrapper */}
      <div style={{ overflowX: 'auto' }} className="rounded-2xl border border-white-04">
        <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: '550px' }}>
          <thead>
            <tr style={{ borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
              {['Event', 'Placement', 'Prize'].map((h) => (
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
                  {/* Event & Level Consolidated */}
                  <td style={{ padding: '0.75rem 1rem', fontSize: '0.8125rem', fontWeight: 500, color: '#f3f4f6' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <span>{comp.event}</span>
                      <span
                        title={comp.level}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontSize: '8.5px',
                          fontWeight: 800,
                          padding: '1px 5px',
                          borderRadius: '4px',
                          background: lb.bg,
                          border: `1px solid ${lb.border}`,
                          color: lb.text,
                          minWidth: '16px',
                          height: '14px',
                          flexShrink: 0
                        }}
                        className="font-mono"
                      >
                        {levelLetter(comp.level)}
                      </span>
                    </div>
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
