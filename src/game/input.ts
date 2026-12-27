import type { DriverInput } from './vehicle';

export type ControlMode = 'buttons' | 'wheel' | 'tilt';

/**
 * Collects every input source (keyboard, touch controls, device tilt) and
 * produces one normalised driving input per frame.
 */
export class InputManager {
  mode: ControlMode = 'buttons';
  sensitivity = 1;

  private keys = new Set<string>();
  private touchSteer = 0;
  private touchThrottle = 0;
  private touchBrake = 0;
  private touchHandbrake = 0;
  private tiltSteer = 0;
  private tiltZero = 0;
  private tiltActive = false;
  private tiltEnabled = false;

  steer = 0;
  throttle = 0;
  brake = 0;
  handbrake = 0;
  nos = 0;

  onAction?: (action: 'pause' | 'camera' | 'restart') => void;

  private keyDown = (e: KeyboardEvent): void => {
    const k = e.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
    this.keys.add(k);
    if (k === 'p' || k === 'escape') this.onAction?.('pause');
    if (k === 'c') this.onAction?.('camera');
    if (k === 'r') this.onAction?.('restart');
  };

  private keyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.key.toLowerCase());
  };

  private orientation = (e: DeviceOrientationEvent): void => {
    if (!this.tiltEnabled) return;
    const gamma = e.gamma ?? 0;
    if (!this.tiltActive) {
      this.tiltZero = gamma;
      this.tiltActive = true;
    }
    const angle = gamma - this.tiltZero;
    const steer = Math.max(-1, Math.min(1, angle / 22));
    // Small dead zone so a still phone does not steer.
    this.tiltSteer = Math.abs(steer) < 0.06 ? 0 : steer;
  };

  attach(): void {
    window.addEventListener('keydown', this.keyDown);
    window.addEventListener('keyup', this.keyUp);
    window.addEventListener('deviceorientation', this.orientation);
  }

  detach(): void {
    window.removeEventListener('keydown', this.keyDown);
    window.removeEventListener('keyup', this.keyUp);
    window.removeEventListener('deviceorientation', this.orientation);
  }

  async enableTilt(): Promise<boolean> {
    const anyEvent = window.DeviceOrientationEvent as unknown as
      | { requestPermission?: () => Promise<string> }
      | undefined;
    try {
      if (anyEvent && typeof anyEvent.requestPermission === 'function') {
        const res = await anyEvent.requestPermission();
        if (res !== 'granted') return false;
      }
    } catch {
      return false;
    }
    this.tiltEnabled = true;
    this.tiltActive = false;
    return true;
  }

  disableTilt(): void {
    this.tiltEnabled = false;
    this.tiltSteer = 0;
    this.tiltActive = false;
  }

  recalibrateTilt(): void {
    this.tiltActive = false;
  }

  setTouchSteer(v: number): void {
    this.touchSteer = Math.max(-1, Math.min(1, v));
  }

  setThrottle(v: number): void {
    this.touchThrottle = Math.max(0, Math.min(1, v));
  }

  setBrake(v: number): void {
    this.touchBrake = Math.max(0, Math.min(1, v));
  }

  setHandbrake(v: number): void {
    this.touchHandbrake = Math.max(0, Math.min(1, v));
  }

  setNos(v: number): void {
    this.nos = Math.max(0, Math.min(1, v));
  }

  reset(): void {
    this.keys.clear();
    this.touchSteer = 0;
    this.touchThrottle = 0;
    this.touchBrake = 0;
    this.touchHandbrake = 0;
    this.steer = 0;
    this.throttle = 0;
    this.brake = 0;
  }

  private keySteer(): number {
    let s = 0;
    if (this.keys.has('arrowleft') || this.keys.has('a')) s -= 1;
    if (this.keys.has('arrowright') || this.keys.has('d')) s += 1;
    return s;
  }

  private keyThrottle(): number {
    return this.keys.has('arrowup') || this.keys.has('w') ? 1 : 0;
  }

  private keyBrake(): number {
    return this.keys.has('arrowdown') || this.keys.has('s') ? 1 : 0;
  }

  /** Update the smoothed values; call once per rendered frame. */
  update(dt: number): void {
    let steerTarget = this.keySteer() + this.touchSteer;
    if (this.mode === 'tilt') steerTarget += this.tiltSteer;
    steerTarget = Math.max(-1, Math.min(1, steerTarget * this.sensitivity));

    let throttleTarget = Math.max(this.keyThrottle(), this.touchThrottle);
    let brakeTarget = Math.max(this.keyBrake(), this.touchBrake);

    // Analog touch buttons ramp in quickly but release instantly.
    const ramp = Math.min(1, dt * 9);
    this.throttle += (throttleTarget - this.throttle) * ramp;
    this.brake += (brakeTarget - this.brake) * ramp;
    if (throttleTarget === 0) this.throttle = Math.max(0, this.throttle - dt * 8);
    if (brakeTarget === 0) this.brake = Math.max(0, this.brake - dt * 8);

    const steerRate = 3.4;
    const delta = steerTarget - this.steer;
    const maxStep = steerRate * dt;
    this.steer += Math.abs(delta) < maxStep ? delta : Math.sign(delta) * maxStep;
    this.handbrake = this.keys.has(' ') ? 1 : this.touchHandbrake;
    if (this.keys.has('shift') || this.keys.has('n')) this.nos = 1;
  }

  read(): DriverInput {
    return {
      throttle: this.throttle,
      brake: this.brake,
      steer: this.steer,
      handbrake: this.handbrake,
      nos: this.nos
    };
  }
}
