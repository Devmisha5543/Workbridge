import { useEffect, useRef, useState } from 'react'
import {
  AnimatePresence,
  motion,
  useReducedMotion,
  useScroll,
  useTransform,
} from 'motion/react'
import {
  EASE_DRAWER,
  EASE_OUT,
  TRANSITION_EDITORIAL,
  VIEWPORT_ONCE,
} from '../motionTokens.js'
import { BrandMark } from './BrandMark.jsx'
import {
  IconCheck,
  IconClock,
  IconFileText,
  IconFlag,
  IconLayers,
  IconMenu,
  IconMoon,
  IconShield,
  IconSun,
  IconX,
} from './Icons.jsx'
import { ImageSlot } from './ImageSlot.jsx'

const HOW_IT_WORKS_STEPS = [
  {
    step: '01',
    title: 'Post jobs & review proposals',
    body: 'Clients post open work with budget ranges and deadlines or create projects directly. Freelancers browse openings, apply with quotes, and share profiles.',
  },
  {
    step: '02',
    title: 'Hire & scope milestones',
    body: 'Accepting a proposal atomically creates a project and optionally seeds the first pending milestone with the quoted amount and optional due date.',
  },
  {
    step: '03',
    title: 'Fund simulated escrow & deliver',
    body: 'Clients fund simulated escrow with explicit confirmation. Freelancers upload deliverable files up to 10\u00a0MB with notes and log project hours.',
  },
  {
    step: '04',
    title: 'Review & release',
    body: 'Clients download submissions and either request a revision with required feedback or approve to atomically release simulated escrow.',
  },
]

const CLIENT_FEATURES = [
  'Post, edit, close, and delete open job listings',
  'Review proposals, freelancer profiles, and real completion counts',
  'Hire from proposals into a project with an optional initial milestone',
  'Fund simulated escrow with two-step confirmation',
  'Download submitted deliverable files safely',
  'Approve work to release simulated escrow or request revisions',
]

const FREELANCER_FEATURES = [
  'Maintain profile details, skills, portfolio URL, rate, and availability',
  'Search and filter open jobs by category, budget, and deadline',
  'Submit proposals with quotes, timelines, and cover letters',
  'Track application statuses and withdraw open proposals',
  'Upload deliverables (PDF, DOC, DOCX, TXT, PNG, JPG, ZIP · max 10\u00a0MB)',
  'Log, edit, and delete project time entries end to end',
]

const WORKSPACE_HIGHLIGHTS = [
  {
    icon: IconShield,
    title: 'Role-gated JWT security',
    body: 'Separate client and freelancer permissions enforced server-side with bcrypt password hashing and project ownership checks.',
  },
  {
    icon: IconLayers,
    title: 'Atomic simulated escrow',
    body: 'Every milestone maps one-to-one with a simulated escrow record. Approval releases funded escrow in a single database transaction.',
  },
  {
    icon: IconFileText,
    title: 'Authenticated deliverables',
    body: 'Upload files up to 10\u00a0MB with strict extension filtering and download them exclusively via Bearer-authenticated blob requests.',
  },
  {
    icon: IconClock,
    title: 'Project time tracking',
    body: 'Record work dates, hours, and descriptions per project with automatic totals across the project view and global Time Logs.',
  },
  {
    icon: IconFlag,
    title: 'Escrow safety locks',
    body: 'Amounts lock once funded, reassignment locks after activity begins, and deletes are blocked while simulated escrow is held.',
  },
  {
    icon: IconCheck,
    title: 'Light & Dark workspace',
    body: 'Calm monochrome surfaces, collapsible navigation panels, full keyboard access, and saved theme preference on every screen.',
  },
]

const LIFECYCLE_PREVIEW = [
  {
    label: 'Discovery & brief',
    status: 'Pending',
    escrow: 'Unfunded',
    amount: '$400.00',
  },
  {
    label: 'Wireframes & flows',
    status: 'Funded',
    escrow: 'Simulated escrow: Funded',
    amount: '$850.00',
  },
  {
    label: 'Interface build',
    status: 'Submitted',
    escrow: 'Simulated escrow: Funded',
    amount: '$1,200.00',
  },
  {
    label: 'Final handoff',
    status: 'Approved',
    escrow: 'Simulated escrow: Released',
    amount: '$650.00',
  },
]

const STAGGER_DELAYS = [0, 0.05, 0.09, 0.13, 0.17, 0.21]

export function LandingPage({
  theme,
  onToggleTheme,
  onNavigateAuth,
  onNavigateSection,
}) {
  const prefersReduced = useReducedMotion()
  const [menuOpen, setMenuOpen] = useState(false)
  const menuBtnRef = useRef(null)
  const closeBtnRef = useRef(null)
  const heroRef = useRef(null)

  const { scrollYProgress } = useScroll()
  const { scrollYProgress: heroProgress } = useScroll({
    target: heroRef,
    offset: ['start start', 'end start'],
  })
  const previewParallaxY = useTransform(
    heroProgress,
    [0, 1],
    prefersReduced ? [0, 0] : [0, 28]
  )

  useEffect(() => {
    if (!menuOpen) return undefined
    closeBtnRef.current?.focus()

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        event.preventDefault()
        setMenuOpen(false)
        requestAnimationFrame(() => menuBtnRef.current?.focus())
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [menuOpen])

  function handleSectionClick(event, sectionId) {
    event.preventDefault()
    setMenuOpen(false)
    onNavigateSection(sectionId)
  }

  function handleAuthClick(mode, role = null) {
    setMenuOpen(false)
    onNavigateAuth(mode, role)
  }

  const revealInitial = prefersReduced ? { opacity: 0 } : { opacity: 0, y: 14 }
  const revealTarget = { opacity: 1, y: 0 }

  return (
    <div className="landing-shell">
      <header className="landing-header">
        <div className="landing-header-inner">
          <button
            type="button"
            className="header-brand-btn"
            onClick={() => {
              setMenuOpen(false)
              window.scrollTo({
                top: 0,
                behavior: prefersReduced ? 'auto' : 'smooth',
              })
            }}
            aria-label="Workbridge — scroll to top"
          >
            <BrandMark size={22} />
            <span className="brand-wordmark" translate="no">
              Workbridge
            </span>
          </button>

          <nav className="landing-nav" aria-label="Landing navigation">
            <a
              href="#how-it-works"
              className="landing-nav-link"
              onClick={(e) => handleSectionClick(e, 'how-it-works')}
            >
              How it works
            </a>
            <a
              href="#roles"
              className="landing-nav-link"
              onClick={(e) => handleSectionClick(e, 'roles')}
            >
              Roles
            </a>
            <a
              href="#about"
              className="landing-nav-link"
              onClick={(e) => handleSectionClick(e, 'about')}
            >
              About
            </a>
          </nav>

          <div className="landing-header-actions">
            <button
              type="button"
              className="btn-icon-utility"
              onClick={onToggleTheme}
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
              title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
            >
              {theme === 'dark' ? <IconSun size={15} /> : <IconMoon size={15} />}
            </button>
            <button
              type="button"
              className="btn-utility landing-desktop-action"
              onClick={() => handleAuthClick('login')}
            >
              Sign in
            </button>
            <button
              type="button"
              className="btn-primary btn-compact landing-desktop-action"
              onClick={() => handleAuthClick('register')}
            >
              Get started
            </button>
            <button
              ref={menuBtnRef}
              type="button"
              className="btn-icon-utility landing-mobile-menu-btn"
              onClick={() => setMenuOpen(true)}
              aria-label="Open navigation menu"
              aria-expanded={menuOpen}
            >
              <IconMenu size={18} />
            </button>
          </div>
        </div>

        <motion.div
          className="landing-scroll-progress"
          style={{ scaleX: scrollYProgress }}
          aria-hidden="true"
        />
      </header>

      <AnimatePresence>
        {menuOpen ? (
          <>
            <motion.div
              key="landing-backdrop"
              className="sidebar-backdrop"
              aria-hidden="true"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2, ease: EASE_OUT }}
              onClick={() => {
                setMenuOpen(false)
                requestAnimationFrame(() => menuBtnRef.current?.focus())
              }}
            />
            <motion.div
              key="landing-drawer"
              className="landing-mobile-drawer"
              role="dialog"
              aria-modal="true"
              aria-label="Navigation menu"
              initial={prefersReduced ? { opacity: 0 } : { x: '100%' }}
              animate={prefersReduced ? { opacity: 1 } : { x: 0 }}
              exit={prefersReduced ? { opacity: 0 } : { x: '100%' }}
              transition={{ duration: 0.28, ease: EASE_DRAWER }}
            >
              <div className="landing-mobile-drawer-head">
                <span className="brand-wordmark" translate="no">
                  Workbridge
                </span>
                <button
                  ref={closeBtnRef}
                  type="button"
                  className="btn-icon-utility"
                  onClick={() => {
                    setMenuOpen(false)
                    requestAnimationFrame(() => menuBtnRef.current?.focus())
                  }}
                  aria-label="Close navigation menu"
                >
                  <IconX size={16} />
                </button>
              </div>
              <nav className="landing-mobile-nav" aria-label="Mobile navigation">
                <a
                  href="#how-it-works"
                  className="landing-mobile-link"
                  onClick={(e) => handleSectionClick(e, 'how-it-works')}
                >
                  How it works
                </a>
                <a
                  href="#roles"
                  className="landing-mobile-link"
                  onClick={(e) => handleSectionClick(e, 'roles')}
                >
                  Roles
                </a>
                <a
                  href="#about"
                  className="landing-mobile-link"
                  onClick={(e) => handleSectionClick(e, 'about')}
                >
                  About
                </a>
              </nav>
              <div className="landing-mobile-cta">
                <button
                  type="button"
                  className="btn-utility"
                  onClick={() => handleAuthClick('login')}
                >
                  Sign in
                </button>
                <button
                  type="button"
                  className="btn-primary btn-compact"
                  onClick={() => handleAuthClick('register')}
                >
                  Get started
                </button>
              </div>
            </motion.div>
          </>
        ) : null}
      </AnimatePresence>

      <main id="main-content" className="landing-main">
        {/* Hero */}
        <section
          ref={heroRef}
          className="landing-hero"
          aria-labelledby="hero-heading"
        >
          <div className="landing-container landing-hero-grid">
            <div className="landing-hero-copy">
              <motion.h1
                id="hero-heading"
                className="landing-hero-title"
                initial={revealInitial}
                animate={revealTarget}
                transition={{ ...TRANSITION_EDITORIAL, delay: 0 }}
              >
                Milestones and escrow, without the marketplace noise.
              </motion.h1>
              <motion.p
                className="landing-hero-subtitle"
                initial={revealInitial}
                animate={revealTarget}
                transition={{ ...TRANSITION_EDITORIAL, delay: 0.06 }}
              >
                A calm workspace connecting hiring and delivery. Post jobs,
                review proposals, hire into milestone projects, fund simulated
                escrow, exchange deliverables, and log hours in one structured
                ledger.
              </motion.p>
              <motion.div
                className="landing-hero-actions"
                initial={revealInitial}
                animate={revealTarget}
                transition={{ ...TRANSITION_EDITORIAL, delay: 0.12 }}
              >
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => handleAuthClick('register')}
                >
                  Get started
                </button>
                <button
                  type="button"
                  className="btn-utility landing-btn-lg"
                  onClick={() => handleAuthClick('login')}
                >
                  Sign in
                </button>
              </motion.div>
              <motion.p
                className="landing-hero-note"
                initial={revealInitial}
                animate={revealTarget}
                transition={{ ...TRANSITION_EDITORIAL, delay: 0.18 }}
              >
                Simulated escrow workspace — from job posting to milestone
                release.
              </motion.p>
            </div>

            <motion.div
              className="landing-hero-visual"
              style={{ y: previewParallaxY }}
              initial={
                prefersReduced
                  ? { opacity: 0 }
                  : { opacity: 0, y: 18, scale: 0.985 }
              }
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: 0.6, delay: 0.1, ease: EASE_OUT }}
            >
              <figure
                className="landing-preview"
                aria-label="Illustrative milestone lifecycle preview"
              >
                <div className="preview-header">
                  <div>
                    <p className="preview-project-title">
                      Product Website Redesign
                    </p>
                    <p className="preview-project-meta tabular-nums">
                      4 milestones · 1 approved · 25%
                    </p>
                  </div>
                  <span className="status-tag">In Progress</span>
                </div>

                <div className="progress-track" aria-hidden="true">
                  <motion.span
                    className="progress-fill"
                    initial={prefersReduced ? { width: '25%' } : { width: '0%' }}
                    animate={{ width: '25%' }}
                    transition={{ duration: 0.65, delay: 0.3, ease: EASE_OUT }}
                  />
                </div>

                <ul className="preview-list">
                  {LIFECYCLE_PREVIEW.map((item) => (
                    <li key={item.label} className="preview-row">
                      <div className="preview-row-copy">
                        <span className="preview-row-title">{item.label}</span>
                        <span className="preview-row-sub">
                          {item.status} · {item.escrow}
                        </span>
                      </div>
                      <span className="preview-row-amount tabular-nums">
                        {item.amount}
                      </span>
                    </li>
                  ))}
                </ul>

                <figcaption className="preview-caption">
                  Illustrative workflow preview · Escrow is simulated
                </figcaption>
              </figure>

              <ImageSlot
                src="/images/hero-workspace.webp"
                alt="Calm monochrome workspace desk for direct client and freelancer collaboration"
                filename="client/public/images/hero-workspace.webp"
                aspect="16 / 9"
                eager
                className="landing-hero-image"
              />
            </motion.div>
          </div>
        </section>

        {/* How it works */}
        <section
          id="how-it-works"
          className="landing-section"
          aria-labelledby="how-heading"
        >
          <div className="landing-container">
            <motion.div
              className="landing-section-head"
              initial={revealInitial}
              whileInView={revealTarget}
              viewport={VIEWPORT_ONCE}
              transition={TRANSITION_EDITORIAL}
            >
              <h2 id="how-heading" className="landing-section-title">
                How it works
              </h2>
              <p className="landing-section-subtitle">
                Every milestone moves through an explicit, server-enforced
                lifecycle from scope to simulated release.
              </p>
            </motion.div>

            <ol className="landing-steps-grid">
              {HOW_IT_WORKS_STEPS.map((item, idx) => (
                <motion.li
                  key={item.step}
                  className="landing-step-card"
                  initial={revealInitial}
                  whileInView={revealTarget}
                  viewport={VIEWPORT_ONCE}
                  transition={{
                    duration: 0.45,
                    delay: STAGGER_DELAYS[idx] ?? 0,
                    ease: EASE_OUT,
                  }}
                >
                  <span className="landing-step-num tabular-nums">
                    {item.step}
                  </span>
                  <h3 className="landing-card-title">{item.title}</h3>
                  <p className="landing-card-body">{item.body}</p>
                </motion.li>
              ))}
            </ol>
          </div>
        </section>

        {/* Built for both sides */}
        <section
          id="roles"
          className="landing-section landing-section-alt"
          aria-labelledby="roles-heading"
        >
          <div className="landing-container">
            <motion.div
              className="landing-section-head"
              initial={revealInitial}
              whileInView={revealTarget}
              viewport={VIEWPORT_ONCE}
              transition={TRANSITION_EDITORIAL}
            >
              <h2 id="roles-heading" className="landing-section-title">
                Built for both sides
              </h2>
              <p className="landing-section-subtitle">
                Dedicated role-gated workflows for clients funding work and
                freelancers delivering it.
              </p>
            </motion.div>

            <div className="landing-roles-grid">
              <motion.article
                className="landing-role-card"
                initial={revealInitial}
                whileInView={revealTarget}
                viewport={VIEWPORT_ONCE}
                transition={{ duration: 0.48, delay: 0, ease: EASE_OUT }}
              >
                <ImageSlot
                  src="/images/role-client.webp"
                  alt="Client reviewing project scope, milestones, and deliverables"
                  filename="client/public/images/role-client.webp"
                  aspect="16 / 9"
                />
                <div className="landing-role-head">
                  <h3 className="landing-role-title">For Clients</h3>
                  <p className="landing-card-body">
                    Keep scope, simulated escrow commitments, and deliverable
                    reviews grounded in one clear record.
                  </p>
                </div>
                <ul className="landing-feature-list">
                  {CLIENT_FEATURES.map((feature) => (
                    <li key={feature}>
                      <IconCheck size={15} className="landing-check-icon" />
                      <span>{feature}</span>
                    </li>
                  ))}
                </ul>
                <button
                  type="button"
                  className="btn-primary btn-compact landing-role-cta"
                  onClick={() => handleAuthClick('register', 'client')}
                >
                  Create client account
                </button>
              </motion.article>

              <motion.article
                className="landing-role-card"
                initial={revealInitial}
                whileInView={revealTarget}
                viewport={VIEWPORT_ONCE}
                transition={{ duration: 0.48, delay: 0.06, ease: EASE_OUT }}
              >
                <ImageSlot
                  src="/images/role-freelancer.webp"
                  alt="Independent freelancer uploading deliverables and tracking project hours"
                  filename="client/public/images/role-freelancer.webp"
                  aspect="16 / 9"
                />
                <div className="landing-role-head">
                  <h3 className="landing-role-title">For Freelancers</h3>
                  <p className="landing-card-body">
                    Always know what is funded, upload files directly against
                    milestones, and keep logged hours accurate.
                  </p>
                </div>
                <ul className="landing-feature-list">
                  {FREELANCER_FEATURES.map((feature) => (
                    <li key={feature}>
                      <IconCheck size={15} className="landing-check-icon" />
                      <span>{feature}</span>
                    </li>
                  ))}
                </ul>
                <button
                  type="button"
                  className="btn-utility landing-role-cta"
                  onClick={() => handleAuthClick('register', 'freelancer')}
                >
                  Create freelancer account
                </button>
              </motion.article>
            </div>
          </div>
        </section>

        {/* Core workspace highlights */}
        <section
          className="landing-section"
          aria-labelledby="highlights-heading"
        >
          <div className="landing-container">
            <motion.div
              className="landing-section-head"
              initial={revealInitial}
              whileInView={revealTarget}
              viewport={VIEWPORT_ONCE}
              transition={TRANSITION_EDITORIAL}
            >
              <h2 id="highlights-heading" className="landing-section-title">
                Workspace highlights
              </h2>
              <p className="landing-section-subtitle">
                Focused capabilities backed directly by the Workbridge REST API.
              </p>
            </motion.div>

            <div className="landing-highlights-grid">
              {WORKSPACE_HIGHLIGHTS.map((item, idx) => {
                const Icon = item.icon
                return (
                  <motion.article
                    key={item.title}
                    className="landing-highlight-card"
                    initial={revealInitial}
                    whileInView={revealTarget}
                    viewport={VIEWPORT_ONCE}
                    transition={{
                      duration: 0.44,
                      delay: STAGGER_DELAYS[idx] ?? 0,
                      ease: EASE_OUT,
                    }}
                  >
                    <span className="project-card-icon-box" aria-hidden="true">
                      <Icon size={17} />
                    </span>
                    <h3 className="landing-card-title">{item.title}</h3>
                    <p className="landing-card-body">{item.body}</p>
                  </motion.article>
                )
              })}
            </div>
          </div>
        </section>

        {/* About */}
        <section
          id="about"
          className="landing-section landing-section-alt"
          aria-labelledby="about-heading"
        >
          <div className="landing-container landing-about-grid">
            <motion.div
              className="landing-about-wrap"
              initial={revealInitial}
              whileInView={revealTarget}
              viewport={VIEWPORT_ONCE}
              transition={TRANSITION_EDITORIAL}
            >
              <h2 id="about-heading" className="landing-section-title">
                About Workbridge
              </h2>
              <p className="landing-about-copy">
                Workbridge is a full-stack capstone and portfolio web
                application covering the full client–freelancer workflow: post
                jobs, review proposals, hire atomically into a project, manage
                milestones with simulated escrow, exchange deliverables, and log
                project hours. Escrow balances, funding, and releases are
                intentionally simulated locally — no real money is charged or
                transferred.
              </p>
              <p className="landing-about-meta">
                Built with React, Vite, Express, and MySQL.
              </p>
            </motion.div>

            <motion.div
              initial={revealInitial}
              whileInView={revealTarget}
              viewport={VIEWPORT_ONCE}
              transition={{ duration: 0.5, delay: 0.06, ease: EASE_OUT }}
            >
              <ImageSlot
                src="/images/about-studio.webp"
                alt="Minimalist monochrome studio representing focused project work"
                filename="client/public/images/about-studio.webp"
                aspect="16 / 10"
              />
            </motion.div>
          </div>
        </section>

        {/* Closing CTA */}
        <section className="landing-section" aria-labelledby="cta-heading">
          <motion.div
            className="landing-container landing-cta-band"
            initial={revealInitial}
            whileInView={revealTarget}
            viewport={VIEWPORT_ONCE}
            transition={TRANSITION_EDITORIAL}
          >
            <h2 id="cta-heading" className="landing-cta-title">
              Ready to walk through the workflow?
            </h2>
            <p className="landing-section-subtitle">
              Create a client or freelancer account to explore projects,
              milestones, deliverables, time logs, and simulated escrow.
            </p>
            <div className="landing-hero-actions landing-cta-actions">
              <button
                type="button"
                className="btn-primary"
                onClick={() => handleAuthClick('register')}
              >
                Create account
              </button>
              <button
                type="button"
                className="btn-utility landing-btn-lg"
                onClick={() => handleAuthClick('login')}
              >
                Sign in
              </button>
            </div>
          </motion.div>
        </section>
      </main>

      <footer className="landing-footer">
        <div className="landing-container landing-footer-inner">
          <div className="landing-footer-brand">
            <div className="landing-footer-lockup">
              <BrandMark size={20} />
              <span className="brand-wordmark" translate="no">
                Workbridge
              </span>
            </div>
            <p className="landing-footer-note">
              Simulated escrow workspace for client–freelancer jobs, proposals,
              and milestones.
            </p>
          </div>

          <nav className="landing-footer-nav" aria-label="Footer navigation">
            <a
              href="#how-it-works"
              onClick={(e) => handleSectionClick(e, 'how-it-works')}
            >
              How it works
            </a>
            <a
              href="#roles"
              onClick={(e) => handleSectionClick(e, 'roles')}
            >
              Roles
            </a>
            <a
              href="#about"
              onClick={(e) => handleSectionClick(e, 'about')}
            >
              About
            </a>
            <a
              href="#/login"
              onClick={(e) => {
                e.preventDefault()
                handleAuthClick('login')
              }}
            >
              Sign in
            </a>
            <a
              href="#/register"
              onClick={(e) => {
                e.preventDefault()
                handleAuthClick('register')
              }}
            >
              Create account
            </a>
          </nav>

          <p className="landing-footer-copy">© 2026 Workbridge</p>
        </div>
      </footer>
    </div>
  )
}
