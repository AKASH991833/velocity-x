import { useEffect, useMemo, useRef } from 'react';
import type { Game } from '../game/game';
import { formatTime } from '../game/race';

interface Props {
  game: Game;
  onPause: () => void;
  mirror: boolean;
}

const ARC_LENGTH = 2 * Math.PI * 52;
const ARC_SWEEP = 0.62; // fraction of the circle used by the tachometer

export default function Hud({ game, onPause, mirror }: Props) {
  const speedRef = useRef<HTMLDivElement>(null);
  const gearRef = useRef<HTMLDivElement>(null);
  const arcRef = useRef<SVGCircleElement>(null);
  const lapRef = useRef<HTMLSpanElement>(null);
  const posRef = useRef<HTMLSpanElement>(null);
  const raceTimeRef = useRef<HTMLDivElement>(null);
  const curLapRef = useRef<HTMLDivElement>(null);
  const bestLapRef = useRef<HTMLDivElement>(null);
  const countdownRef = useRef<HTMLDivElement>(null);
  const warnRef = useRef<HTMLDivElement>(null);
  const fpsRef = useRef<HTMLDivElement>(null);
  const minimapRef = useRef<HTMLCanvasElement>(null);
  const tableRef = useRef<HTMLDivElement>(null);
  const rpmShiftRef = useRef<HTMLDivElement>(null);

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
    let lastTable = '';
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      if (now - last < 33) return;
      last = now;
      const t = game.telemetry();

      if (speedRef.current) speedRef.current.textContent = String(Math.round(t.speedKmh));
      if (gearRef.current) gearRef.current.textContent = t.gear;
      if (lapRef.current) lapRef.current.textContent = `${Math.min(t.lap, t.totalLaps)}/${t.totalLaps}`;
      if (posRef.current) posRef.current.textContent = `${t.position}/${t.totalCars}`;
      if (raceTimeRef.current) raceTimeRef.current.textContent = formatTime(t.raceTime);
      if (curLapRef.current) curLapRef.current.textContent = formatTime(t.lapTime);
      if (bestLapRef.current) bestLapRef.current.textContent = formatTime(t.bestLap);
      if (fpsRef.current) fpsRef.current.textContent = `${Math.round(t.fps)} FPS · ${t.backend}`;

      const frac = Math.min(1, Math.max(0, (t.rpm - 950) / (7600 - 950)));
      if (arcRef.current) {
        arcRef.current.style.strokeDasharray = `${frac * ARC_LENGTH * ARC_SWEEP} ${ARC_LENGTH}`;
        arcRef.current.style.stroke = frac > 0.93 ? '#ff3b30' : frac > 0.8 ? '#ffb02e' : '#f2f7ff';
      }
      if (rpmShiftRef.current) rpmShiftRef.current.style.opacity = frac > 0.93 ? '1' : '0';

      const tableHtml = t.standings
        .map(
          (row) =>
            `<div class="pos-row${row.isPlayer ? ' me' : ''}"><span class="p">${row.position}</span><span class="n">${row.name}</span><span class="g">${row.gap}</span></div>`
        )
        .join('');
      if (tableRef.current && tableHtml !== lastTable) {
        tableRef.current.innerHTML = tableHtml;
        lastTable = tableHtml;
      }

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
          const pad = 12;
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
          ctx.strokeStyle = 'rgba(255,255,255,0.75)';
          ctx.lineWidth = 3;
          ctx.stroke();
          for (const car of t.cars) {
            const x = toX(car.x);
            const y = toY(car.z);
            ctx.beginPath();
            ctx.arc(x, y, car.isPlayer ? 5.5 : 4, 0, Math.PI * 2);
            ctx.fillStyle = car.color;
            ctx.fill();
            ctx.lineWidth = car.isPlayer ? 2 : 1;
            ctx.strokeStyle = car.isPlayer ? '#ffffff' : 'rgba(0,0,0,0.55)';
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
      <div className="pos-panel">
        <div className="pos-head">
          <div>
            <span className="lbl">POSITION</span>
            <span className="big" ref={posRef}>
              1/4
            </span>
          </div>
          <div className="lap-block">
            <span className="lbl">LAP</span>
            <span className="big" ref={lapRef}>
              1/3
            </span>
          </div>
        </div>
        <div className="pos-table" ref={tableRef} />
      </div>

      <div className="mirror-frame" style={{ display: mirror ? 'block' : 'none' }}>
        <span className="mirror-label">MIRROR</span>
      </div>

      <div className="time-block">
        <div className="time-row">
          <span className="lbl">RACE TIME</span>
          <div className="val" ref={raceTimeRef}>
            00:00.000
          </div>
        </div>
        <div className="time-row">
          <span className="lbl">CURRENT LAP</span>
          <div className="val small" ref={curLapRef}>
            00:00.000
          </div>
        </div>
        <div className="time-row">
          <span className="lbl">BEST LAP</span>
          <div className="val small" ref={bestLapRef}>
            --:--.---
          </div>
        </div>
        <canvas ref={minimapRef} width={150} height={150} className="minimap" />
      </div>

      <div className="speedo">
        <svg viewBox="0 0 120 120" className="speedo-arc">
          <circle cx="60" cy="60" r="52" className="speedo-bg" />
          <circle cx="60" cy="60" r="52" className="speedo-fill" ref={arcRef} transform="rotate(150 60 60)" />
        </svg>
        <div className="speedo-inner">
          <div className="speed-num" ref={speedRef}>
            0
          </div>
          <div className="speed-unit">km/h</div>
        </div>
        <div className="gear-box">
          <div className="gear-num" ref={gearRef}>
            N
          </div>
          <div className="gear-unit">GEAR</div>
        </div>
        <div className="shift-light" ref={rpmShiftRef} />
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
