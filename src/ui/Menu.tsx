import { useState } from 'react';
import type { QualityPreset } from '../game/game';
import type { ControlMode } from '../game/input';

interface Props {
  settings: {
    preset: QualityPreset;
    controlMode: ControlMode;
    sound: boolean;
    camera: 'chase' | 'hood';
    timeOfDay: 'day' | 'dusk';
  };
  onChange: (s: Props['settings']) => void;
  onStart: () => void;
  backend: string;
}

export default function Menu({ settings, onChange, onStart, backend }: Props) {
  const [showSettings, setShowSettings] = useState(false);
  const [showControls, setShowControls] = useState(false);

  return (
    <div className="menu">
      <div className="menu-vignette" />
      <div className="menu-top">
        <div className="brand">
          <span className="brand-mark">VX</span>
          <span className="brand-sub">GT CIRCUIT</span>
        </div>
        <div className="menu-status">{backend}</div>
      </div>

      <div className="menu-main">
        <h1 className="title">
          VELOCITY<span>X</span>
        </h1>
        <p className="tagline">3D racing simulator · real vehicle physics</p>

        {!showSettings && !showControls && (
          <div className="menu-buttons">
            <button className="btn primary big" onClick={onStart}>
              RACE
            </button>
            <button className="btn" onClick={() => setShowSettings(true)}>
              SETTINGS
            </button>
            <button className="btn" onClick={() => setShowControls(true)}>
              CONTROLS
            </button>
          </div>
        )}

        {showSettings && (
          <div className="panel settings">
            <h2>SETTINGS</h2>
            <div className="setting-row">
              <label>GRAPHICS</label>
              <div className="segmented">
                {(['auto', 'low', 'medium', 'high'] as QualityPreset[]).map((p) => (
                  <button
                    key={p}
                    className={settings.preset === p ? 'active' : ''}
                    onClick={() => onChange({ ...settings, preset: p })}
                  >
                    {p.toUpperCase()}
                  </button>
                ))}
              </div>
            </div>
            <div className="setting-row">
              <label>STEERING</label>
              <div className="segmented">
                {(['buttons', 'wheel', 'tilt'] as ControlMode[]).map((m) => (
                  <button
                    key={m}
                    className={settings.controlMode === m ? 'active' : ''}
                    onClick={() => onChange({ ...settings, controlMode: m })}
                  >
                    {m.toUpperCase()}
                  </button>
                ))}
              </div>
            </div>
            <div className="setting-row">
              <label>CAMERA</label>
              <div className="segmented">
                {(['chase', 'hood'] as const).map((c) => (
                  <button
                    key={c}
                    className={settings.camera === c ? 'active' : ''}
                    onClick={() => onChange({ ...settings, camera: c })}
                  >
                    {c.toUpperCase()}
                  </button>
                ))}
              </div>
            </div>
            <div className="setting-row">
              <label>TIME OF DAY</label>
              <div className="segmented">
                {(['day', 'dusk'] as const).map((tod) => (
                  <button
                    key={tod}
                    className={settings.timeOfDay === tod ? 'active' : ''}
                    onClick={() => onChange({ ...settings, timeOfDay: tod })}
                  >
                    {tod.toUpperCase()}
                  </button>
                ))}
              </div>
            </div>
            <div className="setting-row">
              <label>SOUND</label>
              <div className="segmented">
                <button className={settings.sound ? 'active' : ''} onClick={() => onChange({ ...settings, sound: true })}>
                  ON
                </button>
                <button className={!settings.sound ? 'active' : ''} onClick={() => onChange({ ...settings, sound: false })}>
                  OFF
                </button>
              </div>
            </div>
            <button className="btn ghost" onClick={() => setShowSettings(false)}>
              BACK
            </button>
          </div>
        )}

        {showControls && (
          <div className="panel settings controls-panel">
            <h2>CONTROLS</h2>
            <div className="control-grid">
              <div>
                <h3>TOUCH</h3>
                <p>Steering buttons or the virtual wheel on the left, throttle and brake on the right.</p>
                <p>Pick TILT in settings to steer by leaning the phone.</p>
              </div>
              <div>
                <h3>KEYBOARD</h3>
                <p>W / ↑ throttle · S / ↓ brake · A D / ← → steer</p>
                <p>SPACE handbrake · C camera · P pause · R restart</p>
              </div>
              <div>
                <h3>RACE</h3>
                <p>3 laps against 3 opponents. Hold the brake at a standstill to select reverse.</p>
              </div>
            </div>
            <button className="btn ghost" onClick={() => setShowControls(false)}>
              BACK
            </button>
          </div>
        )}
      </div>

      <div className="menu-footer">
        <span>VX-GT · 428 Nm · 6-speed</span>
        <span>One car · one circuit · three laps</span>
      </div>
    </div>
  );
}
