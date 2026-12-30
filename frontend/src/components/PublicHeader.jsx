import { Link, NavLink } from 'react-router-dom'
import Brand from './Brand.jsx'

function PublicHeader() {
  return (
    <header className="public-header">
      <Brand />
      <nav className="public-nav" aria-label="Main navigation">
        <NavLink to="/" end>
          Home
        </NavLink>
        <Link className="nav-secondary" to="/login">
          Sign in
        </Link>
        <Link className="button button-small" to="/register">
          Get started
        </Link>
      </nav>
    </header>
  )
}

export default PublicHeader
