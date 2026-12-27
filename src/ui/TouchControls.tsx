import { useRef, useState } from 'react';
import type { Game } from '../game/game';
import type { ControlMode } from '../game/input';

interface Props {
  game: Game;
  mode: ControlMode;
  onPause: () => void;
}

function HoldButton({
  onHold,
  className,
  children
}: {
  onHold: (v: number) => void;
  className: string;
  children: React.ReactNode;
}) {
  const [active, setActive] = useState(false);
  return (
    <button
      className={`touch-btn ${className} ${active ? 'active' : ''}`}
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

export default function TouchControls({ game, mode }: Props) {
  const padRef = useRef<HTMLDivElement>(null);
  const [knob, setKnob] = useState(0);

  const applyPad = (clientX: number) => {
    const el = padRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const center = rect.left + rect.width / 2;
    const half = rect.width / 2;
    let v = (clientX - center) / half;
    v = Math.max(-1, Math.min(1, v));
    if (Math.abs(v) < 0.06) v = 0;
    setKnob(v);
    game.input.setTouchSteer(v);
  };

  return (
    <div className="touch-controls">
      <div className="touch-left">
        {mode === 'buttons' && (
          <div className="steer-buttons">
            <HoldButton className="steer" onHold={(v) => game.input.setTouchSteer(-v)}>
              ◀
            </HoldButton>
            <HoldButton className="steer" onHold={(v) => game.input.setTouchSteer(v)}>
              ▶
            </HoldButton>
          </div>
        )}

        {mode === 'wheel' && (
          <div
            className="steer-pad"
            ref={padRef}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              applyPad(e.clientX);
            }}
            onPointerMove={(e) => {
              if (e.buttons > 0 || e.pointerType === 'touch') applyPad(e.clientX);
            }}
            onPointerUp={() => {
              setKnob(0);
              game.input.setTouchSteer(0);
            }}
            onPointerCancel={() => {
              setKnob(0);
              game.input.setTouchSteer(0);
            }}
          >
            <div className="steer-pad-track" />
            <div className="steer-pad-knob" style={{ left: `${50 + knob * 42}%` }} />
          </div>
        )}

        {mode === 'tilt' && (
          <button className="tilt-cal" onClick={() => game.input.recalibrateTilt()}>
            CENTRE TILT
          </button>
        )}
      </div>

      <div className="touch-right">
        <HoldButton className="brake" onHold={(v) => game.input.setBrake(v)}>
          BRAKE
        </HoldButton>
        <HoldButton className="throttle" onHold={(v) => game.input.setThrottle(v)}>
          GAS
        </HoldButton>
      </div>
    </div>
  );
}
