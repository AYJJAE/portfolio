import React from 'react';
import { motion } from 'framer-motion';
import { ShieldCheck, ExternalLink, Calendar, ArrowRight } from 'lucide-react';
import { portfolioData } from '../config/portfolio';

export const CertificationsSection: React.FC = () => {
  return (
    <div className="grid grid-cols-1 md-grid-cols-2 gap-6">
      {portfolioData.certifications.map((cert, index) => (
        <motion.div
          key={cert.id}
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: '-100px' }}
          transition={{ duration: 0.5, delay: index * 0.1 }}
          className="glass p-6 rounded-2xl border border-white-04 flex flex-col justify-between gap-5 relative overflow-hidden group hover:border-cyan-50 transition-all duration-300"
        >
          {/* Background accent glow */}
          <div className="absolute top-0 right-0 w-32 h-32 bg-cyan-glow rounded-full blur-80 pointer-events-none opacity-50 group-hover:opacity-100 transition-opacity duration-300" />
          
          <div className="flex flex-col gap-4">
            <div className="flex justify-between items-start">
              <div className="w-10 h-10 rounded-xl bg-cyan-10 border border-cyan-50 flex items-center justify-center text-cyan-400 group-hover:scale-110 transition-transform duration-300">
                <ShieldCheck size={20} />
              </div>
              <a
                href={cert.url}
                target="_blank"
                rel="noopener noreferrer"
                className="text-text-muted hover:text-cyan-400 transition-colors duration-300 p-1"
                aria-label={`Verify ${cert.title}`}
              >
                <ExternalLink size={16} />
              </a>
            </div>

            <div>
              <span className="text-2xs font-mono font-bold uppercase tracking-widest text-cyan-400">
                {cert.issuer}
              </span>
              <h3 className="text-base font-bold text-white tracking-tight mt-1 mb-2 font-heading group-hover:text-cyan-400 transition-colors duration-300">
                {cert.title}
              </h3>
              <div className="flex items-center gap-1.5 text-xs text-text-muted font-mono">
                <Calendar size={12} />
                <span>Issued {cert.date}</span>
              </div>
            </div>
          </div>

          <div className="border-t border-white-05 pt-4 flex flex-col gap-3">
            <div className="flex flex-wrap gap-1-5">
              {cert.tags.map((tag) => (
                <span
                  key={tag}
                  className="text-2xs font-mono px-2-5 py-1 rounded-md bg-white-03 text-text-secondary border border-white-04"
                >
                  {tag}
                </span>
              ))}
            </div>
            
            <a
              href={cert.url}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-1 text-xs font-semibold text-cyan-400 hover:text-white transition-colors duration-300 font-heading mt-1"
            >
              <span>Verify Credential</span>
              <ArrowRight size={12} className="group-hover:translate-x-0.5 transition-transform" />
            </a>
          </div>
        </motion.div>
      ))}
    </div>
  );
};
