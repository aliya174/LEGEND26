import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowRight, Volume2, VolumeX } from 'lucide-react';

const INTRO_SESSION_KEY = 'legend26_intro_seen_v1';

type IntroStage = 'video' | 'title' | 'revealing' | 'done';

interface OpeningAnimationProps {
  src?: string;
  replayKey?: number;
  onRevealStart?: () => void;
}

function shouldSkipInitially(replayKey: number): boolean {
  if (replayKey > 0) return false;
  try {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      return true;
    }
    return window.sessionStorage.getItem(INTRO_SESSION_KEY) === '1';
  } catch {
    return false;
  }
}

export function OpeningAnimation({
  src = '/assets/uba-intro.mp4',
  replayKey = 0,
  onRevealStart,
}: OpeningAnimationProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const revealFiredRef = useRef(false);

  const [stage, setStage] = useState<IntroStage>(() =>
    shouldSkipInitially(replayKey) ? 'done' : 'video',
  );
  const [videoReady, setVideoReady] = useState(false);
  const [muted, setMuted] = useState(true);
  const [progress, setProgress] = useState(0);

  const fireReveal = useCallback(() => {
    if (revealFiredRef.current) return;
    revealFiredRef.current = true;
    try {
      window.sessionStorage.setItem(INTRO_SESSION_KEY, '1');
    } catch {
      // Ignore storage failures in private contexts
    }
    onRevealStart?.();
  }, [onRevealStart]);

  const enterTitleThenHome = useCallback(
    (immediateSkip = false) => {
      if (immediateSkip) {
        videoRef.current?.pause();
        setStage('revealing');
        fireReveal();
        return;
      }
      setStage((current) => (current === 'video' ? 'title' : current));
    },
    [fireReveal],
  );

  // Trigger reveal immediately when intro is skipped on mount
  useEffect(() => {
    if (stage === 'done') {
      fireReveal();
    }
  }, [stage, fireReveal]);

  // Handle manual replay trigger
  useEffect(() => {
    if (replayKey === 0) return;
    revealFiredRef.current = false;
    setVideoReady(false);
    setProgress(0);
    setMuted(true);
    setStage('video');
  }, [replayKey]);

  // Lock body scroll while the opening experience is active
  useEffect(() => {
    if (stage === 'done') {
      document.body.classList.remove('intro-active');
      return;
    }
    document.body.classList.add('intro-active');
    return () => document.body.classList.remove('intro-active');
  }, [stage]);

  // Ensure muted autoplay begins promptly; fallback cleanly if video stalls
  useEffect(() => {
    if (stage !== 'video') return;
    const video = videoRef.current;
    if (!video) return;

    video.currentTime = 0;
    const playPromise = video.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {
        // If playback is blocked even muted, advance cleanly to the title reveal
        enterTitleThenHome(false);
      });
    }

    const stallFallback = window.setTimeout(() => {
      if (video.currentTime < 0.08) {
        enterTitleThenHome(false);
      }
    }, 4500);

    return () => window.clearTimeout(stallFallback);
  }, [stage, replayKey, enterTitleThenHome]);

  // Stage 3 -> Stage 4: brief LEGEND'26 title reveal, then smooth dissolve to homepage
  useEffect(() => {
    if (stage !== 'title') return;
    const titleTimer = window.setTimeout(() => {
      setStage('revealing');
      fireReveal();
    }, 1350);
    return () => window.clearTimeout(titleTimer);
  }, [stage, fireReveal]);

  // Unmount after curtain dissolve finishes
  useEffect(() => {
    if (stage !== 'revealing') return;
    const doneTimer = window.setTimeout(() => {
      setStage('done');
    }, 700);
    return () => window.clearTimeout(doneTimer);
  }, [stage]);

  const toggleSound = () => {
    const video = videoRef.current;
    if (!video) return;
    const nextMuted = !muted;
    video.muted = nextMuted;
    setMuted(nextMuted);
    if (!nextMuted && video.paused) {
      video.play().catch(() => undefined);
    }
  };

  if (stage === 'done') return null;

  return (
    <div
      className={`opening-experience opening-experience--${stage}`}
      role="dialog"
      aria-modal="true"
      aria-label="UBA Club presents LEGEND'26 opening sequence"
    >
      <div className="opening-ambient" aria-hidden="true" />

      {/* Pre-frame visible until first video frame decodes so there is never a blank flash */}
      <div className={`opening-preframe ${videoReady || stage !== 'video' ? 'is-hidden' : ''}`} aria-hidden="true">
        <img src="/assets/uba-logo.webp" alt="" width={64} height={64} />
        <span>UBA CLUB PRESENTS</span>
      </div>

      {/* Stage 2: Official golden UBA logo reveal MP4 (720x1280 preserved without distortion) */}
      <div className={`opening-video-stage ${stage === 'video' && videoReady ? 'is-visible' : ''}`}>
        <div className="opening-video-frame">
          <video
            ref={videoRef}
            src={src}
            autoPlay
            muted={muted}
            playsInline
            preload="auto"
            onLoadedData={() => setVideoReady(true)}
            onPlaying={() => setVideoReady(true)}
            onTimeUpdate={() => {
              const video = videoRef.current;
              if (video && video.duration > 0) {
                setProgress(Math.min(100, (video.currentTime / video.duration) * 100));
              }
            }}
            onEnded={() => enterTitleThenHome(false)}
            onError={() => enterTitleThenHome(false)}
          />
          <div className="opening-video-vignette" aria-hidden="true" />
        </div>
      </div>

      {/* Stage 3: Elegant LEGEND'26 title card transition */}
      <div className={`opening-title-card ${stage === 'title' || stage === 'revealing' ? 'is-visible' : ''}`}>
        <div className="opening-title-logos">
          <img
            src="/assets/uba-logo.webp"
            alt="UBA Club"
            className="opening-title-uba"
            width={52}
            height={52}
          />
          <span className="opening-title-sep" aria-hidden="true" />
          <span className="opening-title-rit">
            <img
              src="/assets/rit-logo.jpg"
              alt="Rajalakshmi Institute of Technology"
              width={132}
              height={36}
            />
          </span>
        </div>
        <span className="opening-title-kicker">UBA CLUB · RIT CHENNAI PRESENTS</span>
        <div className="opening-title-wordmark">
          LEGEND<span>'</span><em>26</em>
        </div>
        <div className="opening-title-rule" aria-hidden="true" />
        <span className="opening-title-sub">RIT COLLEGE-LEVEL SPORTS FESTIVAL</span>
      </div>

      {/* Controls */}
      <div className="opening-controls">
        {stage === 'video' && (
          <button
            type="button"
            className="opening-btn opening-btn--icon"
            onClick={toggleSound}
            aria-label={muted ? 'Enable intro sound' : 'Mute intro sound'}
          >
            {muted ? <VolumeX size={14} /> : <Volume2 size={14} />}
            <span>{muted ? 'Sound off' : 'Sound on'}</span>
          </button>
        )}
        <button
          type="button"
          className="opening-btn"
          onClick={() => enterTitleThenHome(true)}
        >
          <span>Skip intro</span>
          <ArrowRight size={13} />
        </button>
      </div>

      {stage === 'video' && (
        <div className="opening-progress" aria-hidden="true">
          <i style={{ width: `${progress}%` }} />
        </div>
      )}
    </div>
  );
}
