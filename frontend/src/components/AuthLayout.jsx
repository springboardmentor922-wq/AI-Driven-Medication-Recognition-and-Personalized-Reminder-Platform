import { ArrowLeft, ShieldCheck } from 'lucide-react'
import { Link } from 'react-router-dom'
import Brand from './Brand.jsx'
import './auth.css'

function AuthLayout({ children, eyebrow, title, description, footer }) {
  return (
    <main className="auth-page">
      <section className="auth-visual" aria-label="About PillSync">
        <div className="auth-visual-top">
          <Brand />
          <Link className="auth-back" to="/">
            <ArrowLeft size={16} />
            Back to home
          </Link>
        </div>
        <div className="auth-visual-copy">
          <span className="auth-visual-icon">
            <ShieldCheck size={26} />
          </span>
          <p className="eyebrow">Care, made a little simpler</p>
          <h1>Feel confident about every dose.</h1>
          <p>
            Keep medication routines clear and connected, with the right
            information close at hand.
          </p>
        </div>
        <div className="auth-visual-foot">
          <span>Thoughtful tools for everyday care</span>
          <span aria-hidden="true">✳</span>
        </div>
        <div className="auth-orbit auth-orbit-one" />
        <div className="auth-orbit auth-orbit-two" />
      </section>

      <section className="auth-panel">
        <div className="auth-form-wrap">
          <div className="auth-mobile-brand">
            <Brand />
          </div>
          <div className="auth-heading">
            <p className="eyebrow">{eyebrow}</p>
            <h2>{title}</h2>
            <p>{description}</p>
          </div>
          {children}
          <div className="auth-footer">{footer}</div>
          <p className="auth-privacy">
            <ShieldCheck size={15} />
            Your health information deserves to stay private.
          </p>
        </div>
      </section>
    </main>
  )
}

export default AuthLayout
