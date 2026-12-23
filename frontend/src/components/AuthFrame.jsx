import Icon from "./Icon";

const highlights = [
  ["Smart Medication Reminders", "bell"],
  ["Easy Medicine Management", "medicine"],
  ["Personalized Adherence Tracking", "chart"],
];

function HealthcareArtwork() {
  return (
    <svg
      className="auth-artwork"
      viewBox="0 0 480 270"
      role="img"
      aria-label="Illustration of medication bottles, capsules, and a medical heart"
    >
      <defs>
        <linearGradient id="auth-heart-fill" x1="0" x2="1" y1="0" y2="1">
          <stop offset="0" stopColor="#ffffff" stopOpacity=".97" />
          <stop offset="1" stopColor="#c8f4fa" stopOpacity=".88" />
        </linearGradient>
        <linearGradient id="auth-bottle-fill" x1="0" x2="1" y1="0" y2="1">
          <stop offset="0" stopColor="#ffffff" stopOpacity=".98" />
          <stop offset="1" stopColor="#cceeff" stopOpacity=".92" />
        </linearGradient>
        <linearGradient id="auth-capsule-fill" x1="0" x2="1">
          <stop offset="0" stopColor="#65e0dc" />
          <stop offset="1" stopColor="#9cecf1" />
        </linearGradient>
      </defs>
      <circle cx="238" cy="135" r="115" fill="#6fbce9" opacity=".12" />
      <circle cx="238" cy="135" r="87" fill="none" stroke="#bce9fa" strokeDasharray="3 9" opacity=".4" />
      <path d="M92 184c28-19 42-19 66-8m160-4c30-13 48-10 73 4" fill="none" stroke="#9ce9f0" strokeWidth="2" opacity=".55" />

      <g className="auth-float auth-float-one" transform="rotate(-28 92 77)">
        <rect x="54" y="65" width="79" height="27" rx="13.5" fill="#f3fdff" />
        <path d="M93 65h26a13.5 13.5 0 0 1 0 27H93Z" fill="url(#auth-capsule-fill)" />
        <path d="M93 66v25" stroke="#75cbd9" strokeWidth="2" />
      </g>
      <g className="auth-float auth-float-two" transform="rotate(25 369 70)">
        <rect x="338" y="57" width="67" height="23" rx="11.5" fill="#f6fdff" />
        <path d="M371 57h22a11.5 11.5 0 0 1 0 23h-22Z" fill="#6ed4df" />
        <path d="M371 58v21" stroke="#74cbd9" strokeWidth="2" />
      </g>

      <g className="auth-bottle auth-float" transform="translate(82 126)">
        <rect x="28" width="44" height="18" rx="4" fill="#b9e8f4" />
        <path d="M23 18h54l9 93a9 9 0 0 1-9 10H23a9 9 0 0 1-9-10l9-93Z" fill="url(#auth-bottle-fill)" stroke="#b5e8f4" strokeWidth="2" />
        <rect x="21" y="49" width="58" height="39" rx="5" fill="#d2f3f5" />
        <path d="M32 63h36M32 72h25" stroke="#44b7c8" strokeLinecap="round" strokeWidth="4" />
        <path d="M50 54v28m-11-14h22" stroke="#279fc0" strokeLinecap="round" strokeWidth="3" />
      </g>

      <g transform="translate(196 34)">
        <path d="M67 0c-25-24-67-9-67 23 0 41 67 85 67 85s67-44 67-85C134-9 92-24 67 0Z" fill="url(#auth-heart-fill)" stroke="#7ee1e9" strokeWidth="3" />
        <path d="M18 45h28l9-17 13 40 11-23h36" fill="none" stroke="#168fe9" strokeLinecap="round" strokeLinejoin="round" strokeWidth="5" />
        <path d="M67 126v27" stroke="#83d8e6" strokeWidth="3" strokeDasharray="4 5" />
        <circle cx="67" cy="165" r="7" fill="#7ce1d7" />
      </g>

      <g className="auth-float-three">
        <g transform="translate(325 135) scale(.84)">
        <path d="M27 0h42v16H27z" fill="#c6edf5" />
        <path d="M22 16h52l8 87a8 8 0 0 1-8 9H22a8 8 0 0 1-8-9l8-87Z" fill="url(#auth-bottle-fill)" stroke="#b5e8f4" strokeWidth="2" />
        <rect x="21" y="44" width="54" height="37" rx="4" fill="#d7efff" />
        <path d="M31 57h34M31 66h24" stroke="#5aa9d3" strokeLinecap="round" strokeWidth="4" />
        </g>
      </g>
      <circle cx="150" cy="45" r="5" fill="#9be5e7" />
      <circle cx="424" cy="124" r="4" fill="#a5e8ef" />
      <circle cx="288" cy="225" r="5" fill="#64d6d3" opacity=".8" />
    </svg>
  );
}

function AuthFrame({ children }) {
  return (
    <div className="auth-layout">
      <aside className="auth-aside">
        <div className="auth-brand">
          <span className="brand-mark"><Icon name="capsule" size={22} /></span>
          <span className="auth-brand-copy">
            <strong>PillSync</strong>
            <small>Take Care. Live Better.</small>
          </span>
        </div>
        <div className="auth-aside-content">
          <p className="auth-overline">PERSONAL MEDICATION CARE</p>
          <h2>Your Health,<br />Our Priority.</h2>
          <p className="auth-aside-description">
            Stay consistent with your medication. Let PillSync help you manage
            your medicines, reminders and daily healthcare routine.
          </p>
          <div className="auth-illustration">
            <HealthcareArtwork />
          </div>
          <ul className="auth-highlights">
            {highlights.map(([label, icon]) => (
              <li key={label}>
                <span><Icon name={icon} size={16} /></span>
                {label}
              </li>
            ))}
          </ul>
        </div>
        <p className="auth-aside-footer">Healthy Today. Happier Tomorrow.</p>
        <svg className="auth-waves" viewBox="0 0 820 145" preserveAspectRatio="none" aria-hidden="true">
          <path d="M0 56c125 34 214-35 339-16 150 23 266 65 481 5v100H0Z" />
          <path d="M0 95c156-46 233 22 367 9 181-17 256-39 453-2v43H0Z" />
        </svg>
      </aside>
      <div className="auth-main">{children}</div>
    </div>
  );
}

export default AuthFrame;
