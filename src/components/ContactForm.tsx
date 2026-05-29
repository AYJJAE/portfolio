import React, { useState } from 'react';
import { Send, CheckCircle2, AlertCircle } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { portfolioData } from '../config/portfolio';

export const ContactForm: React.FC = () => {
  const [formData, setFormData] = useState({ name: '', email: '', message: '' });
  const [status, setStatus] = useState<'idle' | 'sending' | 'success' | 'error'>('idle');
  const [errorMessage, setErrorMessage] = useState('');

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const validateForm = () => {
    if (!formData.name.trim()) return 'Name is required';
    if (!formData.email.trim()) return 'Email is required';
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(formData.email)) return 'Please enter a valid email address';
    if (!formData.message.trim()) return 'Message is required';
    return null;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const validationError = validateForm();
    if (validationError) {
      setErrorMessage(validationError);
      setStatus('error');
      return;
    }

    setStatus('sending');
    setErrorMessage('');

    try {
      const response = await fetch('https://api.web3forms.com/submit', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          access_key: portfolioData.socials.web3formsKey || "YOUR_ACCESS_KEY_HERE",
          name: formData.name,
          email: formData.email,
          message: formData.message,
          subject: `New Portfolio Message from ${formData.name}`,
          from_name: "Aarya's Portfolio",
        }),
      });

      const data = await response.json();
      if (data.success) {
        setStatus('success');
        setFormData({ name: '', email: '', message: '' });
      } else {
        setErrorMessage(data.message || 'Failed to send message. Please try again.');
        setStatus('error');
      }
    } catch (err) {
      setErrorMessage('A network error occurred. Please check your connection.');
      setStatus('error');
    }
  };

  return (
    <div className="glass p-8 rounded-2xl border border-white-04 max-w-xl mx-auto overflow-hidden relative">
      <AnimatePresence mode="wait">
        {status === 'success' ? (
          <motion.div
            key="success"
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            className="flex flex-col items-center justify-center text-center py-10"
          >
            <motion.div
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              transition={{ type: 'spring', stiffness: 200, damping: 15, delay: 0.1 }}
              className="text-cyan-400 mb-4"
            >
              <CheckCircle2 size={64} strokeWidth={1.5} />
            </motion.div>
            <h3 className="text-xl font-bold text-white mb-2 font-heading">Message Sent Successfully!</h3>
            <p className="text-text-secondary text-sm max-w-xs mb-6">
              Thank you for reaching out. I'll get back to you as soon as possible.
            </p>
            <button
              onClick={() => setStatus('idle')}
              className="btn btn-secondary text-sm clickable"
            >
              Send Another Message
            </button>
          </motion.div>
        ) : (
          <motion.form
            key="form"
            onSubmit={handleSubmit}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="flex flex-col gap-5"
          >
            {/* Form Title & Subtitle */}
            <div className="mb-2">
              <h3 className="text-lg font-bold text-white font-heading mb-1">Send a Message</h3>
              <p className="text-sm text-text-secondary">Have a question or want to work together? Let's connect.</p>
            </div>

            {/* Error Message banner */}
            <AnimatePresence>
              {status === 'error' && (
                <motion.div
                  initial={{ opacity: 0, y: -10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  className="flex items-center gap-2 p-3 bg-red-10 border border-red-20 text-red-400 rounded-lg text-sm"
                >
                  <AlertCircle size={16} />
                  <span>{errorMessage}</span>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Form Fields */}
            <div className="flex flex-col gap-1-5">
              <label htmlFor="name" className="text-xs font-semibold text-text-secondary font-heading uppercase tracking-wider">
                Your Name
              </label>
              <input
                type="text"
                id="name"
                name="name"
                value={formData.name}
                onChange={handleChange}
                placeholder="John Doe"
                className="w-full"
                disabled={status === 'sending'}
              />
            </div>

            <div className="flex flex-col gap-1-5">
              <label htmlFor="email" className="text-xs font-semibold text-text-secondary font-heading uppercase tracking-wider">
                Email Address
              </label>
              <input
                type="email"
                id="email"
                name="email"
                value={formData.email}
                onChange={handleChange}
                placeholder="john@example.com"
                className="w-full"
                disabled={status === 'sending'}
              />
            </div>

            <div className="flex flex-col gap-1-5">
              <label htmlFor="message" className="text-xs font-semibold text-text-secondary font-heading uppercase tracking-wider">
                Message
              </label>
              <textarea
                id="message"
                name="message"
                value={formData.message}
                onChange={handleChange}
                placeholder="Your project details or inquiry..."
                rows={5}
                className="w-full resize-none"
                disabled={status === 'sending'}
              />
            </div>

            {/* Submit Button */}
            <button
              type="submit"
              className="btn btn-primary justify-center mt-3 relative clickable disabled:opacity-75"
              disabled={status === 'sending'}
            >
              {status === 'sending' ? (
                <div className="flex items-center gap-2">
                  <div className="w-4 h-4 border-2 border-white-30 border-t-white rounded-full animate-spin" />
                  <span>Sending Message...</span>
                </div>
              ) : (
                <>
                  <span>Send Message</span>
                  <Send size={16} />
                </>
              )}
            </button>
          </motion.form>
        )}
      </AnimatePresence>
    </div>
  );
};
