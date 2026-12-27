import { useEffect, useRef, useState } from 'react';
import { Game, type QualityPreset, type RaceResult } from './game/game';
import type { ControlMode } from './game/input';
import Menu from './ui/Menu';
import Hud from './ui/Hud';
import TouchControls from './ui/TouchControls';
import Results from './ui/Results';

type Screen = 'loading' | 'menu' | 'race' | 'results';

interface Settings {
  preset: QualityPreset;
  controlMode: ControlMode;
  sound: boolean;
  camera: 'chase' | 'hood';
  timeOfDay: 'day' | 'dusk';
}

const DEFAULTS: Settings = { preset: 'auto', controlMode: 'buttons', sound: true, camera: 'chase', timeOfDay: 'day' };

function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem('velocityx.settings');
    if (raw) return { ...DEFAULTS, ...JSON.parse(raw) };
  } catch {
    // ignore corrupt storage
  }
  return { ...DEFAULTS };
}

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gameRef = useRef<Game | null>(null);
  const [view, setView] = useState<Screen>('loading');
  const [settings, setSettings] = useState<Settings>(loadSettings);
  const [paused, setPaused] = useState(false);
  const [results, setResults] = useState<RaceResult[]>([]);
  const [backend, setBackend] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let disposed = false;
    const game = new Game(canvasRef.current!);
    gameRef.current = game;
    game
      .init(settings.preset)
      .then(() => {
        if (disposed) return;
        setBackend(`${game.backend} · ${game.telemetry().preset}`);
        game.setControlMode(settings.controlMode);
        game.audio.setEnabled(settings.sound);
        game.cameraMode = settings.camera;
        game.setTimeOfDay(settings.timeOfDay);
        (window as unknown as { __vx: Game }).__vx = game;
        game.onAutoPause = () => setPaused(true);
        game.onFinish = (res) => {
          setResults(res);
          setView('results');
        };
        setView('menu');
      })
      .catch((err: unknown) => {
        console.error(err);
        setError(err instanceof Error ? err.message : String(err));
      });
    return () => {
      disposed = true;
      game.dispose();
      gameRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem('velocityx.settings', JSON.stringify(settings));
    } catch {
      // storage may be unavailable in private mode
    }
    const game = gameRef.current;
    if (!game) return;
    game.setPreset(settings.preset);
    game.setControlMode(settings.controlMode);
    game.audio.setEnabled(settings.sound);
    game.cameraMode = settings.camera;
    game.setMirrorEnabled(settings.preset !== 'low');
    game.setTimeOfDay(settings.timeOfDay);
  }, [settings]);

  const startRace = async () => {
    const game = gameRef.current;
    if (!game) return;
    await game.audio.start();
    game.audio.setEnabled(settings.sound);
    game.setPaused(false);
    setPaused(false);
    game.startRace();
    setView('race');
    requestFullscreen();
  };

  const quitToMenu = () => {
    const game = gameRef.current;
    game?.backToMenu();
    game?.setPaused(false);
    setPaused(false);
    setView('menu');
  };

  const togglePause = (next: boolean) => {
    const game = gameRef.current;
    if (!game) return;
    setPaused(next);
    game.setPaused(next);
  };

  const requestFullscreen = () => {
    const el = document.documentElement;
    const anyEl = el as HTMLElement & { webkitRequestFullscreen?: () => Promise<void> };
    try {
      if (el.requestFullscreen) void el.requestFullscreen({ navigationUI: 'hide' });
      else if (anyEl.webkitRequestFullscreen) void anyEl.webkitRequestFullscreen();
    } catch {
      // fullscreen may be blocked; the game still runs
    }
    const orientation = window.screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> };
    if (orientation && typeof orientation.lock === 'function') {
      orientation.lock('landscape').catch(() => undefined);
    }
  };

  return (
    <div className="app">
      <canvas ref={canvasRef} className="game-canvas" />

      {error && (
        <div className="fatal">
          <h1>VELOCITY X</h1>
          <p>This device could not start the 3D engine.</p>
          <pre>{error}</pre>
        </div>
      )}

      {view === 'loading' && !error && (
        <div className="loader">
          <div className="loader-mark">VX</div>
          <div className="loader-text">BUILDING CIRCUIT…</div>
          <div className="loader-bar">
            <span />
          </div>
        </div>
      )}

      {view === 'menu' && (
        <Menu
          settings={settings}
          onChange={setSettings}
          onStart={startRace}
          backend={backend}
        />
      )}

      {view === 'race' && gameRef.current && (
        <>
          <Hud game={gameRef.current} onPause={() => togglePause(true)} mirror={settings.preset !== 'low'} />
          <TouchControls
            game={gameRef.current}
            onPause={() => togglePause(true)}
            soundOn={settings.sound}
            onToggleAudio={() => setSettings((s) => ({ ...s, sound: !s.sound }))}
          />
          {paused && (
            <div className="overlay">
              <div className="panel">
                <h2>PAUSED</h2>
                <button className="btn primary" onClick={() => togglePause(false)}>
                  RESUME
                </button>
                <button
                  className="btn"
                  onClick={() => {
                    const game = gameRef.current;
                    game?.restartRace();
                    togglePause(false);
                  }}
                >
                  RESTART RACE
                </button>
                <button className="btn ghost" onClick={quitToMenu}>
                  QUIT TO MENU
                </button>
                <div className="hint">
                  C camera · P pause · R restart
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {view === 'results' && (
        <Results results={results} onRestart={startRace} onMenu={quitToMenu} />
      )}
    </div>
  );
}
