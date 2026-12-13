import { useEffect } from 'react'
import { Navigate, Link } from 'react-router-dom'
import { HeartPulse, UserRound, HeartHandshake, ShieldCheck, ArrowRight, LockKeyhole } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import './PortalSelectionPage.css'

const portals = [
  {
    role: 'patient',
    title: 'Patient',
    eyebrow: 'YOUR PERSONAL HEALTH',
    description: 'Manage medications, follow reminders and stay informed about your daily care.',
    icon: UserRound,
    className: 'portal-patient',
    action: 'Continue as patient',
  },
  {
    role: 'caregiver',
    title: 'Caregiver',
    eyebrow: 'CARE, CONNECTED',
    description: 'Access your caregiver workspace and support the people in your care.',
    icon: HeartHandshake,
    className: 'portal-caregiver',
    action: 'Continue as caregiver',
  },
  {
    role: 'admin',
    title: 'Administrator',
    eyebrow: 'PLATFORM MANAGEMENT',
    description: 'Secure access for authorized administrators managing the PillSync platform.',
    icon: ShieldCheck,
    className: 'portal-admin',
    action: 'Administrator sign in',
  },
]

export default function PortalSelectionPage() {
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [])
  const { user, loading } = useAuth()

  if (loading) return <div className="portal-loading">Preparing PillSync...</div>

  if (user) {
    const destination = user.role === 'admin'
      ? '/admin'
      : user.role === 'caregiver'
        ? '/caregiver'
        : '/patient'
    return <Navigate to={destination} replace />
  }

  return (
    <main className="portal-page">
      <div className="portal-topbar">
        <Link to="/" className="portal-brand">
          <span className="portal-brand-icon"><HeartPulse size={24} /></span>
          <span><strong>PillSync</strong><small>HEALTHCARE, CONNECTED</small></span>
        </Link>
        <span className="portal-secure"><LockKeyhole size={14} /> SECURE ACCESS</span>
      </div>

      <section className="portal-main">
        <div className="portal-intro">
          <span className="portal-kicker">WELCOME TO PILLSYNC</span>
          <h1>Care begins with<br /><span>the right connection.</span></h1>
          <p>Choose your portal to continue to a workspace designed around your role.</p>
        </div>

        <div className="portal-grid">
          {portals.map((portal) => {
            const Icon = portal.icon
            return (
              <Link
                to={`/login/${portal.role}`}
                className={`portal-card ${portal.className}`}
                key={portal.role}
              >
                <div className="portal-card-top">
                  <span className="portal-card-icon"><Icon size={25} /></span>
                  <span className="portal-card-arrow"><ArrowRight size={19} /></span>
                </div>
                <span className="portal-card-eyebrow">{portal.eyebrow}</span>
                <h2>{portal.title}</h2>
                <p>{portal.description}</p>
                <span className="portal-card-action">{portal.action} <ArrowRight size={16} /></span>
              </Link>
            )
          })}
        </div>

        <div className="portal-bottom">
          <span>New to PillSync?</span>
          <Link to="/register">Create a patient or caregiver account <ArrowRight size={15} /></Link>
        </div>
      </section>

      <footer className="portal-footer">
        <span>© {new Date().getFullYear()} PillSync</span>
        <span>Thoughtful care. Better connected.</span>
      </footer>
    </main>
  )
}
