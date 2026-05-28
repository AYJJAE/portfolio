import React from 'react';
import { motion } from 'framer-motion';
import { RotateCcw } from 'lucide-react';

interface InformalPageProps {
  onBack: () => void;
}

export const InformalPage: React.FC<InformalPageProps> = ({ onBack }) => {
  return (
    <div className="relative min-h-screen flex items-center justify-center px-6">
      <motion.div 
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.5 }}
        className="text-center"
      >
        <button
          onClick={onBack}
          className="btn btn-primary clickable px-8 py-4 flex items-center gap-2.5 rounded-full text-base font-bold font-heading shadow-lg"
          style={{
            background: 'linear-gradient(135deg, #8b5cf6, #ec4899)',
            boxShadow: '0 0 35px rgba(139, 92, 246, 0.4)',
            border: 'none',
          }}
        >
          <RotateCcw size={18} />
          Return to Professional Mode
        </button>
      </motion.div>
    </div>
  );
};
