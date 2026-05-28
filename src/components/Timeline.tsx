import React from 'react';
import { motion } from 'framer-motion';
import { portfolioData } from '../config/portfolio';

export const Timeline: React.FC = () => {
  return (
    <div className="max-w-3xl mx-auto flex flex-col">
      {portfolioData.experience.map((item, index) => (
        <motion.div
          key={item.id}
          initial={{ opacity: 0, x: -20 }}
          whileInView={{ opacity: 1, x: 0 }}
          viewport={{ once: true, margin: '-100px' }}
          transition={{ duration: 0.5, delay: index * 0.15 }}
          className="timeline-item"
        >
          {/* Node Dot */}
          <div
            className={`timeline-dot ${item.id === 'edu-1' ? 'gold-dot animate-pulse-gold-dot' : ''}`}
          />

          {/* Education Card */}
          <div className="glass rounded-2xl border border-white-04 transition-all duration-300 hover:border-white-10" style={{ padding: '1.25rem 1.5rem' }}>
            {/* Header: Role + Period */}
            <div className="flex flex-col gap-2 mb-3">
              <div className="flex flex-col sm-flex-row sm-items-center gap-2 justify-between">
                <h3 className={`text-base font-bold text-white font-heading leading-tight ${item.id === 'edu-1' ? 'flash-gold' : ''}`}>
                  {item.role}
                </h3>
                <span
                  className="text-xs font-medium px-3 py-1 rounded-lg bg-white-04 text-text-secondary border border-white-06 self-start sm-self-auto font-mono text-center"
                  style={{ flexShrink: 0, lineHeight: '1.5' }}
                >
                  {item.period.includes('(') ? (
                    <>
                      {item.period.split('(')[0].trim()}
                      <br />
                      <span className="text-text-muted" style={{ fontSize: '10px' }}>
                        ({item.period.split('(')[1]}
                      </span>
                    </>
                  ) : (
                    item.period
                  )}
                </span>
              </div>
              <p className="text-sm text-cyan-400 font-medium" style={{ marginTop: '-2px' }}>
                {item.company} &bull;{' '}
                <span className="text-text-muted font-normal">{item.location}</span>
              </p>
            </div>

            {/* Description Bullets */}
            <ul className="list-none flex flex-col gap-2" style={{ marginTop: '0.75rem' }}>
              {item.description.map((bullet, bIndex) => (
                <li key={bIndex} className="text-sm text-text-secondary flex items-start gap-2">
                  <span
                    className="flex-shrink-0 rounded-full bg-violet-400"
                    style={{ width: '5px', height: '5px', marginTop: '7px' }}
                  />
                  <span style={{ lineHeight: '1.6' }}>{bullet}</span>
                </li>
              ))}
            </ul>
          </div>
        </motion.div>
      ))}
    </div>
  );
};
