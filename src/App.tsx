import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import {
  ArrowDownRight,
  ArrowUpRight,
  CalendarDays,
  Check,
  ChevronDown,
  Menu,
  Play,
  Users,
  X,
} from 'lucide-react';
import { BrandMark, IdentityLockup } from './components/BrandIdentities';
import { Modal } from './components/Modal';
import { OpeningAnimation } from './components/OpeningAnimation';
import { DEFAULT_EVENT_SETTINGS, SPORTS_LIST } from './data/sports';
import { isFirebaseConfigured } from './lib/firebase';
import type {
  Announcement,
  EventSettings,
  Overlay,
  SportConfig,
  Team,
  UserProfile,
} from './types/legend';

const RegistrationContent = lazy(() =>
  import('./components/portals/RegistrationContent').then((m) => ({
    default: m.RegistrationContent,
  })),
);
const TeamContent = lazy(() =>
  import('./components/portals/TeamContent').then((m) => ({ default: m.TeamContent })),
);
const StudentContent = lazy(() =>
  import('./components/portals/StudentContent').then((m) => ({ default: m.StudentContent })),
);
const AdminContent = lazy(() =>
  import('./components/portals/AdminContent').then((m) => ({ default: m.AdminContent })),
);
const SportDetailModalContent = lazy(() =>
  import('./components/portals/SportDetailModal').then((m) => ({
    default: m.SportDetailModalContent,
  })),
);

gsap.registerPlugin(ScrollTrigger);

function useCountdown() {
  const target = useMemo(() => new Date('2026-12-06T09:00:00+05:30').getTime(), []);
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const left = Math.max(0, target - now);
  return {
    days: Math.floor(left / 86_400_000),
    hours: Math.floor((left / 3_600_000) % 24),
    minutes: Math.floor((left / 60_000) % 60),
    seconds: Math.floor((left / 1000) % 60),
  };
}

function Countdown() {
  const time = useCountdown();
  return (
    <div className="countdown" aria-label="Countdown to the tentative event date">
      {Object.entries(time).map(([unit, value]) => (
        <div className="countdown-cell" key={unit}>
          <strong>{String(value).padStart(2, '0')}</strong>
          <span>{unit}</span>
        </div>
      ))}
    </div>
  );
}

function Header({
  onOpen,
  profile,
}: {
  onOpen: (next: Overlay) => void;
  profile: UserProfile | null;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const closeMenu = () => setMenuOpen(false);
  return (
    <>
      <div className="topline">
        <span>UBA CLUB PRESENTS</span>
        <span>RAJALAKSHMI INSTITUTE OF TECHNOLOGY · CHENNAI</span>
        <span>
          06 DECEMBER 2026 <i>— TENTATIVE</i>
        </span>
      </div>
      <header className="site-header">
        <BrandMark />
        <nav className={`main-nav ${menuOpen ? 'main-nav--open' : ''}`} aria-label="Main navigation">
          <a href="#about" onClick={closeMenu}>
            The festival
          </a>
          <a href="#sports" onClick={closeMenu}>
            Sports
          </a>
          <a href="#details" onClick={closeMenu}>
            Event info
          </a>
          <button
            type="button"
            className="nav-portal"
            onClick={() => {
              closeMenu();
              onOpen('student');
            }}
          >
            {profile ? `Dashboard (${profile.name.split(' ')[0]})` : 'Student portal'}{' '}
            <ArrowUpRight size={14} />
          </button>
        </nav>
        <button type="button" className="register-btn" onClick={() => onOpen('register')}>
          Register free <ArrowUpRight size={15} />
        </button>
        <button
          type="button"
          className="mobile-menu"
          aria-label={menuOpen ? 'Close menu' : 'Open menu'}
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen(!menuOpen)}
        >
          {menuOpen ? <X /> : <Menu />}
        </button>
      </header>
    </>
  );
}

function Hero({ onOpen }: { onOpen: (next: Overlay) => void }) {
  return (
    <section className="hero" id="top">
      <div className="hero-backdrop" />
      <div className="hero-gridline" />
      <div className="hero-content">
        <div className="eyebrow hero-eyebrow">
          <span className="live-dot" /> RIT COLLEGE-LEVEL SPORTS FESTIVAL{' '}
          <span className="eyebrow-rule" />
        </div>
        <h1 className="hero-title">
          <span>PLAY</span>
          <span className="hero-title-outline">LIKE A</span>
          <span>
            LEGEND<span className="hero-apostrophe">'</span>
            <em>26</em>
          </span>
        </h1>
        <div className="hero-bottom">
          <p>
            Every court. Every field.
            <br />
            One campus <span>in motion.</span>
          </p>
          <div className="hero-actions">
            <button
              type="button"
              className="button button--signal"
              onClick={() => onOpen('register')}
            >
              Register for free <ArrowUpRight size={17} />
            </button>
            <a className="text-link" href="#sports">
              Explore the sports <ArrowDownRight size={17} />
            </a>
          </div>
        </div>
      </div>
      <div className="hero-side-note">
        <span>UBA CLUB / RIT</span>
        <span>CHENNAI, INDIA</span>
      </div>
      <div className="hero-date">
        <span>THE COUNTDOWN IS ON</span>
        <Countdown />
      </div>
      <div className="hero-index">
        <span>01</span>
        <span className="hero-index-line" />
        <span>05</span>
      </div>
      <div className="hero-scroll">
        <span>SCROLL TO ENTER</span>
        <ChevronDown size={15} />
      </div>
    </section>
  );
}

function About({ onOpen }: { onOpen: (next: Overlay) => void }) {
  return (
    <section className="about section-pad" id="about">
      <div className="section-heading reveal">
        <span className="section-kicker">01 / THE FESTIVAL</span>
        <span className="section-caption">MORE THAN A MATCH</span>
      </div>
      <div className="about-layout">
        <h2 className="about-heading reveal">
          THE FIELD
          <br />
          IS <span>EVERYONE'S.</span>
        </h2>
        <div className="about-copy reveal">
          <p className="about-lede">
            LEGEND'26 is a college-level sports festival by UBA Club at Rajalakshmi Institute of
            Technology (RIT), Chennai, for eligible RIT students.
          </p>
          <p>
            From the roar of the stands to the focus before the first whistle, this is an arena
            built for our campus. One college festival. A whole lot of ways to show up.
          </p>
          <button type="button" className="underlined-link" onClick={() => onOpen('teams')}>
            Find your team <ArrowUpRight size={15} />
          </button>
        </div>
      </div>
      <div className="about-foot reveal">
        <IdentityLockup variant="light" />
        <span className="about-aside">
          ORGANISED BY
          <br />
          <b>UBA CLUB · RIT CHENNAI</b>
        </span>
      </div>
    </section>
  );
}

function PrizeFeature() {
  return (
    <section className="prize-feature" aria-label="Project event highlight">
      <div className="prize-image" />
      <div className="prize-panel">
        <span className="section-kicker">THE BIG PLAY / PROJECT EVENT</span>
        <span className="prize-amount">
          ₹25 <span>LAKHS</span>
        </span>
        <h2>
          PROJECT
          <br />
          EVENT.
        </h2>
        <p>A headline opportunity built around bold ideas and big ambition.</p>
        <small>*Project event highlight. Not a guaranteed prize payout.</small>
        <span className="prize-stamp">
          LEGEND
          <br />
          '26
        </span>
      </div>
    </section>
  );
}

function Sports({
  sportsConfigs,
  sportsLive,
  onSport,
}: {
  sportsConfigs: SportConfig[];
  sportsLive: boolean;
  onSport: (name: string) => void;
}) {
  const [filter, setFilter] = useState('ALL');
  const filters = ['ALL', 'TEAM SPORT', 'RACQUET', 'MIND SPORT', 'TRACK & FIELD'];
  const shown = filter === 'ALL' ? SPORTS_LIST : SPORTS_LIST.filter((s) => s.group === filter);
  const configMap = useMemo(
    () => new Map(sportsConfigs.map((cfg) => [cfg.id, cfg])),
    [sportsConfigs],
  );

  return (
    <section className="sports-section section-pad" id="sports">
      <div className="section-heading reveal">
        <span className="section-kicker">02 / FIND YOUR GAME</span>
        <span className="section-caption">15 PROVISIONAL SPORTS</span>
      </div>
      <div className="sports-heading-row reveal">
        <h2>
          CHOOSE
          <br />
          <span>YOUR ARENA.</span>
        </h2>
        <p>
          Fifteen ways to compete.
          <br />
          One reason to remember it.
        </p>
      </div>
      <div className="filter-bar reveal" role="group" aria-label="Filter sports">
        {filters.map((item) => (
          <button
            type="button"
            key={item}
            className={filter === item ? 'filter-chip active' : 'filter-chip'}
            onClick={() => setFilter(item)}
          >
            {item}
          </button>
        ))}
      </div>
      <div className="sports-grid">
        {shown.map(({ id, name, mark, group, image, description, teamSizeLabel }) => {
          const cfg = configMap.get(id);
          const dynamicSize =
            sportsLive && cfg
              ? `${cfg.minSize}–${cfg.maxSize} / TEAM${cfg.enabled === false ? ' · CLOSED' : ''}`
              : teamSizeLabel;
          return (
            <button
              type="button"
              key={id}
              className={`sport-card sport-card--${mark} reveal`}
              onClick={() => onSport(name)}
              aria-label={`Explore ${name}: ${description}`}
              style={{
                backgroundImage: `linear-gradient(0deg, rgba(5,6,5,.96), rgba(5,6,5,.14) 82%), url('${image}')`,
              }}
            >
              <span className="sport-number">
                {mark} / {group}
              </span>
              <span className="sport-copy">
                <span className="sport-name">{name}</span>
                <span className="sport-description">{description}</span>
                <span className="sport-type">{dynamicSize}</span>
              </span>
              <span className="sport-arrow">
                <ArrowUpRight size={17} />
              </span>
            </button>
          );
        })}
      </div>
      <p className="provisional-note">
        <span className="live-dot" /> Sports lineup is provisional; unlimited teams can register per
        sport, while individual team sizes are configurable by administrators.
      </p>
    </section>
  );
}

function EventDetails({ settings }: { settings: EventSettings }) {
  return (
    <section className="event-details section-pad" id="details">
      <div className="section-heading reveal">
        <span className="section-kicker">03 / MARK YOUR CALENDAR</span>
        <span className="section-caption">THE DETAILS</span>
      </div>
      <div className="details-layout">
        <div className="details-title reveal">
          <h2>
            THE DAY
            <br />
            WE <span>SHOW UP.</span>
          </h2>
          <p>A date to hold. More to come.</p>
        </div>
        <div className="details-list reveal">
          <div className="detail-row">
            <span className="detail-icon">
              <CalendarDays />
            </span>
            <span className="detail-label">DATE</span>
            <div>
              <b>{settings.dateLabel}</b>
              <small>{settings.dateNote}</small>
            </div>
            <span className="detail-arrow">01</span>
          </div>
          <div className="detail-row">
            <span className="detail-icon">
              <Check />
            </span>
            <span className="detail-label">ENTRY</span>
            <div>
              <b>{settings.entryLabel}</b>
              <small>{settings.entryNote}</small>
            </div>
            <span className="detail-arrow">02</span>
          </div>
        </div>
      </div>
    </section>
  );
}

function JoinBand({ onOpen }: { onOpen: (next: Overlay) => void }) {
  return (
    <section className="join-band">
      <div className="join-label">
        <span className="section-kicker">YOUR MOVE</span>
        <span>REGISTRATION IS FREE</span>
      </div>
      <h2>
        MAKE IT
        <br />
        <i>LEGENDARY.</i>
      </h2>
      <div className="join-actions">
        <button type="button" className="button button--dark" onClick={() => onOpen('register')}>
          Get in the game <ArrowUpRight size={16} />
        </button>
        <button
          type="button"
          className="button button--outline-dark"
          onClick={() => onOpen('teams')}
        >
          Build your team <Users size={16} />
        </button>
      </div>
      <span className="join-pattern" aria-hidden="true">
        L
      </span>
    </section>
  );
}

function Footer({
  onOpen,
  onReplayIntro,
}: {
  onOpen: (next: Overlay) => void;
  onReplayIntro: () => void;
}) {
  return (
    <footer className="footer">
      <div className="footer-top">
        <BrandMark />
        <div className="footer-identity">
          <div className="footer-logos">
            <img
              src="/assets/uba-logo.webp"
              alt="UBA Club official logo"
              className="footer-uba-logo"
              width={32}
              height={32}
              loading="lazy"
            />
            <span className="footer-rit-badge">
              <img
                src="/assets/rit-logo.jpg"
                alt="Rajalakshmi Institute of Technology logo"
                width={108}
                height={29}
                loading="lazy"
              />
            </span>
          </div>
          <b>UBA CLUB · PRIMARY ORGANISER</b>
          <span>RAJALAKSHMI INSTITUTE OF TECHNOLOGY · CHENNAI, INDIA</span>
        </div>
        <div className="footer-links">
          <a href="#about">Festival</a>
          <a href="#sports">Sports</a>
          <a href="#details">Event info</a>
          <button type="button" onClick={() => onOpen('admin')}>
            Club admin
          </button>
          <button type="button" className="footer-replay" onClick={onReplayIntro}>
            <Play size={11} /> Replay intro
          </button>
        </div>
        <button
          type="button"
          className="back-top"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
        >
          BACK TO TOP <ArrowUpRight size={14} />
        </button>
      </div>
      <div className="footer-bottom">
        <span>© 2026 UBA CLUB · RIT CHENNAI</span>
        <span>LEGEND'26 · RIT COLLEGE-LEVEL SPORTS FESTIVAL</span>
        <button type="button" onClick={() => onOpen('student')}>
          STUDENT PORTAL <ArrowUpRight size={13} />
        </button>
      </div>
    </footer>
  );
}

function PortalLoadingFallback() {
  return (
    <div className="empty-state">
      <b>LOADING INTERFACE...</b>
      <span>Preparing portal tools.</span>
    </div>
  );
}

export default function App() {
  const [overlay, setOverlay] = useState<Overlay>(null);
  const [activeSportName, setActiveSportName] = useState<string | null>(null);
  const [preferredTeamSport, setPreferredTeamSport] = useState<string | null>(null);
  const [replayKey, setReplayKey] = useState(0);
  const [heroReady, setHeroReady] = useState(false);

  // Live Firebase state (lazy-loaded only when configured so initial paint stays minimal)
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [emailVerified, setEmailVerified] = useState(false);
  const [profileMissing, setProfileMissing] = useState(false);
  const [authEmail, setAuthEmail] = useState('');
  const [authDisplayName, setAuthDisplayName] = useState('');
  const [authLoading, setAuthLoading] = useState(isFirebaseConfigured);
  const [activeTeam, setActiveTeam] = useState<Team | null>(null);
  const [sportsConfigs, setSportsConfigs] = useState<SportConfig[]>(() =>
    SPORTS_LIST.map((s) => ({
      id: s.id,
      name: s.name,
      group: s.group,
      minSize: s.defaultMinSize,
      maxSize: s.defaultMaxSize,
      enabled: true,
    })),
  );
  const [sportsLive, setSportsLive] = useState(false);
  const [eventSettings, setEventSettings] = useState<EventSettings>(DEFAULT_EVENT_SETTINGS);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [whatsappUrl, setWhatsappUrl] = useState('');

  useEffect(() => {
    if (!isFirebaseConfigured) return;
    let active = true;
    const unsubs: Array<() => void> = [];

    import('./services/legendService').then((svc) => {
      if (!active) return;
      unsubs.push(
        svc.subscribeAuthAndProfile(
          ({
            profile: nextProfile,
            emailVerified: nextVerified,
            profileMissing: nextMissing,
            authEmail: nextEmail,
            authDisplayName: nextName,
            loading,
          }) => {
            setProfile(nextProfile);
            setEmailVerified(nextVerified);
            setProfileMissing(nextMissing);
            setAuthEmail(nextEmail);
            setAuthDisplayName(nextName);
            setAuthLoading(loading);
          },
        ),
      );
      unsubs.push(
        svc.subscribeSportsConfig((configs, live) => {
          setSportsConfigs(configs);
          setSportsLive(live);
        }),
      );
      unsubs.push(svc.subscribeEventSettings(setEventSettings));
      unsubs.push(svc.subscribeAnnouncements(setAnnouncements));
    });

    return () => {
      active = false;
      unsubs.forEach((fn) => fn());
    };
  }, []);

  useEffect(() => {
    if (!isFirebaseConfigured || !profile?.activeTeamId) {
      setActiveTeam(null);
      return;
    }
    let active = true;
    let unsub: (() => void) | undefined;
    import('./services/legendService').then((svc) => {
      if (!active) return;
      unsub = svc.subscribeTeam(profile.activeTeamId, setActiveTeam);
    });
    return () => {
      active = false;
      unsub?.();
    };
  }, [profile?.activeTeamId]);

  useEffect(() => {
    if (!isFirebaseConfigured || (!profile?.activeTeamId && profile?.role !== 'admin')) {
      setWhatsappUrl('');
      return;
    }
    let active = true;
    let unsub: (() => void) | undefined;
    import('./services/legendService').then((svc) => {
      if (!active) return;
      unsub = svc.subscribeWhatsAppCommunityUrl(setWhatsappUrl);
    });
    return () => {
      active = false;
      unsub?.();
    };
  }, [profile?.activeTeamId, profile?.role]);

  const handleRevealStart = useCallback(() => {
    setHeroReady(true);
  }, []);

  // Scroll-reveal setup (once) + Hero entrance synced with opening curtain reveal
  useEffect(() => {
    const mm = gsap.matchMedia();
    mm.add('(prefers-reduced-motion: no-preference)', () => {
      gsap.utils.toArray<HTMLElement>('.reveal').forEach((element) => {
        gsap.fromTo(
          element,
          { y: 24, opacity: 0 },
          {
            y: 0,
            opacity: 1,
            duration: 0.72,
            ease: 'power2.out',
            scrollTrigger: { trigger: element, start: 'top 88%', once: true },
          },
        );
      });
    });
    return () => mm.revert();
  }, []);

  useEffect(() => {
    if (!heroReady) return;
    const mm = gsap.matchMedia();
    mm.add('(prefers-reduced-motion: no-preference)', () => {
      gsap.fromTo(
        '.hero-eyebrow, .hero-title span, .hero-bottom, .hero-date, .hero-side-note',
        { y: 26, opacity: 0 },
        { y: 0, opacity: 1, duration: 0.85, stagger: 0.08, ease: 'power3.out' },
      );
    });
    return () => mm.revert();
  }, [heroReady]);

  const open = (next: Overlay) => {
    setPreferredTeamSport(null);
    setOverlay(next);
  };
  // Preserve selected sport across register / student sign-in / team portal transitions
  const switchOverlayPreservingSport = (next: Overlay) => {
    setOverlay(next);
  };
  const close = () => {
    setOverlay(null);
    setPreferredTeamSport(null);
  };

  const selectedSportDef = activeSportName
    ? SPORTS_LIST.find((s) => s.name === activeSportName) ?? null
    : null;
  const selectedSportConfig = selectedSportDef
    ? sportsConfigs.find((c) => c.id === selectedSportDef.id)
    : undefined;

  return (
    <>
      <OpeningAnimation
        src="/assets/uba-intro.mp4"
        replayKey={replayKey}
        onRevealStart={handleRevealStart}
      />
      <Header onOpen={open} profile={profile} />
      <main className="min-h-screen bg-coal">
        <Hero onOpen={open} />
        <About onOpen={open} />
        <PrizeFeature />
        <Sports
          sportsConfigs={sportsConfigs}
          sportsLive={sportsLive}
          onSport={setActiveSportName}
        />
        <EventDetails settings={eventSettings} />
        <JoinBand onOpen={open} />
      </main>
      <Footer
        onOpen={open}
        onReplayIntro={() => {
          setHeroReady(false);
          setReplayKey((k) => k + 1);
        }}
      />

      {overlay === 'register' && (
        <Modal
          title={
            profileMissing
              ? 'Complete your profile.'
              : profile
                ? activeTeam
                  ? 'Registration confirmed.'
                  : emailVerified
                    ? 'Choose your sport & team.'
                    : 'Verify your RIT email.'
                : 'Create your account.'
          }
          eyebrow={profile || profileMissing ? 'STUDENT JOURNEY' : 'STEP 01 · REGISTRATION IS FREE'}
          onClose={close}
        >
          <Suspense fallback={<PortalLoadingFallback />}>
            <RegistrationContent
              profile={profile}
              profileMissing={profileMissing}
              authEmail={authEmail}
              authDisplayName={authDisplayName}
              emailVerified={emailVerified}
              onVerifiedChange={setEmailVerified}
              activeTeam={activeTeam}
              sports={sportsConfigs}
              announcements={announcements}
              whatsappUrl={whatsappUrl}
              authLoading={authLoading}
              initialSportName={preferredTeamSport}
              onSwitchOverlay={switchOverlayPreservingSport}
            />
          </Suspense>
        </Modal>
      )}

      {overlay === 'teams' && (
        <Modal
          title={
            profileMissing
              ? 'Complete your profile.'
              : profile
                ? activeTeam
                  ? 'Your active team.'
                  : emailVerified
                    ? 'Build or join a team.'
                    : 'Verify your RIT email.'
                : 'Sport & team setup.'
          }
          eyebrow="SPORT & TEAM"
          onClose={close}
        >
          <Suspense fallback={<PortalLoadingFallback />}>
            <TeamContent
              profile={profile}
              profileMissing={profileMissing}
              authEmail={authEmail}
              authDisplayName={authDisplayName}
              emailVerified={emailVerified}
              onVerifiedChange={setEmailVerified}
              activeTeam={activeTeam}
              sports={sportsConfigs}
              announcements={announcements}
              whatsappUrl={whatsappUrl}
              authLoading={authLoading}
              initialSportName={preferredTeamSport}
              onSwitchOverlay={switchOverlayPreservingSport}
            />
          </Suspense>
        </Modal>
      )}

      {overlay === 'student' && (
        <Modal
          title={
            profileMissing
              ? 'Complete your profile.'
              : profile
                ? activeTeam
                  ? 'Your registration & team.'
                  : emailVerified
                    ? 'Student dashboard.'
                    : 'Verify your RIT email.'
                : 'Student sign-in.'
          }
          eyebrow="STUDENT PORTAL"
          onClose={close}
        >
          <Suspense fallback={<PortalLoadingFallback />}>
            <StudentContent
              profile={profile}
              profileMissing={profileMissing}
              authEmail={authEmail}
              authDisplayName={authDisplayName}
              emailVerified={emailVerified}
              onVerifiedChange={setEmailVerified}
              activeTeam={activeTeam}
              sports={sportsConfigs}
              announcements={announcements}
              whatsappUrl={whatsappUrl}
              authLoading={authLoading}
              initialSportName={preferredTeamSport}
              onSwitchOverlay={switchOverlayPreservingSport}
            />
          </Suspense>
        </Modal>
      )}

      {overlay === 'admin' && (
        <Modal title="The club control room." eyebrow="UBA CLUB / ADMIN" onClose={close} wide>
          <Suspense fallback={<PortalLoadingFallback />}>
            <AdminContent
              profile={profile}
              profileMissing={profileMissing}
              authEmail={authEmail}
              sports={sportsConfigs}
              sportsLive={sportsLive}
              eventSettings={eventSettings}
              announcements={announcements}
              whatsappUrl={whatsappUrl}
            />
          </Suspense>
        </Modal>
      )}

      {selectedSportDef && (
        <Modal
          title={selectedSportDef.name}
          eyebrow="PROVISIONAL SPORT"
          onClose={() => setActiveSportName(null)}
        >
          <Suspense fallback={<PortalLoadingFallback />}>
            <SportDetailModalContent
              sport={selectedSportDef}
              config={selectedSportConfig}
              onExploreTeams={(sportName) => {
                setActiveSportName(null);
                setPreferredTeamSport(sportName || null);
                setOverlay('teams');
              }}
            />
          </Suspense>
        </Modal>
      )}
    </>
  );
}
