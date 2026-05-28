import React from 'react';
import { motion } from 'framer-motion';
import { portfolioData } from '../config/portfolio';

export const SkillsSection: React.FC = () => {
  return (
    <div className="flex flex-col gap-8">
      <div className="grid grid-cols-1 md-grid-cols-2 gap-8">
        {portfolioData.skills.map((category, catIndex) => (
          <motion.div
            key={category.title}
            initial={{ opacity: 0, y: 30 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: '-100px' }}
            transition={{ duration: 0.5, delay: catIndex * 0.1 }}
            className="glass p-6 rounded-2xl border border-white-04 flex flex-col gap-6"
          >
            {/* Category Header */}
            <h3 className="text-lg font-bold text-text-primary font-heading border-b border-white-06 pb-3">
              {category.title}
            </h3>

            {/* Category Skills Grid */}
            <div className="flex flex-col gap-3">
              {category.skills.map((skill, skillIndex) => (
                <motion.div
                  key={skill.name}
                  initial={{ opacity: 0, x: -8 }}
                  whileInView={{ opacity: 1, x: 0 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.4, delay: skillIndex * 0.05 }}
                  className="flex items-center text-sm py-1 border-b border-white-02 last:border-0 pb-2 last:pb-0"
                >
                  <span className={`font-semibold font-heading ${skill.inProgress ? 'flash-gold' : 'text-text-primary'}`}>
                    {skill.name}
                  </span>
                </motion.div>
              ))}
            </div>
          </motion.div>
        ))}
      </div>

      {/* In Progress Legend Box */}
      <div className="flex justify-center mt-4">
        <div className="glass px-5 py-3 rounded-2xl border border-white-04 flex items-center gap-3 text-xs text-text-secondary bg-cyber-30 max-w-md text-center md:text-left">
          <span 
            className="w-2.5 h-2.5 rounded-full flex-shrink-0 animate-pulse-gold-dot" 
            style={{ 
              backgroundColor: '#fbbf24', 
              boxShadow: '0 0 8px #fbbf24',
              display: 'inline-block'
            }} 
          />
          <span>
            Skills pulsing in <span className="text-gold font-bold" style={{ color: '#fbbf24' }}>gold</span> indicate skills currently I am actively learning.
          </span>
        </div>
      </div>
    </div>
  );
};
