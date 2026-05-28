import React, { useRef, useState } from 'react';
import { ExternalLink } from 'lucide-react';
import { motion } from 'framer-motion';
import type { Project } from '../config/portfolio';
import { GithubIcon } from './BrandIcons';

interface ProjectCardProps {
  project: Project;
  index: number;
}

export const ProjectCard: React.FC<ProjectCardProps> = ({ project, index }) => {
  const cardRef = useRef<HTMLDivElement>(null);
  const [coords, setCoords] = useState({ x: 0, y: 0 });

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!cardRef.current) return;
    const rect = cardRef.current.getBoundingClientRect();
    setCoords({
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    });
  };

  const handleCardClick = () => {
    if (project.demoUrl) {
      window.open(project.demoUrl, '_blank', 'noopener,noreferrer');
    }
  };

  return (
    <motion.div
      ref={cardRef}
      onMouseMove={handleMouseMove}
      onClick={handleCardClick}
      initial={{ opacity: 0, y: 30 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: '-100px' }}
      transition={{ duration: 0.5, delay: index * 0.1, ease: 'easeOut' }}
      className={`glass p-6 rounded-2xl flex flex-col justify-between h-project-card relative overflow-hidden group cursor-pointer ${
        project.isPeak ? 'border-yellow-500/30' : ''
      }`}
      style={{
        border: project.isPeak 
          ? '1px solid rgba(251, 191, 36, 0.25)' 
          : '1px solid rgba(255, 255, 255, 0.05)',
        boxShadow: project.isPeak 
          ? '0 0 20px rgba(251, 191, 36, 0.08)' 
          : 'var(--shadow-md)',
      }}
    >
      {/* Interactive mouse spotlight glow background */}
      <div
        className="absolute inset-0 pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity duration-500"
        style={{
          background: `radial-gradient(400px circle at ${coords.x}px ${coords.y}px, ${
            project.isPeak ? 'rgba(251, 191, 36, 0.15)' : 'rgba(6, 182, 212, 0.12)'
          }, transparent 70%)`,
        }}
      />
      
      {/* Background card gradient border highlights */}
      <div
        className="absolute inset-0 pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity duration-500 border rounded-2xl"
        style={{
          borderColor: 'transparent',
          background: `radial-gradient(150px circle at ${coords.x}px ${coords.y}px, ${
            project.isPeak ? 'rgba(251, 191, 36, 0.5)' : 'rgba(139, 92, 246, 0.4)'
          }, transparent 80%)`,
          mask: 'linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)',
          WebkitMask: 'linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)',
          maskComposite: 'exclude',
          WebkitMaskComposite: 'xor',
          padding: '1px',
        }}
      />

      {/* Card Content Header */}
      <div>
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-cyan-400 font-heading">
              {project.category}
            </span>
            {project.isPeak && (
              <span className="text-[10px] font-bold uppercase tracking-widest px-2 py-0.5 rounded-full bg-yellow-500/10 border border-yellow-500/30 text-yellow-500 flash-gold font-heading">
                ★
              </span>
            )}
          </div>
          <div className="flex items-center gap-3">
            {project.githubUrl && (
              <a
                href={project.githubUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-text-secondary hover-text-white transition-colors clickable p-1 rounded-full hover-bg-white-05"
                aria-label="View Source on GitHub"
                onClick={(e) => e.stopPropagation()}
              >
                <GithubIcon size={18} />
              </a>
            )}
            {project.demoUrl && (
              <a
                href={project.demoUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-text-secondary hover-text-white transition-colors clickable p-1 rounded-full hover-bg-white-05"
                aria-label="View Demo Site"
                onClick={(e) => e.stopPropagation()}
              >
                <ExternalLink size={18} />
              </a>
            )}
          </div>
        </div>

        <h3 className={`text-xl font-bold mb-2 transition-colors duration-300 font-heading ${
          project.isPeak ? 'group-hover:text-yellow-400' : 'group-hover:text-cyan-400'
        }`}>
          {project.title}
        </h3>
        
        <p className={`text-text-secondary text-sm mt-2 ${
          project.isPeak ? 'line-clamp-6 md-line-clamp-none' : 'line-clamp-4'
        }`}>
          {project.description}
        </p>
      </div>

      {/* Card Footer tags */}
      <div className="mt-6">
        <div className="flex flex-wrap gap-2">
          {project.tags.map((tag) => (
            <span
              key={tag}
              className="text-11px font-mono font-medium px-2-5 py-1 rounded-md bg-white-03 text-text-secondary border border-white-04"
            >
              {tag}
            </span>
          ))}
        </div>
      </div>
    </motion.div>
  );
};
