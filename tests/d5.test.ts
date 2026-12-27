import { describe, it } from 'vitest';
import { SPORT_CAR } from '../src/game/carSpec';
import { Vehicle } from '../src/game/vehicle';
const DT = 1/120;
const flat = () => ({ grip: 1, rollingResistance: 0 });
describe('d5', () => { it('reverse', () => {
  const v = new Vehicle(SPORT_CAR);
  for (let i=0;i<120*1.2;i++) v.step(DT,{throttle:0,brake:1,steer:0,handbrake:0},flat);
  console.log('after brake hold: gear', v.gear, 'speed', v.speed.toFixed(3), 'rpm', v.rpm.toFixed(0));
  for (let i=0;i<120*1.5;i++) { v.step(DT,{throttle:0.6,brake:0,steer:0,handbrake:0},flat);
    if (i%30===0) console.log('t',(i*DT).toFixed(2),'gear',v.gear,'speed',v.speed.toFixed(2),'along',(v.vel.x*v.forward.x+v.vel.z*v.forward.z).toFixed(2),'rpm',v.rpm.toFixed(0),'spin',v.wheels[2].spin.toFixed(1)); }
});});
