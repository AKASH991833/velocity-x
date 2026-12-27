import { useEffect, useMemo, useRef } from 'react';
import type { Game } from '../game/game';
import { formatTime } from '../game/race';

interface Props {
  game: Game;
  onPause: () => void;
}

const ARC_LENGTH = 2 * Math.PI * 46;

export default function Hud({ game, onPause }: Props) {
  const speedRef = useRef<HTMLDivElement>(null);
  const gearRef = useRef<HTMLDivElement>(null);
  const arcRef = useRef<SVGCircleElement>(null);
  const lapRef = useRef<HTMLDivElement>(null);
  const posRef = useRef<HTMLDivElement>(null);
  const timeRef = useRef<HTMLDivElement>(null);
  const bestRef = useRef<HTMLDivElement>(null);
  const lastRef = useRef<HTMLDivElement>(null);
  const countdownRef = useRef<HTMLDivElement>(null);
  const warnRef = useRef<HTMLDivElement>(null);
  const fpsRef = useRef<HTMLDivElement>(null);
  const minimapRef = useRef<HTMLCanvasElement>(null);
  const throttleRef = useRef<HTMLDivElement>(null);
  const brakeRef = useRef<HTMLDivElement>(null);

  const bounds = useMemo(() => {
    const pts = game.trackPoints;
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (const p of pts) {
      minX = Math.min(minX, p.x);
      maxX = Math.max(maxX, p.x);
      minZ = Math.min(minZ, p.z);
      maxZ = Math.max(maxZ, p.z);
    }
    return { minX, maxX, minZ, maxZ, pts };
  }, [game]);

  useEffect(() => {
    let raf = 0;
    let last = 0;
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      if (now - last < 33) return;
      last = now;
      const t = game.telemetry();

      if (speedRef.current) speedRef.current.textContent = String(Math.round(t.speedKmh));
      if (gearRef.current) gearRef.current.textContent = t.gear;
      if (lapRef.current) lapRef.current.textContent = `LAP ${Math.min(t.lap, t.totalLaps)}/${t.totalLaps}`;
      if (posRef.current) posRef.current.textContent = `P${t.position}/${t.totalCars}`;
      if (timeRef.current) timeRef.current.textContent = formatTime(t.lapTime);
      if (bestRef.current) bestRef.current.textContent = formatTime(t.bestLap);
      if (lastRef.current) lastRef.current.textContent = formatTime(t.lastLap);
      if (fpsRef.current) fpsRef.current.textContent = `${Math.round(t.fps)} FPS · ${t.backend} · ${t.preset.toUpperCase()}`;

      const frac = Math.min(1, Math.max(0, (t.rpm - 950) / (7600 - 950)));
      if (arcRef.current) {
        arcRef.current.style.strokeDasharray = `${frac * ARC_LENGTH} ${ARC_LENGTH}`;
        arcRef.current.style.stroke = frac > 0.92 ? '#ff3b30' : frac > 0.78 ? '#ffb02e' : '#e8f2ff';
      }
      if (throttleRef.current) throttleRef.current.style.height = `${Math.round(t.throttle * 100)}%`;
      if (brakeRef.current) brakeRef.current.style.height = `${Math.round(t.brake * 100)}%`;

      if (countdownRef.current) {
        if (t.phase === 'countdown') {
          countdownRef.current.style.display = 'flex';
          const c = t.countdown;
          countdownRef.current.textContent = c > 0 ? String(c) : 'GO';
          countdownRef.current.classList.toggle('go', c <= 0);
        } else if (t.phase === 'racing' && t.raceTime < 1.2) {
          countdownRef.current.style.display = 'flex';
          countdownRef.current.textContent = 'GO';
          countdownRef.current.classList.add('go');
        } else {
          countdownRef.current.style.display = 'none';
        }
      }
      if (warnRef.current) {
        warnRef.current.style.opacity = t.offTrack && t.speedKmh > 12 ? '1' : '0';
      }

      const canvas = minimapRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const w = canvas.width;
          const h = canvas.height;
          ctx.clearRect(0, 0, w, h);
          const pad = 10;
          const spanX = bounds.maxX - bounds.minX;
          const spanZ = bounds.maxZ - bounds.minZ;
          const scale = Math.min((w - pad * 2) / spanX, (h - pad * 2) / spanZ);
          const ox = pad + (w - pad * 2 - spanX * scale) / 2;
          const oy = pad + (h - pad * 2 - spanZ * scale) / 2;
          const toX = (x: number) => ox + (x - bounds.minX) * scale;
          const toY = (z: number) => h - (oy + (z - bounds.minZ) * scale);

          ctx.beginPath();
          bounds.pts.forEach((p, i) => {
            const x = toX(p.x);
            const y = toY(p.z);
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          });
          ctx.closePath();
          ctx.strokeStyle = 'rgba(255,255,255,0.55)';
          ctx.lineWidth = 3;
          ctx.stroke();
          ctx.strokeStyle = 'rgba(0,0,0,0.5)';
          ctx.lineWidth = 1;
          ctx.stroke();

          for (const car of t.cars) {
            const x = toX(car.x);
            const y = toY(car.z);
            ctx.beginPath();
            ctx.arc(x, y, car.isPlayer ? 5 : 4, 0, Math.PI * 2);
            ctx.fillStyle = car.color;
            ctx.fill();
            ctx.lineWidth = car.isPlayer ? 2 : 1;
            ctx.strokeStyle = car.isPlayer ? '#ffffff' : 'rgba(0,0,0,0.6)';
            ctx.stroke();
          }
        }
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [game, bounds]);

  return (
    <div className="hud">
      <div className="hud-top-left">
        <div className="hud-lap" ref={lapRef}>
          LAP 1/3
        </div>
        <div className="hud-pos" ref={posRef}>
          P1/4
        </div>
      </div>

      <div className="hud-top-center">
        <div className="hud-time" ref={timeRef}>
          00:00.000
        </div>
        <div className="hud-time-label">CURRENT LAP</div>
      </div>

      <div className="hud-top-right">
        <button className="icon-btn" onClick={onPause} aria-label="Pause">
          ❚❚
        </button>
        <div className="hud-best">
          <span>BEST</span>
          <strong ref={bestRef}>--:--.---</strong>
        </div>
        <div className="hud-best last">
          <span>LAST</span>
          <strong ref={lastRef}>--:--.---</strong>
        </div>
      </div>

      <div className="hud-bottom-left">
        <div className="pedals">
          <div className="pedal">
            <div className="pedal-fill throttle" ref={throttleRef} />
          </div>
          <div className="pedal">
            <div className="pedal-fill brake" ref={brakeRef} />
          </div>
        </div>
        <div className="tach">
          <svg viewBox="0 0 100 100" className="tach-svg">
            <circle cx="50" cy="50" r="46" className="tach-bg" />
            <circle
              cx="50"
              cy="50"
              r="46"
              className="tach-fill"
              ref={arcRef}
              transform="rotate(-220 50 50)"
            />
          </svg>
          <div className="tach-inner">
            <div className="speed" ref={speedRef}>
              0
            </div>
            <div className="speed-unit">KM/H</div>
          </div>
        </div>
        <div className="gear" ref={gearRef}>
          1
        </div>
      </div>

      <div className="hud-bottom-right">
        <canvas ref={minimapRef} width={150} height={150} className="minimap" />
      </div>

      <div className="hud-warn" ref={warnRef}>
        OFF TRACK
      </div>
      <div className="hud-fps" ref={fpsRef} />
      <div className="hud-countdown" ref={countdownRef}>
        3
      </div>
    </div>
  );
}
