import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ArrowUpRight, Zap, GraduationCap, Users, Globe } from 'lucide-react';
import { portfolioData } from '../config/portfolio';
import { LinkedinIcon } from './BrandIcons';

const CATEGORIES = [
  { id: 'all', label: 'All', icon: Users },
  { id: 'builders', label: 'Co-Builders', icon: Zap },
  { id: 'mentors', label: 'Mentors', icon: GraduationCap },
  { id: 'peers', label: 'Peers', icon: Users },
  { id: 'network', label: 'Network', icon: Globe },
] as const;

export const AffiliatesSection = () => {
  const [activeTab, setActiveTab] = useState<typeof CATEGORIES[number]['id']>('all');

  const filteredAffiliates = portfolioData.affiliates.filter(
    (item) => item.isOwner || activeTab === 'all' || item.category === activeTab
  );

  const getInitials = (name: string) => {
    return name
      .split(' ')
      .map((n) => n[0])
      .join('')
      .toUpperCase()
      .slice(0, 2);
  };

  return (
    <div className="w-full">
      {/* Category Tabs */}
      <div className="flex flex-wrap justify-center items-center gap-3 mb-12">
        {CATEGORIES.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className="relative flex items-center gap-2 px-5 py-2.5 rounded-full text-sm font-medium tracking-wide transition-all duration-300 cursor-pointer overflow-hidden border border-white-05 bg-white-02"
              style={{
                borderColor: isActive ? 'var(--color-primary)' : 'rgba(255, 255, 255, 0.05)',
                color: isActive ? '#fff' : 'var(--text-secondary)',
              }}
            >
              {isActive && (
                <motion.div
                  layoutId="activeAffiliateTab"
                  className="absolute inset-0 bg-gradient-to-r"
                  style={{
                    opacity: 0.15,
                    zIndex: 0,
                  }}
                  transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                />
              )}
              <Icon size={16} className={isActive ? 'text-cyan-400' : ''} style={{ zIndex: 1 }} />
              <span style={{ zIndex: 1 }}>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Grid of Affiliates */}
      <motion.div 
        layout 
        className="grid grid-cols-1 sm-grid-cols-2 md-grid-cols-3 gap-6"
      >
        <AnimatePresence mode="popLayout">
          {filteredAffiliates.map((person) => (
            <motion.div
              layout
              key={person.name}
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              transition={{ duration: 0.3 }}
              className={`${
                person.isGold
                  ? 'glass-gold'
                  : 'glass border border-white-05 hover-border-white-15'
              } p-6 rounded-2xl flex flex-col justify-between relative overflow-hidden group`}
              style={{ background: 'rgba(16, 22, 35, 0.4)' }}
            >
              <div>
                {/* Header with Avatar Monogram */}
                <div className="flex items-center gap-4 mb-5">
                  {person.avatarUrl ? (
                    <img 
                      src={person.avatarUrl} 
                      alt={person.name} 
                      className={`w-12 h-12 rounded-full object-cover border ${person.isGold ? 'border-gold-30' : 'border-white-10'}`}
                    />
                  ) : (
                    <div 
                      className="w-12 h-12 rounded-full flex items-center justify-center font-bold text-white border border-white-10 shadow-md bg-white-05"
                      style={{ background: 'rgba(255, 255, 255, 0.05)' }}
                    >
                      {getInitials(person.name)}
                    </div>
                  )}

                  <div>
                    <h3 className="text-lg font-bold text-white leading-tight font-heading transition-colors duration-300 group-hover:text-white">
                      {person.name}
                    </h3>
                    <p className="text-xs text-text-muted mt-0.5">
                      {person.role}
                    </p>
                  </div>
                </div>

                {/* Subtext Connection Badge */}
                {person.subText && (
                  <div className="inline-flex items-center px-3 py-1 rounded-md text-xs font-mono mb-4 bg-white-03 border border-white-06 text-text-secondary">
                    {person.subText}
                  </div>
                )}
              </div>

              {/* LinkedIn Link Footer */}
              <div className="mt-4 pt-4 border-t border-white-02 flex justify-between items-center">
                <span className="text-xs font-mono text-text-muted capitalize">
                  {person.category === 'builders' ? 'Co-builder' : person.category}
                </span>
                
                <a
                  href={person.linkedinUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1.5 text-xs font-medium transition-colors duration-300 text-text-secondary hover:text-white"
                >
                  <span>Connect</span>
                  <LinkedinIcon size={13} />
                  <ArrowUpRight size={12} className="opacity-60 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" style={{ display: 'inline-block' }} />
                </a>
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
      </motion.div>
    </div>
  );
};
