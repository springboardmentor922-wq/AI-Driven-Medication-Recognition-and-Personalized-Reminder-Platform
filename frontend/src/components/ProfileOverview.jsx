import { CalendarDays, Mail, MapPin, Phone, ShieldCheck, UserRound } from 'lucide-react'
import { useAuth } from '../auth/useAuth.js'
import { Panel, PageHeading, StatusBadge } from './DashboardComponents.jsx'

function ProfileOverview({ profile, role }) {
  const { user } = useAuth()
  const isPatient = role === 'patient'
  const actualProfile = {
    ...profile,
    name: user.full_name,
    email: user.email,
  }
  return (
    <>
      <PageHeading
        eyebrow="Your account"
        title={`${user.full_name.split(/\s+/)[0]}’s profile`}
        description="Review the profile information shown in your care space."
        action={<StatusBadge tone="blue">Preview profile</StatusBadge>}
      />
      <div className="profile-grid">
        <section className="profile-card">
          <div className="profile-identity">
            <span className={`avatar avatar-${actualProfile.tone}`}>{actualProfile.initials}</span>
            <span>
              <h2>{actualProfile.name}</h2>
              <p>{actualProfile.accountType} · Additional details are sample preview data</p>
            </span>
          </div>
          <dl className="profile-details">
            <div>
              <dt><Mail size={13} /> Email address</dt>
              <dd>{actualProfile.email}</dd>
            </div>
            <div>
              <dt><Phone size={13} /> Phone number</dt>
              <dd>{actualProfile.phone}</dd>
            </div>
            <div>
              <dt><CalendarDays size={13} /> Date of birth</dt>
              <dd>{actualProfile.dateOfBirth}</dd>
            </div>
            <div>
              <dt><MapPin size={13} /> Location</dt>
              <dd>{actualProfile.location}</dd>
            </div>
          </dl>
          <div className="profile-preview-note">
            <ShieldCheck size={17} />
            <span>
              This is sample profile content. Profile edits are not saved in this
              UI preview.
            </span>
          </div>
        </section>

        <div className="profile-side-stack">
          <Panel title={isPatient ? 'Care overview' : 'Care preferences'} subtitle="Sample information">
            <div className="profile-fact-list">
              {actualProfile.facts.map(({ label, value, icon: Icon }) => (
                <div className="profile-fact" key={label}>
                  <span className="care-summary-icon"><Icon size={17} /></span>
                  <span><small>{label}</small><strong>{value}</strong></span>
                </div>
              ))}
            </div>
          </Panel>
          <Panel title="Account details" subtitle="Profile status">
            <div className="account-status-row">
              <span><UserRound size={16} /> Account type</span>
              <strong>{actualProfile.accountType}</strong>
            </div>
            <div className="account-status-row">
              <span><ShieldCheck size={16} /> Profile status</span>
              <StatusBadge tone="green">Sample</StatusBadge>
            </div>
          </Panel>
        </div>
      </div>
    </>
  )
}

export default ProfileOverview
