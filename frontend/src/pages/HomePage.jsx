import {
  ArrowRight,
  BellRing,
  Heart,
  HeartHandshake,
  ShieldCheck,
  Sparkles,
  UsersRound,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import Brand from '../components/Brand.jsx'
import PublicHeader from '../components/PublicHeader.jsx'

const roles = [
  {
    title: 'For patients',
    description: 'Keep your medication routine clear and your day on track.',
    icon: Heart,
    href: '/patient',
    link: 'Preview patient dashboard',
  },
  {
    title: 'For caregivers',
    description: 'Stay connected to the people and routines you support.',
    icon: HeartHandshake,
    href: '/caregiver',
    link: 'Preview caregiver dashboard',
  },
  {
    title: 'For administrators',
    description: 'Get a simple overview of platform activity and users.',
    icon: ShieldCheck,
    href: '/admin',
    link: 'Preview admin dashboard',
  },
]

function HomePage() {
  return (
    <div className="app-page">
      <PublicHeader />
      <main className="home-main">
        <section className="home-hero">
          <div className="home-copy">
            <p className="eyebrow">
              <Sparkles size={15} />
              A more thoughtful way to manage medication
            </p>
            <h1>
              Small routines.
              <br />
              <span>Better care.</span>
            </h1>
            <p>
              PillSync brings medication schedules and care teams together, so
              every day can feel a little more manageable.
            </p>
            <div className="hero-actions">
              <Link className="button" to="/register">
                Create an account <ArrowRight size={17} />
              </Link>
              <Link className="button button-secondary" to="/login">
                Sign in
              </Link>
            </div>
          </div>
          <div className="hero-art" aria-label="Illustration of a medication schedule">
            <div className="hero-circle" />
            <div className="hero-card">
              <div className="hero-card-top">
                <span>Today&apos;s routine</span>
                <BellRing size={18} color="#438ce4" />
              </div>
              <div className="hero-pill-row">
                <span className="pill-dot"><Heart size={17} /></span>
                <span className="hero-pill-copy">
                  <strong>Morning vitamins</strong>
                  <small>8:00 AM · With breakfast</small>
                </span>
                <ShieldCheck className="hero-check" size={19} />
              </div>
              <div className="hero-pill-row">
                <span className="pill-dot peach"><Sparkles size={17} /></span>
                <span className="hero-pill-copy">
                  <strong>Afternoon dose</strong>
                  <small>2:00 PM · After lunch</small>
                </span>
                <span className="hero-check">●</span>
              </div>
            </div>
            <div className="hero-note">
              <BellRing size={17} />
              A gentle reminder, right on time
            </div>
          </div>
        </section>

        <section className="home-section">
          <div className="section-intro">
            <p className="eyebrow">
              <UsersRound size={15} />
              One platform, thoughtful care
            </p>
            <h2>Designed around your care team</h2>
            <p>
              Explore a preview of the different spaces in PillSync. These
              screens use sample information while the backend is being built.
            </p>
          </div>
          <div className="role-grid">
            {roles.map(({ title, description, icon: Icon, href, link }) => (
              <article className="role-card" key={title}>
                <span className="role-icon"><Icon size={22} /></span>
                <h3>{title}</h3>
                <p>{description}</p>
                <Link to={href}>
                  {link} <ArrowRight size={15} />
                </Link>
              </article>
            ))}
          </div>
        </section>
      </main>
      <footer className="home-footer home-main">
        <Brand />
        <span>Care tools for a more confident everyday.</span>
      </footer>
    </div>
  )
}

export default HomePage
