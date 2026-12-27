# Phase 1 scope

This is a working slice of a racing game, not a finished product. It is one car, one circuit, three laps against three AI opponents. Everything below is written so that nobody opens this repo expecting a full racing title.

## What is real

- **Vehicle physics.** The car is moved only by forces. Four-wheel raycast suspension with springs, bump and rebound damping, bump stops and anti-roll bars. Each tyre gets a slip angle and a slip ratio and produces force through a simplified Pacejka curve, capped together by a friction circle scaled by vertical load. Weight transfer, aero drag and downforce are in the model. Six-speed gearbox with a torque curve, shift cuts and engine braking. Fixed 120 Hz step, with the renderer interpolating between steps.
- **Tests that check it.** `npm test` covers 0-100 km/h, top speed, 100-0 braking distance, steady-state cornering, reverse, and a full three-lap race driven entirely by the AI. These are the things that would be obviously wrong if they broke.
- **One circuit.** A 2,035 m closed loop: main straight, fast right-hander, esses, hairpin, sweeper. Road, kerbs, barriers, run-off, grandstands, pit building and scenery are all generated in code at load.
- **The race.** Countdown, three laps, live positions, lap and best-lap timing, finish, results screen. Three AI opponents follow a computed racing line with pure-pursuit steering and a speed profile derived from track curvature.
- **Interface and platform.** HUD with speed, tachometer, gear, position, laps, mini-map and pedal bars. Touch steering (buttons, wheel pad or tilt), keyboard on desktop. Engine, tyre and wind sound synthesised with the Web Audio API, no audio files. Installable PWA, plus an Android WebView APK that runs offline and asks for no permissions.

## What is approximated

- **Tyres** use one simplified curve with no thermal model, no wear, no pressure, and no difference between compounds.
- **The AI** is competent but fixed. It follows the same line every lap, does not defend, does not attack, and does not make mistakes. It will not fight you for a position.
- **Collisions** are impulse responses between rigid shapes. Nothing deforms, and there is no damage.
- **Art** is procedural and stylised: grandstands, trees, hills and barriers are simple geometry with generated textures. It reads as a race track, not as a photographed one.
- **Reflections** come from one procedural environment map, not from screen space or planar reflections.
- **Sound** is synthesised from oscillators and noise shaped by engine state. It is convincing at a distance, not a recorded engine.
- **The road looks wet but is not a weather system.** There is no rain, no standing water and no grip change.

## What is not there yet

- Any car other than the VX-GT. No garage, no car selection, no tuning or setup.
- Any circuit other than the one. No track selection.
- Career, progression, economy, unlocks, leaderboards, achievements.
- Traffic, open world, free roam, point-to-point roads.
- Weather beyond two presets (day and dusk). No rain, no dynamic time of day, no wet-to-dry.
- Multiplayer of any kind, including split screen.
- Replays, ghosts, photo mode, telemetry export.
- Damage, tyre wear, fuel, pit stops, race strategy.
- Measured performance on real low-end phones. Frame rate has been checked on desktop Chrome and in the Android WebView, not on physical hardware.

## What the next phase would add

1. Three or four cars with different specs and a garage screen to pick one.
2. Two or three more circuits, with a track selection screen.
3. A race weekend: practice, qualifying, grid, points.
4. Rain as a real condition, with grip and tyre behaviour that change.
5. AI that overtakes, defends and has per-driver skill levels.
6. Ghost replay of your best lap.
7. A performance pass on actual phones, including install and play testing on hardware.

## On the screenshots

They are frames from the deployed build, captured in a browser that renders in software. The frame counter in the corner of those images (around 10 FPS) reflects that environment, not the game's performance on a GPU or a phone.
