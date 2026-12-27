import {
  Color3,
  Color4,
  DefaultRenderingPipeline,
  DirectionalLight,
  Engine,
  HemisphericLight,
  ImageProcessingConfiguration,
  Mesh,
  Quaternion,
  Scene,
  ShadowGenerator,
  UniversalCamera,
  FreeCamera,
  Viewport,
  Vector3,
  WebGPUEngine
} from '@babylonjs/core';
import { RaceSim, DEFAULT_GRID, type CarSetup, type RacePhase } from './race';
import { Track, TRACK_POINTS } from './track';
import { Vehicle } from './vehicle';
import { EngineAudio } from './audio';
import { InputManager, type ControlMode } from './input';
import { buildCar, type CarVisual } from './render/car';
import { createGround, createPitBuilding, createScenery, createSky, createTrackMeshes, asphaltTexture, barrierTexture, checkerTexture, concreteTexture, grassTexture, kerbTexture, standTexture, type TimeOfDay } from './render/world';

export type QualityPreset = 'auto' | 'low' | 'medium' | 'high';
export type CameraMode = 'chase' | 'hood';

export interface CarDot {
  x: number;
  z: number;
  color: string;
  isPlayer: boolean;
  position: number;
}

export interface StandingRow {
  position: number;
  name: string;
  isPlayer: boolean;
  gap: string;
}

export interface Telemetry {
  phase: RacePhase;
  countdown: number;
  speedKmh: number;
  rpm: number;
  gear: string;
  throttle: number;
  brake: number;
  lap: number;
  totalLaps: number;
  position: number;
  totalCars: number;
  lapTime: number;
  bestLap: number | null;
  lastLap: number | null;
  raceTime: number;
  cars: CarDot[];
  offTrack: boolean;
  sliding: boolean;
  fps: number;
  backend: string;
  preset: QualityPreset;
  trackLength: number;
  standings: StandingRow[];
  nos: number;
  nosActive: boolean;
  mirror: boolean;
}

export interface RaceResult {
  position: number;
  name: string;
  isPlayer: boolean;
  bestLap: number | null;
  totalTime: number | null;
  laps: number[];
}

const FIXED_DT = 1 / 120;

export class Game {
  readonly canvas: HTMLCanvasElement;
  readonly input = new InputManager();
  readonly audio = new EngineAudio();

  engine!: Engine | WebGPUEngine;
  scene!: Scene;
  camera!: UniversalCamera;
  track!: Track;
  race!: RaceSim;

  private carVisuals: CarVisual[] = [];
  private wheelAngles: number[][] = [];
  private sun!: DirectionalLight;
  private shadows: ShadowGenerator | null = null;
  private pipeline: DefaultRenderingPipeline | null = null;
  private mirrorCamera: FreeCamera | null = null;
  private hemi!: HemisphericLight;
  private skyMesh: Mesh | null = null;
  private skyEnv: unknown = null;
  timeOfDay: TimeOfDay = 'day';
  mirrorEnabled = true;

  private accumulator = 0;
  private lastFrame = 0;
  private cameraTarget = new Vector3(0, 1, 0);
  private cameraPos = new Vector3(0, 6, -12);
  private menuAngle = 0;
  private spinAngle = 0;

  mode: 'menu' | 'race' = 'menu';
  paused = false;
  cameraMode: CameraMode = 'chase';
  backend = 'WebGL2';
  preset: QualityPreset = 'auto';
  private resolvedPreset: 'low' | 'medium' | 'high' = 'medium';
  private fps = 60;

  onFinish?: (results: RaceResult[]) => void;
  onAutoPause?: () => void;
  onPhase?: (phase: RacePhase, countdown: number) => void;
  private lastPhase: RacePhase = 'countdown';
  private lastCountdownStep = -1;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
  }

  async init(preset: QualityPreset = 'auto'): Promise<void> {
    this.preset = preset;
    this.resolvedPreset = this.resolvePreset(preset);

    const created = await this.createEngine(this.canvas);
    this.engine = created.engine;
    this.backend = created.backend;

    this.scene = new Scene(this.engine);
    this.scene.clearColor = new Color4(0.55, 0.68, 0.85, 1);
    this.scene.ambientColor = new Color3(0.15, 0.16, 0.2);
    this.scene.fogMode = Scene.FOGMODE_EXP2;
    this.scene.fogDensity = 0.000012;
    this.scene.fogColor = new Color3(0.62, 0.75, 0.9);
    this.scene.imageProcessingConfiguration.toneMappingEnabled = true;
    this.scene.imageProcessingConfiguration.toneMappingType = ImageProcessingConfiguration.TONEMAPPING_ACES;
    this.scene.imageProcessingConfiguration.exposure = 1.18;
    this.scene.imageProcessingConfiguration.contrast = 1.02;

    this.track = new Track(TRACK_POINTS);
    this.race = new RaceSim(this.track, DEFAULT_GRID);

    this.buildWorld();
    this.buildCars();
    this.setupCamera();
    this.applyPreset(this.resolvedPreset);

    this.input.attach();
    this.input.onAction = (action) => {
      if (action === 'camera') this.toggleCamera();
    };

    window.addEventListener('resize', this.handleResize);
    document.addEventListener('visibilitychange', this.handleVisibility);

    this.lastFrame = performance.now();
    this.engine.runRenderLoop(this.renderLoop);
  }

  private async createEngine(canvas: HTMLCanvasElement): Promise<{ engine: Engine | WebGPUEngine; backend: string }> {
    try {
      const supported = await Promise.race([
        WebGPUEngine.IsSupportedAsync,
        new Promise<boolean>((resolve) => setTimeout(() => resolve(false), 2500))
      ]);
      if (supported) {
        const engine = new WebGPUEngine(canvas, { antialias: true, adaptToDeviceRatio: true });
        await engine.initAsync();
        return { engine, backend: 'WebGPU' };
      }
    } catch {
      // Fall through to WebGL.
    }
    const engine = new Engine(canvas, true, { preserveDrawingBuffer: false, stencil: true, antialias: true, powerPreference: 'high-performance' }, true);
    return { engine, backend: 'WebGL2' };
  }

  private resolvePreset(preset: QualityPreset): 'low' | 'medium' | 'high' {
    if (preset !== 'auto') return preset;
    const ua = navigator.userAgent;
    const mobile = /Android|iPhone|iPad|iPod|Mobile/i.test(ua);
    const cores = navigator.hardwareConcurrency ?? 4;
    const mem = (navigator as unknown as { deviceMemory?: number }).deviceMemory ?? 4;
    if (mobile) {
      if (cores >= 8 && mem >= 4) return 'medium';
      return 'low';
    }
    return cores >= 8 ? 'high' : 'medium';
  }

  private buildWorld(): void {
    const { sky, sunDirection, environmentTexture } = createSky(this.scene, this.timeOfDay);
    this.skyMesh = sky;
    this.skyEnv = environmentTexture;
    this.scene.environmentTexture = environmentTexture;
    this.scene.environmentIntensity = 1.05;

    const hemi = new HemisphericLight('hemi', new Vector3(0, 1, 0), this.scene);
    hemi.intensity = 0.72;
    hemi.diffuse = new Color3(0.72, 0.82, 1);
    hemi.groundColor = new Color3(0.3, 0.32, 0.28);
    this.hemi = hemi;

    // Fill light from the opposite side so bodywork never goes to mud.
    const fill = new DirectionalLight('fill', new Vector3(-0.4, -0.5, -0.7), this.scene);
    fill.intensity = 0.55;
    fill.diffuse = new Color3(0.7, 0.78, 0.95);
    fill.specular = new Color3(0.2, 0.22, 0.25);

    const sun = new DirectionalLight('sun', sunDirection.scale(-1), this.scene);
    sun.intensity = 4.4;
    sun.diffuse = new Color3(1, 0.98, 0.95);
    sun.specular = new Color3(1, 1, 0.99);
    sun.position = sunDirection.scale(260);
    sun.shadowMinZ = 1;
    sun.shadowMaxZ = 420;
    sun.autoUpdateExtends = false;
    sun.orthoLeft = -70;
    sun.orthoRight = 70;
    sun.orthoTop = 70;
    sun.orthoBottom = -70;
    this.sun = sun;

    const grass = grassTexture(this.scene);
    const asphalt = asphaltTexture(this.scene);
    const kerb = kerbTexture(this.scene);
    const barrier = barrierTexture(this.scene);
    const concrete = concreteTexture(this.scene);
    const stand = standTexture(this.scene);
    const checker = checkerTexture(this.scene);

    const ground = createGround(this.scene, grass);
    const meshes = createTrackMeshes(this.scene, this.track, { asphalt, kerb, barrier, checker });
    createScenery(this.scene, this.track, concrete, stand);
    createPitBuilding(this.scene, this.track, concrete);

    this.shadows = new ShadowGenerator(this.resolvedPreset === 'high' ? 2048 : 1024, sun);
    this.shadows.useBlurExponentialShadowMap = true;
    this.shadows.blurKernel = 24;
    this.shadows.darkness = 0.35;
    this.shadows.bias = 0.002;
    ground.receiveShadows = true;
    meshes.road.receiveShadows = true;

  }

  private buildCars(): void {
    DEFAULT_GRID.forEach((setup, i) => {
      const visual = buildCar(this.scene, setup.color);
      this.carVisuals.push(visual);
      this.wheelAngles.push([0, 0, 0, 0]);
      for (const mesh of visual.shadowCasters) this.shadows?.addShadowCaster(mesh);
      void i;
    });
  }

  private setupCamera(): void {
    const camera = new UniversalCamera('camera', new Vector3(0, 6, -12), this.scene);
    camera.inputs.clear();
    camera.minZ = 0.15;
    camera.maxZ = 4000;
    camera.fov = 0.92;
    this.camera = camera;

    const mirror = new FreeCamera('mirrorCam', new Vector3(0, 2, 0), this.scene);
    mirror.inputs.clear();
    mirror.minZ = 0.2;
    mirror.maxZ = 900;
    mirror.fov = 1.05;
    mirror.viewport = new Viewport(0.355, 0.795, 0.29, 0.17);
    this.mirrorCamera = mirror;
    this.scene.activeCameras = [camera, mirror];

    const pipeline = new DefaultRenderingPipeline('pipeline', true, this.scene, [camera]);
    pipeline.fxaaEnabled = true;
    pipeline.bloomEnabled = true;
    pipeline.bloomThreshold = 0.95;
    pipeline.bloomWeight = 0.10;
    pipeline.bloomKernel = 32;
    pipeline.imageProcessing.toneMappingEnabled = true;
    pipeline.imageProcessing.toneMappingType = ImageProcessingConfiguration.TONEMAPPING_ACES;
    pipeline.imageProcessing.exposure = 1.18;
    pipeline.imageProcessing.contrast = 1.08;
    pipeline.imageProcessing.vignetteEnabled = true;
    pipeline.imageProcessing.vignetteWeight = 1.6;
    pipeline.imageProcessing.vignetteColor = new Color4(0.02, 0.02, 0.04, 0);
    this.pipeline = pipeline;
  }

  applyPreset(preset: 'low' | 'medium' | 'high'): void {
    this.resolvedPreset = preset;
    if (!this.engine || !this.scene) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (preset === 'low') {
      this.engine.setHardwareScalingLevel(1.6 / dpr);
      if (this.shadows) this.shadows.blurKernel = 8;
      if (this.pipeline) {
        this.pipeline.fxaaEnabled = false;
        this.pipeline.bloomEnabled = false;
      }
      this.scene.environmentIntensity = 0.55;
    } else if (preset === 'medium') {
      this.engine.setHardwareScalingLevel(1.15 / dpr);
      if (this.pipeline) {
        this.pipeline.fxaaEnabled = true;
        this.pipeline.bloomEnabled = false;
      }
      this.scene.environmentIntensity = 0.8;
    } else {
      this.engine.setHardwareScalingLevel(1 / dpr);
      if (this.pipeline) {
        this.pipeline.fxaaEnabled = true;
        this.pipeline.bloomEnabled = true;
      }
      this.scene.environmentIntensity = 1.0;
    }
  }

  setTimeOfDay(t: TimeOfDay): void {
    if (!this.scene || t === this.timeOfDay) return;
    this.timeOfDay = t;
    this.skyMesh?.dispose();
    const oldEnv = this.skyEnv as { dispose?: () => void } | null;
    oldEnv?.dispose?.();
    const sky = createSky(this.scene, t);
    this.skyMesh = sky.sky;
    this.skyEnv = sky.environmentTexture;
    this.scene.environmentTexture = sky.environmentTexture;
    const dusk = t === 'dusk';
    this.sun.direction = sky.sunDirection.scale(-1);
    this.sun.intensity = dusk ? 2.7 : 4.4;
    this.sun.diffuse = dusk ? new Color3(1, 0.87, 0.72) : new Color3(1, 0.98, 0.95);
    this.hemi.intensity = dusk ? 0.42 : 0.72;
    this.scene.fogColor = dusk ? new Color3(0.62, 0.55, 0.5) : new Color3(0.62, 0.75, 0.9);
    this.scene.fogDensity = dusk ? 0.0004 : 0.000012;
    this.scene.imageProcessingConfiguration.exposure = dusk ? 1.06 : 1.18;
    if (this.pipeline) this.pipeline.imageProcessing.exposure = dusk ? 1.06 : 1.18;
  }

  setPreset(preset: QualityPreset): void {
    this.preset = preset;
    this.applyPreset(this.resolvePreset(preset));
  }

  setControlMode(mode: ControlMode): void {
    this.input.mode = mode;
    if (!this.engine) return;
    if (mode === 'tilt') void this.input.enableTilt();
    else this.input.disableTilt();
  }

  toggleCamera(): void {
    this.cameraMode = this.cameraMode === 'chase' ? 'hood' : 'chase';
  }

  startRace(): void {
    this.race.restart();
    this.mode = 'race';
    this.paused = false;
    this.accumulator = 0;
    this.lastPhase = 'countdown';
    this.input.reset();
  }

  restartRace(): void {
    this.startRace();
  }

  backToMenu(): void {
    this.mode = 'menu';
    this.paused = false;
    this.input.reset();
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
    if (paused) this.audio.setVolume(0.15);
    else this.audio.setVolume(0.55);
  }

  private handleResize = (): void => {
    this.engine.resize();
  };

  private handleVisibility = (): void => {
    if (document.hidden && this.mode === 'race' && !this.paused) {
      this.setPaused(true);
      this.onAutoPause?.();
    }
  };

  private renderLoop = (): void => {
    const now = performance.now();
    const frameMs = now - this.lastFrame;
    this.lastFrame = now;
    const dt = Math.min(frameMs / 1000, 0.1);
    this.fps = this.fps * 0.92 + (1 / Math.max(dt, 0.0001)) * 0.08;

    this.input.update(dt);

    if (this.mode === 'race' && !this.paused) {
      this.accumulator += dt;
      let steps = 0;
      while (this.accumulator >= FIXED_DT && steps < 10) {
        this.race.step(FIXED_DT, this.input.read());
        this.accumulator -= FIXED_DT;
        steps++;
      }
      if (steps === 10) this.accumulator = 0;
    }

    const alpha = this.paused ? 1 : this.accumulator / FIXED_DT;
    this.updateVisuals(alpha, dt);
    this.scene.render();
  };

  private updateVisuals(alpha: number, dt: number): void {
    const playerCar = this.race.cars[0];
    const playerVehicle = playerCar.vehicle;

    for (let i = 0; i < this.race.cars.length; i++) {
      const car = this.race.cars[i];
      const visual = this.carVisuals[i];
      if (!visual) continue;
      const t = car.vehicle.renderTransform(alpha);
      visual.root.position.set(t.pos.x, t.pos.y - car.vehicle.spec.cgHeight, t.pos.z);
      if (!visual.root.rotationQuaternion) visual.root.rotationQuaternion = new Quaternion(t.quat.x, t.quat.y, t.quat.z, t.quat.w);
      else visual.root.rotationQuaternion.set(t.quat.x, t.quat.y, t.quat.z, t.quat.w);

      for (let w = 0; w < 4; w++) {
        const wheel = car.vehicle.wheels[w];
        const vw = visual.wheels[w];
        if (!vw) continue;
        if (w < 2) vw.steerNode.rotation.y = car.vehicle.steerAngle;
        this.wheelAngles[i][w] += wheel.spin * dt;
        vw.spinNode.rotation.x = this.wheelAngles[i][w];
      }

      const braking = car.vehicle.brake > 0.15 || (car.vehicle.speed < 0.5 && car.vehicle.throttle > 0.2);
      visual.brakeLight.emissiveColor.set(braking ? 1 : 0.35, braking ? 0.08 : 0.03, braking ? 0.08 : 0.03);
    }

    // Camera.
    if (this.mode === 'menu') {
      // Only the hero car is on screen in the menu, so no rival can be clipped
      // by the frame edge or read as sitting on the barrier.
      for (let i = 0; i < this.carVisuals.length; i++) this.carVisuals[i].root.setEnabled(i === 0);
      // Fixed three-quarter hero shot: the camera sits off the car's rear
      // quarter and sways gently. The look target is pushed sideways in camera
      // space so the car always lands right of the title block, fully in frame.
      this.menuAngle += dt;
      const base = playerVehicle.pos;
      const fwd = playerVehicle.forward;
      const right = playerVehicle.right;
      const sway = Math.sin(this.menuAngle * 0.22) * 0.55;
      const back = 11.4;
      const side = 6.2 + sway;
      const pos = new Vector3(
        base.x - fwd.x * back + right.x * side,
        base.y + 2.6 + Math.sin(this.menuAngle * 0.3) * 0.12,
        base.z - fwd.z * back + right.z * side
      );
      const center = new Vector3(base.x, base.y + 0.62, base.z);
      const view = center.subtract(pos);
      view.normalize();
      const camRight = Vector3.Cross(view, Vector3.Up()).normalize();
      const target = center.add(camRight.scale(3.6));
      this.camera.position = Vector3.Lerp(this.camera.position, pos, 1 - Math.exp(-4 * dt));
      this.cameraTarget = Vector3.Lerp(this.cameraTarget, target, 1 - Math.exp(-6 * dt));
      this.camera.setTarget(this.cameraTarget);
      this.camera.fov += (0.85 - this.camera.fov) * Math.min(1, dt * 4);
    } else {
      const fwd = playerVehicle.forward;
      const speed = playerVehicle.speed;
      if (this.cameraMode === 'hood') {
        const pos = new Vector3(
          playerVehicle.pos.x + fwd.x * 0.35,
          playerVehicle.pos.y + 0.55,
          playerVehicle.pos.z + fwd.z * 0.35
        );
        this.camera.position = Vector3.Lerp(this.camera.position, pos, 1 - Math.exp(-18 * dt));
        this.cameraTarget = new Vector3(
          playerVehicle.pos.x + fwd.x * 30,
          playerVehicle.pos.y + 0.9,
          playerVehicle.pos.z + fwd.z * 30
        );
        this.camera.setTarget(this.cameraTarget);
        this.camera.fov += (1.02 + Math.min(0.14, speed / 320) - this.camera.fov) * Math.min(1, dt * 5);
      } else {
        const dist = 5.9 + Math.min(1.8, speed * 0.032);
        const height = 1.92 + Math.min(0.42, speed * 0.008);
        const pos = new Vector3(
          playerVehicle.pos.x - fwd.x * dist,
          playerVehicle.pos.y + height,
          playerVehicle.pos.z - fwd.z * dist
        );
        const follow = 1 - Math.exp(-7 * dt);
        this.camera.position = Vector3.Lerp(this.camera.position, pos, follow);
        const look = new Vector3(
          playerVehicle.pos.x + fwd.x * (7.5 + speed * 0.16),
          playerVehicle.pos.y + 0.55,
          playerVehicle.pos.z + fwd.z * (7.5 + speed * 0.16)
        );
        this.cameraTarget = Vector3.Lerp(this.cameraTarget, look, 1 - Math.exp(-9 * dt));
        this.camera.setTarget(this.cameraTarget);
        const targetFov = 0.98 + Math.min(0.22, speed / 240);
        this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 3);
      }
    }

    // Rear-view mirror: a second camera looking back down the road.
    if (this.mirrorCamera) {
      const back = new Vector3(-playerVehicle.forward.x, 0, -playerVehicle.forward.z);
      this.mirrorCamera.position.set(
        playerVehicle.pos.x + back.x * 0.4,
        playerVehicle.pos.y + 1.15,
        playerVehicle.pos.z + back.z * 0.4
      );
      const yaw = Math.atan2(back.x, back.z);
      this.mirrorCamera.rotation.set(-0.06, yaw, 0);
      const wantMirror = this.mirrorEnabled && this.mode === 'race';
      this.mirrorCamera.setEnabled(wantMirror);
      // A camera listed in activeCameras renders even when disabled, so the
      // list itself has to change with the mode.
      const cams = wantMirror ? [this.camera, this.mirrorCamera] : [this.camera];
      if ((this.scene.activeCameras?.length ?? 1) !== cams.length) {
        this.scene.activeCameras = cams;
      }
    }

    // Keep the shadow frustum and reflection probe around the player.
    const px = playerVehicle.pos;
    this.sun.position.set(px.x + this.sun.direction.x * -260, px.y - this.sun.direction.y * -260, px.z + this.sun.direction.z * -260);

    // Audio.
    const slideAmount = playerVehicle.wheels.reduce((acc, w) => acc + (w.sliding ? Math.abs(w.slipAngle) : 0), 0) / 4;
    this.audio.update(playerVehicle.rpm, playerVehicle.throttle, playerVehicle.speedKmh, slideAmount, playerVehicle.brake);

    const phase = this.race.phase;
    const countdownStep = Math.ceil(Math.max(0, this.race.countdown));
    if (phase !== this.lastPhase || (phase === 'countdown' && countdownStep !== this.lastCountdownStep)) {
      this.lastPhase = phase;
      this.lastCountdownStep = countdownStep;
      this.onPhase?.(phase, countdownStep);
      if (phase === 'countdown' && countdownStep > 0 && countdownStep <= 3) this.audio.blip(420 + (3 - countdownStep) * 90, 0.12, 0.06);
      if (phase === 'racing') this.audio.blip(880, 0.35, 0.09);
      if (phase === 'finished') this.onFinish?.(this.buildResults());
    }
  }

  private buildStandings(): StandingRow[] {
    const cars = this.race.standings();
    const leader = cars[0];
    const pace = 38; // rough metres per second for converting distance to time
    return cars.map((car) => {
      const gapMetres = leader.progress - car.progress;
      const gap = car.position === 1 ? '-' : `+${(gapMetres / pace).toFixed(3)}`;
      return {
        position: car.position,
        name: car.setup.isPlayer ? 'AKASH (YOU)' : car.setup.name,
        isPlayer: car.setup.isPlayer,
        gap
      };
    });
  }

  setMirrorEnabled(on: boolean): void {
    this.mirrorEnabled = on;
    this.mirrorCamera?.setEnabled(on);
  }

  buildResults(): RaceResult[] {
    return this.race.standings().map((car) => ({
      position: car.position,
      name: car.setup.isPlayer ? 'YOU' : car.setup.name,
      isPlayer: car.setup.isPlayer,
      bestLap: car.bestLap,
      totalTime: car.finishTime,
      laps: car.lapTimes
    }));
  }

  telemetry(): Telemetry {
    const car = this.race.cars[0];
    const v = car.vehicle;
    const proj = this.track.projectNear(v.pos.x, v.pos.z, car.trackIndex);
    return {
      phase: this.race.phase,
      countdown: Math.ceil(Math.max(0, this.race.countdown)),
      speedKmh: v.speedKmh,
      rpm: v.rpm,
      gear: v.gearLabel,
      throttle: v.throttle,
      brake: v.brake,
      lap: car.lap,
      totalLaps: this.race.totalLaps,
      position: car.position,
      totalCars: this.race.cars.length,
      lapTime: this.race.phase === 'racing' ? this.race.time - car.lapStartTime : 0,
      bestLap: car.bestLap,
      lastLap: car.lapTimes.length ? car.lapTimes[car.lapTimes.length - 1] : null,
      raceTime: this.race.time,
      cars: this.race.cars.map((c) => ({
        x: c.vehicle.pos.x,
        z: c.vehicle.pos.z,
        color: c.setup.color,
        isPlayer: c.setup.isPlayer,
        position: c.position
      })),
      offTrack: proj.distance > this.track.halfWidth + 0.5,
      sliding: v.wheels.some((w) => w.sliding),
      fps: this.fps,
      backend: this.backend,
      preset: this.resolvedPreset,
      trackLength: this.track.length,
      standings: this.buildStandings(),
      nos: v.nos,
      nosActive: v.nosActive,
      mirror: this.mirrorEnabled
    };
  }

  get trackPoints(): { x: number; z: number }[] {
    return this.track.samples.map((s) => ({ x: s.x, z: s.z }));
  }

  dispose(): void {
    if (!this.engine) return;
    window.removeEventListener('resize', this.handleResize);
    document.removeEventListener('visibilitychange', this.handleVisibility);
    this.input.detach();
    this.audio.dispose();
    this.engine.stopRenderLoop();
    this.scene.dispose();
    this.engine.dispose();
  }
}
