import { useEffect, useRef, useState } from 'react';
import type { Game } from '../game/game';

interface Props {
  game: Game;
  onPause: () => void;
  onToggleAudio: () => void;
  soundOn: boolean;
}

function HoldButton({
  onHold,
  className,
  children,
  ariaLabel
}: {
  onHold: (v: number) => void;
  className: string;
  children: React.ReactNode;
  ariaLabel?: string;
}) {
  const [active, setActive] = useState(false);
  return (
    <button
      aria-label={ariaLabel}
      className={`${className} ${active ? 'active' : ''}`}
      onPointerDown={(e) => {
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        setActive(true);
        onHold(1);
      }}
      onPointerUp={() => {
        setActive(false);
        onHold(0);
      }}
      onPointerCancel={() => {
        setActive(false);
        onHold(0);
      }}
      onPointerLeave={() => {
        setActive(false);
        onHold(0);
      }}
      onContextMenu={(e) => e.preventDefault()}
    >
      {children}
    </button>
  );
}

export default function TouchControls({ game, onPause, onToggleAudio, soundOn }: Props) {
  const wheelRef = useRef<SVGGElement>(null);
  const nosRef = useRef<HTMLDivElement>(null);
  const [steer, setSteer] = useState(0);
  const [nos, setNos] = useState(1);

  // Mirror the input state into the on-screen wheel and the nitrous gauge.
  useEffect(() => {
    let raf = 0;
    let last = 0;
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      if (now - last < 50) return;
      last = now;
      const t = game.telemetry();
      const wheelAngle = game.input.steer * 120;
      if (wheelRef.current) wheelRef.current.style.transform = `rotate(${wheelAngle}deg)`;
      setSteer(game.input.steer);
      setNos(t.nos);
      if (nosRef.current) {
        nosRef.current.style.setProperty('--charge', `${Math.round(t.nos * 100)}%`);
        nosRef.current.classList.toggle('firing', t.nosActive);
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [game]);

  return (
    <div className="cockpit">
      <div className="cockpit-left">
        <HoldButton
          className="nos-btn"
          ariaLabel="Nitrous"
          onHold={(v) => game.input.setNos(v)}
        >
          <div className="nos-ring" ref={nosRef} style={{ ['--charge' as string]: `${Math.round(nos * 100)}%` }}>
            <span>NOS</span>
          </div>
        </HoldButton>

        <div className="wheel-cluster">
          <HoldButton
            className="paddle paddle-left"
            ariaLabel="Steer left"
            onHold={(v) => game.input.setTouchSteer(-v)}
          >
            ◀
          </HoldButton>
          <div className="wheel">
            <svg viewBox="0 0 120 120">
              <circle cx="60" cy="60" r="52" className="wheel-rim" />
              <circle cx="60" cy="60" r="44" className="wheel-inner" />
              <g ref={wheelRef} className="wheel-spokes">
                <path d="M52 30 h16 l4 22 h-24 z" />
                <path d="M26 62 h26 l-4 14 h-20 z" />
                <path d="M68 62 h26 l-2 14 h-20 z" />
                <path d="M54 76 h12 v14 h-12 z" />
                <circle cx="60" cy="60" r="13" className="wheel-hub" />
                <circle cx="60" cy="60" r="5" className="wheel-hub-dot" />
              </g>
              <circle cx="60" cy="9" r="3" className="wheel-marker" />
            </svg>
            <div className="steer-meter">
              <span style={{ width: `${Math.abs(steer) * 50}%`, left: steer < 0 ? 'auto' : '50%', right: steer < 0 ? '50%' : 'auto' }} />
            </div>
          </div>
          <HoldButton
            className="paddle paddle-right"
            ariaLabel="Steer right"
            onHold={(v) => game.input.setTouchSteer(v)}
          >
            ▶
          </HoldButton>
        </div>
      </div>

      <div className="side-toggles">
        <button className="round-toggle" aria-label="Camera" onClick={() => game.toggleCamera()}>
          <svg viewBox="0 0 24 24">
            <path d="M4 7h3l2-2h6l2 2h3v12H4z" />
            <circle cx="12" cy="13" r="4" />
          </svg>
        </button>
        <button className={`round-toggle ${soundOn ? '' : 'off'}`} aria-label="Sound" onClick={onToggleAudio}>
          <svg viewBox="0 0 24 24">
            <path d="M4 9h4l5-4v14l-5-4H4z" />
            {soundOn && <path d="M17 8a6 6 0 0 1 0 8" />}
          </svg>
        </button>
        <button className="round-toggle" aria-label="Pause" onClick={onPause}>
          <svg viewBox="0 0 24 24">
            <rect x="7" y="6" width="4" height="12" />
            <rect x="14" y="6" width="4" height="12" />
          </svg>
        </button>
      </div>

      <div className="pedals">
        <HoldButton className="pedal pedal-brake" ariaLabel="Brake" onHold={(v) => game.input.setBrake(v)}>
          <svg viewBox="0 0 60 90">
            <path d="M14 8h32l6 70H8z" />
          </svg>
          <span>BRAKE</span>
        </HoldButton>
        <HoldButton className="pedal pedal-gas" ariaLabel="Throttle" onHold={(v) => game.input.setThrottle(v)}>
          <svg viewBox="0 0 60 110">
            <rect x="12" y="6" width="36" height="96" rx="6" />
            <line x1="18" y1="26" x2="42" y2="26" />
            <line x1="18" y1="46" x2="42" y2="46" />
            <line x1="18" y1="66" x2="42" y2="66" />
            <line x1="18" y1="86" x2="42" y2="86" />
          </svg>
          <span>GAS</span>
        </HoldButton>
      </div>
    </div>
  );
}
