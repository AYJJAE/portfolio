import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Mail, 
  ArrowUp, 
  ArrowRight
} from 'lucide-react';
import { portfolioData } from './config/portfolio';

// Components
import { ClickSpark } from './components/ClickSpark';
import { ParticleBg } from './components/ParticleBg';
import { PillNav } from './components/PillNav';
import { ProjectCard } from './components/ProjectCard';
import { SkillsSection } from './components/SkillsSection';
import { Timeline } from './components/Timeline';
import { ContactForm } from './components/ContactForm';
import { TextType } from './components/TextType';
import { GithubIcon, LinkedinIcon, TwitterIcon } from './components/BrandIcons';
import { ProfileCard } from './components/ProfileCard';
import { InformalPage } from './components/InformalPage';
import { CompetitionTable } from './components/CompetitionTable';

import './App.css';

const NAV_ITEMS = [
  { label: 'About', href: '#about' },
  { label: 'Skills', href: '#skills' },
  { label: 'Projects', href: '#projects' },
  { label: 'Journey', href: '#experience' },
  { label: 'Competitions', href: '#competitions' },
  { label: 'Upcoming', href: '#upcoming' },
  { label: 'Connect', href: '#contact' },
  { label: 'INFORMAL', href: '#informal' },
];

function App() {
  const [currentPage, setCurrentPage] = useState<'portfolio' | 'informal'>('portfolio');
  const [activeHref, setActiveHref] = useState('#about');

  // IntersectionObserver for tracking active section
  useEffect(() => {
    const observerOptions = {
      root: null,
      rootMargin: '-40% 0px -50% 0px',
      threshold: 0,
    };

    const observerCallback = (entries: IntersectionObserverEntry[]) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          setActiveHref('#' + entry.target.id);
        }
      });
    };

    const observer = new IntersectionObserver(observerCallback, observerOptions);

    const sections = ['home', 'about', 'skills', 'projects', 'experience', 'competitions', 'upcoming', 'contact'];
    sections.forEach((id) => {
      const el = document.getElementById(id);
      if (el) observer.observe(el);
    });

    return () => observer.disconnect();
  }, []);

  const filteredProjects = portfolioData.projects;

  const scrollToSection = (id: string) => {
    const element = document.getElementById(id);
    if (element) {
      const offset = 90;
      const bodyRect = document.body.getBoundingClientRect().top;
      const elementRect = element.getBoundingClientRect().top;
      const elementPosition = elementRect - bodyRect;
      const offsetPosition = elementPosition - offset;

      window.scrollTo({
        top: offsetPosition,
        behavior: 'smooth',
      });
    }
  };

  return (
    <ClickSpark
      sparkColor="#06b6d4"
      sparkSize={20}
      sparkRadius={25}
      sparkCount={10}
      duration={400}
    >
      <div className="relative min-h-screen bg-main text-text-primary selection-bg-cyan selection-text-cyan overflow-hidden">

      {/* Radial glow background overlays */}
      <div className="circle-glow glow-top-left" />
      <div className="circle-glow glow-bottom-right" />

      {/* Centered Premium Pill Navigation */}
      <AnimatePresence mode="wait">
        {currentPage === 'portfolio' ? (
          <motion.div
            key="portfolio"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.4 }}
          >
            <PillNav
              logo={portfolioData.personal.avatarUrl}
              logoAlt={portfolioData.personal.name}
              items={NAV_ITEMS}
              activeHref={activeHref}
              baseColor="rgba(16, 22, 35, 0.8)"
              pillColor="rgba(255, 255, 255, 0.05)"
              hoveredPillTextColor="#06b6d4"
              pillTextColor="#9ca3af"
              onItemClick={(item, e) => {
                if (item.href === '#informal') {
                  e.preventDefault();
                  window.scrollTo({ top: 0, behavior: 'instant' });
                  setCurrentPage('informal');
                }
              }}
            />

            {/* 1. HERO SECTION */}
            <section
              id="home"
              className="hero-section"
            >
              {/* Canvas animated particles */}
              <ParticleBg />

              <div className="container text-left z-10 flex flex-col items-start max-w-4xl px-6">
                {/* Main Title matching Tyler Durden layout */}
                <motion.h1
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.6, delay: 0.1 }}
                  className="text-4xl sm-text-6xl md-text-7xl font-extrabold tracking-tight font-heading mb-10 leading-tight text-white"
                >
                  <TextType
                    text={`${portfolioData.personal.title} ${portfolioData.personal.highlightTitle}`}
                    as="span"
                    typingSpeed={75}
                    pauseDuration={1500}
                    showCursor={true}
                    cursorCharacter="|"
                    cursorClassName="text-cyan-400"
                    loop={false}
                  />
                </motion.h1>

                {/* Subtitle / Bio matching screenshot */}
                <motion.p
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.6, delay: 0.25 }}
                  className="text-base sm-text-lg text-text-secondary max-w-3xl mb-6 leading-relaxed"
                >
                  {portfolioData.personal.subTitle}
                </motion.p>

                {/* Extra Subtitle matching screenshot */}
                <motion.p
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.6, delay: 0.35 }}
                  className="text-base sm-text-lg text-text-secondary max-w-3xl mb-10 leading-relaxed"
                >
                  {portfolioData.personal.extraSubTitle}
                </motion.p>

                {/* Call to Actions (left-aligned) */}
                <motion.div
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.6, delay: 0.45 }}
                  className="flex flex-col sm-flex-row items-center gap-4 w-full sm-w-auto"
                >
                  <button
                    onClick={() => scrollToSection('projects')}
                    className="btn btn-primary clickable w-full sm-w-auto px-6"
                  >
                    <span>View Projects</span>
                    <ArrowRight size={16} />
                  </button>
                  <button
                    onClick={() => scrollToSection('contact')}
                    className="btn btn-secondary clickable w-full sm-w-auto px-6"
                  >
                    <span>Get in Touch</span>
                  </button>
                </motion.div>
              </div>
            </section>

            {/* 2. ABOUT SECTION */}
            <section id="about" className="section border border-white-02 bg-cyber-30">
              <div className="container">
                <div className="grid grid-cols-1 md-grid-cols-2 gap-12 items-center">
                  
                  {/* Biography */}
                  <motion.div
                    initial={{ opacity: 0, y: 30 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, margin: '-100px' }}
                    transition={{ duration: 0.6 }}
                  >
                    <span className="text-xs font-mono font-bold uppercase tracking-wider text-cyan-400">
                      Introduction
                    </span>
                    <h2 className="text-3xl sm-text-4xl font-bold mt-2 mb-6 font-heading">
                      About Me
                    </h2>
                    <div className="flex flex-col gap-5">
                      {portfolioData.personal.aboutParagraphs.map((para, index) => (
                        <p key={index} className="text-base text-text-secondary">
                          {para}
                        </p>
                      ))}
                    </div>
                  </motion.div>

                  {/* Profile Card */}
                  <motion.div
                    initial={{ opacity: 0, scale: 0.95 }}
                    whileInView={{ opacity: 1, scale: 1 }}
                    viewport={{ once: true, margin: '-100px' }}
                    transition={{ duration: 0.6, delay: 0.15 }}
                    className="flex justify-center w-full"
                  >
                    <ProfileCard
                      name={portfolioData.personal.name}
                      title="Socially Awkward or Awkwardly Social ?"
                      handle="aaryajoshi"
                      status="Online"
                      contactText="Contact Me"
                      avatarUrl="/profilecard.jpeg"
                      miniAvatarUrl={portfolioData.personal.avatarUrl}
                      showUserInfo={false}
                      enableTilt={true}
                      enableMobileTilt={false}
                      behindGlowEnabled={false}
                      behindGlowColor="rgba(6, 182, 212, 0.4)"
                      innerGradient="linear-gradient(145deg, rgba(16, 22, 35, 0.9) 0%, rgba(6, 182, 212, 0.15) 100%)"
                      iconUrl="data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIyMCIgaGVpZ2h0PSIyMCI+PGNpcmNsZSBjeD0iMTAiIGN5PSIxMCIgcj0iMS41IiBmaWxsPSIjZmZmIiBvcGFjaXR5PSIuMiIvPjwvc3ZnPg=="
                      onContactClick={() => scrollToSection('contact')}
                    />
                  </motion.div>

                </div>
              </div>
            </section>

            {/* 3. SKILLS SECTION */}
            <section id="skills" className="section border border-white-02">
              <div className="container">
                <div className="text-center max-w-xl mx-auto mb-16">
                  <span className="text-xs font-mono font-bold uppercase tracking-wider text-cyan-400">
                    Skillset
                  </span>
                  <h2 className="text-3xl sm-text-4xl font-bold mt-2 mb-4 font-heading">
                    Evolving Arsenal
                  </h2>
                  <p className="text-sm text-text-secondary">
                    A curated snapshot of my skills, programming languages, backend frameworks, and design capabilities.
                  </p>
                </div>

                <SkillsSection />
              </div>
            </section>

            {/* 4. PROJECTS SECTION */}
            <section id="projects" className="section border border-white-02 bg-cyber-30">
              <div className="container">
                <div className="text-center max-w-xl mx-auto mb-16">
                  <span className="text-xs font-mono font-bold uppercase tracking-wider text-cyan-400">
                    My Work
                  </span>
                  <h2 className="text-3xl sm-text-4xl font-bold mt-2 mb-4 font-heading">
                    Featured Projects
                  </h2>
                  <p className="text-sm text-text-secondary">
                    A curated collection of live production applications and platforms I have built.
                  </p>
                </div>

                {/* Interactive animated project grid */}
                <motion.div
                  layout
                  className="grid grid-cols-1 md-grid-cols-2 gap-6"
                >
                  <AnimatePresence mode="popLayout">
                    {filteredProjects.map((project, index) => (
                      <motion.div
                        key={project.id}
                        layout
                        initial={{ opacity: 0, scale: 0.95 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.95 }}
                        transition={{ duration: 0.4 }}
                        className={project.isPeak ? 'md-col-span-2' : ''}
                      >
                        <ProjectCard project={project} index={index} />
                      </motion.div>
                    ))}
                  </AnimatePresence>
                </motion.div>
              </div>
            </section>

            {/* 5. EXPERIENCE SECTION */}
            <section id="experience" className="section border border-white-02">
              <div className="container">
                <div className="text-center max-w-xl mx-auto mb-16">
                  <span className="text-xs font-mono font-bold uppercase tracking-wider text-cyan-400">
                    Journey
                  </span>
                  <h2 className="text-3xl sm-text-4xl font-bold mt-2 mb-4 font-heading">
                    Education
                  </h2>
                  <p className="text-sm text-text-secondary">
                    A timeline of my academic background, studies, and learning journey.
                  </p>
                </div>

                <Timeline />
              </div>
            </section>

            {/* 5.25 COMPETITIONS SECTION */}
            <section id="competitions" className="section border border-white-02 bg-cyber-30">
              <div className="container">
                <div className="text-center max-w-xl mx-auto mb-16">
                  <span className="text-xs font-mono font-bold uppercase tracking-wider text-cyan-400">
                    Achievements
                  </span>
                  <h2 className="text-3xl sm-text-4xl font-bold mt-2 mb-4 font-heading">
                    Competing Journey
                  </h2>
                  <p className="text-sm text-text-secondary">
                    A record of competitions, hackathons, and technical events where I represented, competed, and placed.
                  </p>
                </div>

                <CompetitionTable />
              </div>
            </section>

            {/* 5.5 UPCOMING SECTION */}
            <section id="upcoming" className="section border border-white-02 bg-cyber-30">
              <div className="container">
                <div className="text-center max-w-xl mx-auto mb-16">
                  <span className="text-xs font-mono font-bold uppercase tracking-wider text-cyan-400">
                    Future Plans
                  </span>
                  <h2 className="text-3xl sm-text-4xl font-bold mt-2 mb-4 font-heading">
                    Upcoming Ventures
                  </h2>
                  <p className="text-sm text-text-secondary">
                    A glimpse into the upcoming projects, academic research, and deep-tech initiatives I am launching next.
                  </p>
                </div>

                <div className="grid grid-cols-1 md-grid-cols-2 gap-8">
                  <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, margin: '-100px' }}
                    transition={{ duration: 0.6 }}
                    className="glass p-8 rounded-2xl border border-white-05 bg-cyber-30 flex flex-col gap-4"
                  >
                    <div className="flex items-center gap-3">
                      <span className="px-3 py-1 rounded-full text-11px font-mono uppercase bg-cyan-10 border border-cyan-50 text-cyan-400 font-bold">
                        AI & VLSI
                      </span>
                      <span className="text-xs text-text-muted">Targeting Q4 2026</span>
                    </div>
                    <h3 className="text-xl font-bold font-heading text-white">
                      Neuromorphic AI Coprocessor
                    </h3>
                    <p className="text-sm text-text-secondary">
                      Designing custom hardware logic elements to accelerate neural network inference at the edge, leveraging VLSI pipelines and neuromorphic architecture designs.
                    </p>
                  </motion.div>

                  <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, margin: '-100px' }}
                    transition={{ duration: 0.6, delay: 0.15 }}
                    className="glass p-8 rounded-2xl border border-white-05 bg-cyber-30 flex flex-col gap-4"
                  >
                    <div className="flex items-center gap-3">
                      <span className="px-3 py-1 rounded-full text-11px font-mono uppercase bg-violet-400 bg-opacity-10 border border-violet-400 border-opacity-30 text-violet-400 font-bold">
                        Sustainability
                      </span>
                      <span className="text-xs text-text-muted">Targeting Q1 2027</span>
                    </div>
                    <h3 className="text-xl font-bold font-heading text-white">
                      EcoTrac: Carbon Accounting Ledger
                    </h3>
                    <p className="text-sm text-text-secondary">
                      Building a decentralized carbon tracing ledger for industrial supply chains, providing tamper-proof audits on ecological footprints using public verification pipelines.
                    </p>
                  </motion.div>
                </div>
              </div>
            </section>

            {/* 6. CONTACT SECTION */}
            <section id="contact" className="section border border-white-02 bg-cyber-30">
              <div className="container">
                <div className="grid grid-cols-1 lg-grid-cols-2 gap-12 lg-gap-20 items-start">
                  
                  {/* Contact Information */}
                  <motion.div
                    initial={{ opacity: 0, y: 30 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, margin: '-100px' }}
                    transition={{ duration: 0.6 }}
                  >
                    <span className="text-xs font-mono font-bold uppercase tracking-wider text-cyan-400">
                      Connect
                    </span>
                    <h2 className="text-3xl sm-text-4xl font-bold mt-2 mb-6 font-heading">
                      Let's Build Something Awesome
                    </h2>
                    <p className="text-base text-text-secondary mb-10 leading-relaxed">
                      Whether you have an upcoming project, are looking to hire a senior engineer, or simply want to chat about creative technologies, feel free to drop a message. I'm always open to new connections.
                    </p>

                    {/* Direct Mail info */}
                    <div className="flex flex-col gap-6">
                      <a
                        href={`mailto:${portfolioData.personal.email}`}
                        className="flex items-center gap-4 group clickable self-start"
                      >
                        <div className="w-12 h-12 rounded-xl bg-white-03 border border-white-06 flex items-center justify-center text-cyan-400 group-hover:bg-cyan-10 group-hover:border-cyan-50 transition-all duration-300">
                          <Mail size={20} />
                        </div>
                        <div>
                          <p className="text-xs text-text-muted font-heading uppercase font-semibold tracking-wider">
                            Email Address
                          </p>
                          <p className="text-sm font-semibold text-white hover-text-white transition-colors">
                            {portfolioData.personal.email}
                          </p>
                        </div>
                      </a>
                    </div>

                    {/* Social profiles */}
                    <div className="flex items-center gap-3 mt-10">
                      {portfolioData.socials.github && (
                        <a
                          href={portfolioData.socials.github}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="w-10 h-10 rounded-full bg-white-03 border border-white-06 flex items-center justify-center text-text-secondary hover-text-white hover-bg-white-05 transition-all clickable"
                          aria-label="GitHub Profile"
                        >
                          <GithubIcon size={18} />
                        </a>
                      )}
                      {portfolioData.socials.linkedin && (
                        <a
                          href={portfolioData.socials.linkedin}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="w-10 h-10 rounded-full bg-white-03 border border-white-06 flex items-center justify-center text-text-secondary hover-text-white hover-bg-white-05 transition-all clickable"
                          aria-label="LinkedIn Profile"
                        >
                          <LinkedinIcon size={18} />
                        </a>
                      )}
                      {portfolioData.socials.twitter && (
                        <a
                          href={portfolioData.socials.twitter}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="w-10 h-10 rounded-full bg-white-03 border border-white-06 flex items-center justify-center text-text-secondary hover-text-white hover-bg-white-05 transition-all clickable"
                          aria-label="Twitter Profile"
                        >
                          <TwitterIcon size={18} />
                        </a>
                      )}
                    </div>
                  </motion.div>

                  {/* Interactive Form card */}
                  <motion.div
                    initial={{ opacity: 0, y: 30 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, margin: '-100px' }}
                    transition={{ duration: 0.6, delay: 0.15 }}
                  >
                    <ContactForm />
                  </motion.div>

                </div>
              </div>
            </section>

            {/* FOOTER */}
            <footer className="py-12 border border-white-02 bg-dark-footer">
              <div className="container flex flex-col md-flex-row items-center justify-between gap-6">
                <p className="text-xs text-text-muted text-center md:text-left">
                  &copy; {new Date().getFullYear()} {portfolioData.personal.name}. All rights reserved. Made with React &amp; TypeScript.
                </p>

                <button
                  onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
                  className="w-10 h-10 rounded-full bg-white-02 border border-white-05 hover-bg-white-05 hover-border-white-10 flex items-center justify-center text-text-secondary hover-text-white transition-all clickable"
                  aria-label="Scroll to Top"
                >
                  <ArrowUp size={16} />
                </button>
              </div>
            </footer>
          </motion.div>
        ) : (
          <motion.div
            key="informal"
            initial={{ opacity: 0, scale: 1.05 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 1.05 }}
            transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
            className="w-full h-full"
          >
            <InformalPage onBack={() => {
              window.scrollTo({ top: 0, behavior: 'instant' });
              setCurrentPage('portfolio');
            }} />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  </ClickSpark>
);
}

export default App;
