export function BrandMark({ compact = false }: { compact?: boolean }) {
  return (
    <a
      href="#top"
      className={`brand-mark ${compact ? 'brand-mark--compact' : ''}`}
      aria-label="LEGEND'26 — UBA Club Sports Festival home"
    >
      <span className="brand-uba-badge" aria-hidden="true">
        <img
          src="/assets/uba-logo.webp"
          alt=""
          width={38}
          height={38}
          decoding="async"
        />
      </span>
      <span className="brand-type">
        <b>
          LEGEND<span>'</span>26
        </b>
        <small>UBA CLUB · RIT CHENNAI</small>
      </span>
    </a>
  );
}

export function IdentityLockup({ variant = 'light' }: { variant?: 'light' | 'dark' }) {
  return (
    <div
      className={`identity-row identity-row--${variant}`}
      aria-label="Primary organiser UBA Club and host institution Rajalakshmi Institute of Technology"
    >
      <div className="identity-slot identity-slot--uba">
        <div className="identity-logo-circle">
          <img
            src="/assets/uba-logo.webp"
            alt="Unnat Bharat Abhiyan (UBA) Club official logo"
            width={44}
            height={44}
            loading="lazy"
            decoding="async"
          />
        </div>
        <span className="identity-meta">
          <small>PRIMARY ORGANISER</small>
          <b>UBA CLUB · RIT CHAPTER</b>
        </span>
      </div>

      <span className="identity-divider" aria-hidden="true" />

      <div className="identity-slot identity-slot--rit">
        <div className="identity-logo-rit">
          <img
            src="/assets/rit-logo.jpg"
            alt="Rajalakshmi Institute of Technology (RIT), Chennai official logo"
            width={148}
            height={40}
            loading="lazy"
            decoding="async"
          />
        </div>
        <span className="identity-meta">
          <small>HOST INSTITUTION</small>
          <b>RIT, CHENNAI</b>
        </span>
      </div>
    </div>
  );
}
