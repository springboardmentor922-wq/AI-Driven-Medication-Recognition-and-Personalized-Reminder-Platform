
import { Activity, Moon, Sun } from "lucide-react";
import { Link } from "react-router-dom";
import { useEffect, useState } from "react";

export default function PublicNavbar() {
  const [dark, setDark] = useState(() =>
    document.documentElement.classList.contains("dark")
  );

  useEffect(() => {
    const observer = new MutationObserver(() => {
      setDark(document.documentElement.classList.contains("dark"));
    });

    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });

    return () => observer.disconnect();
  }, []);

  function toggleTheme() {
    const nextDark = !document.documentElement.classList.contains("dark");

    document.documentElement.classList.toggle("dark", nextDark);
    setDark(nextDark);
  }

  return (
    <nav className="public-nav">
      <div className="nav-inner">
        <Link to="/" className="brand">
          <span className="brand-icon">
            <Activity size={23} />
          </span>
          PillSync
        </Link>

        <div className="nav-links">
          <a href="/#features">Features</a>
          <a href="/#how-it-works">How it works</a>

          <button
            type="button"
            className="theme-button"
            onClick={toggleTheme}
            aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
            aria-pressed={dark}
          >
            {dark ? <Sun size={18} /> : <Moon size={18} />}
          </button>

          <Link to="/login" className="nav-signin">
            Sign in
          </Link>

          <Link to="/register" className="nav-cta">
            Get started
          </Link>
        </div>
      </div>
    </nav>
  );
}
