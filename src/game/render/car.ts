import {
  Color3,
  Mesh,
  MeshBuilder,
  PBRMaterial,
  Scene,
  StandardMaterial,
  TransformNode,
  Vector3,
  VertexData
} from '@babylonjs/core';
import { SPORT_CAR } from '../carSpec';

export interface WheelVisual {
  steerNode: TransformNode;
  spinNode: TransformNode;
  radius: number;
}

export interface CarVisual {
  root: TransformNode;
  wheels: WheelVisual[];
  paint: PBRMaterial;
  brakeLight: StandardMaterial;
  headlight: StandardMaterial;
  shadowCasters: Mesh[];
}

interface Section {
  z: number;
  w: number;
  yb: number;
  yt: number;
  top: number;
}

const WHEEL_R = 0.345;
const FRONT_Z = 1.33;
const REAR_Z = -1.33;
const ARCH_R = 0.58;

function archLift(z: number): number {
  let lift = 0.3;
  for (const wz of [FRONT_Z, REAR_Z]) {
    const dz = Math.abs(z - wz);
    if (dz < ARCH_R) {
      const y = WHEEL_R + Math.sqrt(Math.max(ARCH_R * ARCH_R - dz * dz, 0));
      lift = Math.max(lift, y);
    }
  }
  return lift;
}

function bodyWidth(z: number): number {
  // Wide haunches over the wheels, narrower nose and tail.
  const t = (z + 2.18) / 4.36; // 0 rear, 1 front
  const base = 0.9 + 0.18 * Math.sin(Math.PI * Math.min(1, Math.max(0, t)));
  const noseTaper = t > 0.82 ? 1 - (t - 0.82) * 2.6 : 1;
  const tailTaper = t < 0.1 ? 0.9 + t * 1.0 : 1;
  return Math.max(0.42, base * Math.max(0.42, noseTaper) * tailTaper);
}

function bodyTop(z: number): number {
  const t = (z + 2.18) / 4.36;
  // Rear deck, rising over the rear haunch, dipping across the doors, then the nose.
  const rear = 0.9;
  const mid = 1.02;
  const nose = 0.66;
  if (t < 0.28) return rear + (mid - rear) * (t / 0.28);
  if (t < 0.55) return mid - 0.03 * ((t - 0.28) / 0.27);
  if (t < 0.82) return mid - 0.03 - (mid - 0.03 - nose) * ((t - 0.55) / 0.27);
  return nose - (t - 0.82) * 0.72;
}

function buildSections(): Section[] {
  const sections: Section[] = [];
  const steps = 34;
  for (let i = 0; i <= steps; i++) {
    const z = -2.18 + (i / steps) * 4.36;
    sections.push({
      z,
      w: bodyWidth(z),
      yb: archLift(z),
      yt: bodyTop(z),
      top: 0.82
    });
  }
  return sections;
}

function profile(s: Section): Vector3[] {
  const { w, yb, yt, top } = s;
  const h = yt - yb;
  const pts: Vector3[] = [];
  // Right side, bottom to top.
  pts.push(new Vector3(0, yb, s.z));
  pts.push(new Vector3(w * 0.62, yb + 0.005, s.z));
  pts.push(new Vector3(w * 0.95, yb + h * 0.16, s.z));
  pts.push(new Vector3(w, yb + h * 0.42, s.z));
  pts.push(new Vector3(w * 0.97, yb + h * 0.72, s.z));
  pts.push(new Vector3(w * top * 0.82, yt - 0.02, s.z));
  pts.push(new Vector3(w * top * 0.36, yt, s.z));
  pts.push(new Vector3(0, yt, s.z));
  // Left side, top back to bottom.
  pts.push(new Vector3(-w * top * 0.36, yt, s.z));
  pts.push(new Vector3(-w * top * 0.82, yt - 0.02, s.z));
  pts.push(new Vector3(-w * 0.97, yb + h * 0.72, s.z));
  pts.push(new Vector3(-w, yb + h * 0.42, s.z));
  pts.push(new Vector3(-w * 0.95, yb + h * 0.16, s.z));
  pts.push(new Vector3(-w * 0.62, yb + 0.005, s.z));
  return pts;
}

function buildLoft(scene: Scene, name: string, sections: Section[], material: PBRMaterial): Mesh {
  const rings = sections.map(profile);
  const perRing = rings[0].length;
  const positions: number[] = [];
  const indices: number[] = [];
  const uvs: number[] = [];

  for (let i = 0; i < rings.length; i++) {
    for (let j = 0; j < perRing; j++) {
      const p = rings[i][j];
      positions.push(p.x, p.y, p.z);
      uvs.push(j / perRing, i / (rings.length - 1));
    }
  }
  for (let i = 0; i < rings.length - 1; i++) {
    for (let j = 0; j < perRing; j++) {
      const a = i * perRing + j;
      const b = i * perRing + ((j + 1) % perRing);
      const c = (i + 1) * perRing + ((j + 1) % perRing);
      const d = (i + 1) * perRing + j;
      indices.push(a, b, c, a, c, d);
    }
  }
  // Cap the nose and tail.
  const capStart = positions.length / 3;
  const first = rings[0];
  let cx = 0;
  let cy = 0;
  for (const p of first) {
    cx += p.x;
    cy += p.y;
  }
  positions.push(cx / first.length, cy / first.length, first[0].z);
  uvs.push(0.5, 0.5);
  const last = rings[rings.length - 1];
  let cx2 = 0;
  let cy2 = 0;
  for (const p of last) {
    cx2 += p.x;
    cy2 += p.y;
  }
  positions.push(cx2 / last.length, cy2 / last.length, last[0].z);
  uvs.push(0.5, 0.5);
  const capEnd = capStart + 1;
  for (let j = 0; j < perRing; j++) {
    const a = j;
    const b = (j + 1) % perRing;
    indices.push(capStart, b, a);
    const base = (rings.length - 1) * perRing;
    indices.push(capEnd, base + a, base + b);
  }

  const normals: number[] = [];
  VertexData.ComputeNormals(positions, indices, normals);
  const mesh = new Mesh(name, scene);
  const vd = new VertexData();
  vd.positions = positions;
  vd.indices = indices;
  vd.normals = normals;
  vd.uvs = uvs;
  vd.applyToMesh(mesh, false);
  mesh.material = material;
  return mesh;
}

export function buildCar(scene: Scene, colorHex: string): CarVisual {
  const root = new TransformNode('carRoot', scene);
  const shadowCasters: Mesh[] = [];

  const paint = new PBRMaterial('paint', scene);
  paint.albedoColor = Color3.FromHexString(colorHex);
  paint.metallic = 0.55;
  paint.roughness = 0.24;
  paint.clearCoat.isEnabled = true;
  paint.clearCoat.intensity = 0.9;
  paint.clearCoat.roughness = 0.06;
  paint.environmentIntensity = 1.1;

  const trim = new PBRMaterial('trim', scene);
  trim.albedoColor = new Color3(0.05, 0.05, 0.06);
  trim.metallic = 0.2;
  trim.roughness = 0.55;

  const glass = new PBRMaterial('glass', scene);
  glass.albedoColor = new Color3(0.05, 0.07, 0.09);
  glass.metallic = 0.1;
  glass.roughness = 0.06;
  glass.alpha = 0.72;
  glass.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHABLEND;
  glass.backFaceCulling = false;
  glass.environmentIntensity = 1.6;

  const chrome = new PBRMaterial('chrome', scene);
  chrome.albedoColor = new Color3(0.72, 0.73, 0.76);
  chrome.metallic = 1;
  chrome.roughness = 0.18;

  const tyreMat = new PBRMaterial('tyre', scene);
  tyreMat.albedoColor = new Color3(0.055, 0.055, 0.06);
  tyreMat.metallic = 0;
  tyreMat.roughness = 0.92;

  const body = buildLoft(scene, 'body', buildSections(), paint);
  body.parent = root;
  shadowCasters.push(body);

  // Cabin / greenhouse.
  const cabinSections: Section[] = [
    { z: -1.05, w: 0.6, yb: 0.98, yt: 1.09, top: 0.86 },
    { z: -0.72, w: 0.64, yb: 0.98, yt: 1.25, top: 0.8 },
    { z: -0.28, w: 0.62, yb: 0.98, yt: 1.32, top: 0.74 },
    { z: 0.26, w: 0.57, yb: 0.98, yt: 1.29, top: 0.72 },
    { z: 0.72, w: 0.5, yb: 0.98, yt: 1.1, top: 0.74 }
  ];
  const cabin = buildLoft(scene, 'cabin', cabinSections, glass);
  cabin.parent = root;
  shadowCasters.push(cabin);

  // Front splitter, diffuser, sills.
  const splitter = MeshBuilder.CreateBox('splitter', { width: 1.72, height: 0.06, depth: 0.44 }, scene);
  splitter.position = new Vector3(0, 0.14, 2.02);
  splitter.material = trim;
  splitter.parent = root;
  shadowCasters.push(splitter);

  const diffuser = MeshBuilder.CreateBox('diffuser', { width: 1.42, height: 0.16, depth: 0.44 }, scene);
  diffuser.position = new Vector3(0, 0.24, -2.02);
  diffuser.material = trim;
  diffuser.parent = root;
  shadowCasters.push(diffuser);
  for (let i = -2; i <= 2; i++) {
    const fin = MeshBuilder.CreateBox('diffuserFin', { width: 0.03, height: 0.14, depth: 0.42 }, scene);
    fin.position = new Vector3(i * 0.26, 0.24, -2.04);
    fin.material = trim;
    fin.parent = root;
  }
  // Body-coloured rear panel above the diffuser.
  const rearPanel = MeshBuilder.CreateBox('rearPanel', { width: 1.34, height: 0.26, depth: 0.05 }, scene);
  rearPanel.position = new Vector3(0, 0.46, -2.17);
  rearPanel.material = paint;
  rearPanel.parent = root;
  shadowCasters.push(rearPanel);

  for (const side of [-1, 1]) {
    const sill = MeshBuilder.CreateBox('sill', { width: 0.12, height: 0.16, depth: 1.7 }, scene);
    sill.position = new Vector3(side * 0.88, 0.2, 0);
    sill.material = trim;
    sill.parent = root;
    shadowCasters.push(sill);
  }

  // Rear wing.
  const wing = MeshBuilder.CreateBox('wing', { width: 1.52, height: 0.04, depth: 0.3 }, scene);
  wing.position = new Vector3(0, 1.04, -2.04);
  wing.rotation.x = -0.12;
  wing.material = trim;
  wing.parent = root;
  shadowCasters.push(wing);
  for (const side of [-1, 1]) {
    const strut = MeshBuilder.CreateBox('strut', { width: 0.06, height: 0.22, depth: 0.22 }, scene);
    strut.position = new Vector3(side * 0.6, 0.95, -2.02);
    strut.material = trim;
    strut.parent = root;
    shadowCasters.push(strut);
  }

  // Mirrors.
  for (const side of [-1, 1]) {
    const stalk = MeshBuilder.CreateBox('mirrorStalk', { width: 0.12, height: 0.05, depth: 0.05 }, scene);
    stalk.position = new Vector3(side * 0.92, 1.0, 0.52);
    stalk.material = trim;
    stalk.parent = root;
    const cap = MeshBuilder.CreateBox('mirror', { width: 0.16, height: 0.1, depth: 0.1 }, scene);
    cap.position = new Vector3(side * 1.02, 1.03, 0.5);
    cap.material = paint;
    cap.parent = root;
    shadowCasters.push(cap);
  }

  // Lights.
  const headlight = new StandardMaterial('headlightMat', scene);
  headlight.emissiveColor = new Color3(0.85, 0.9, 1);
  headlight.diffuseColor = new Color3(0.2, 0.22, 0.28);
  headlight.specularColor = new Color3(0.1, 0.1, 0.1);

  for (const side of [-1, 1]) {
    const surround = MeshBuilder.CreateBox('lampSurround', { width: 0.52, height: 0.16, depth: 0.08 }, scene);
    surround.position = new Vector3(side * 0.46, 0.62, 2.03);
    surround.rotation.y = side * 0.2;
    surround.material = trim;
    surround.parent = root;
    for (let k = 0; k < 2; k++) {
      const lamp = MeshBuilder.CreateBox('headlamp', { width: 0.18, height: 0.08, depth: 0.1 }, scene);
      lamp.position = new Vector3(side * (0.34 + k * 0.2), 0.63, 2.07 - k * 0.02);
      lamp.rotation.y = side * 0.2;
      lamp.material = headlight;
      lamp.parent = root;
    }
  }

  const brakeLight = new StandardMaterial('brakeLightMat', scene);
  brakeLight.emissiveColor = new Color3(0.7, 0.05, 0.05);
  brakeLight.diffuseColor = new Color3(0.3, 0.02, 0.02);
  const tail = MeshBuilder.CreateBox('taillight', { width: 1.3, height: 0.07, depth: 0.06 }, scene);
  tail.position = new Vector3(0, 0.74, -2.19);
  tail.material = brakeLight;
  tail.parent = root;

  // Panel shut lines so the bodywork reads as panels rather than one shell.
  const lineMat = new PBRMaterial('shutLine', scene);
  lineMat.albedoColor = new Color3(0.03, 0.03, 0.035);
  lineMat.roughness = 0.8;
  for (const side of [-1, 1]) {
    const door = MeshBuilder.CreateBox('doorLine', { width: 0.012, height: 0.42, depth: 0.02 }, scene);
    door.position = new Vector3(side * 0.9, 0.62, 0.62);
    door.material = lineMat;
    door.parent = root;
    const door2 = MeshBuilder.CreateBox('doorLine2', { width: 0.012, height: 0.42, depth: 0.02 }, scene);
    door2.position = new Vector3(side * 0.93, 0.62, -0.85);
    door2.material = lineMat;
    door2.parent = root;
    // Hood vent.
    const vent = MeshBuilder.CreateBox('hoodVent', { width: 0.26, height: 0.03, depth: 0.34 }, scene);
    vent.position = new Vector3(side * 0.34, 0.86, 1.32);
    vent.rotation.x = -0.12;
    vent.material = trim;
    vent.parent = root;
  }

  // Exhaust tips.
  const exhaustMat = new PBRMaterial('exhaustMat', scene);
  exhaustMat.albedoColor = new Color3(0.55, 0.56, 0.58);
  exhaustMat.metallic = 1;
  exhaustMat.roughness = 0.25;
  for (const side of [-1, 1]) {
    const tip = MeshBuilder.CreateCylinder('exhaust', { height: 0.16, diameter: 0.11, tessellation: 10 }, scene);
    tip.rotation.x = Math.PI / 2;
    tip.position = new Vector3(side * 0.42, 0.3, -2.16);
    tip.material = exhaustMat;
    tip.parent = root;
  }

  // Front grille and lower intake.
  const grille = MeshBuilder.CreateBox('grille', { width: 0.9, height: 0.18, depth: 0.08 }, scene);
  grille.position = new Vector3(0, 0.42, 2.14);
  grille.material = trim;
  grille.parent = root;
  const lip = MeshBuilder.CreateBox('lip', { width: 1.3, height: 0.07, depth: 0.12 }, scene);
  lip.position = new Vector3(0, 0.24, 2.1);
  lip.material = trim;
  lip.parent = root;

  // Air intakes on the flanks.
  for (const side of [-1, 1]) {
    const intake = MeshBuilder.CreateBox('intake', { width: 0.06, height: 0.2, depth: 0.5 }, scene);
    intake.position = new Vector3(side * 0.94, 0.62, -0.55);
    intake.material = trim;
    intake.parent = root;
  }

  // ---- Wheels ---------------------------------------------------------
  const wheels: WheelVisual[] = [];
  const wheelSpecs = SPORT_CAR.wheels;
  for (let i = 0; i < 4; i++) {
    const spec = wheelSpecs[i];
    const isFront = i < 2;
    const x = spec.mount.x;
    const z = spec.mount.z;
    const radius = spec.radius;

    const steerNode = new TransformNode('wheelSteer' + i, scene);
    steerNode.parent = root;
    steerNode.position = new Vector3(x * 1.06, radius, z);

    const spinNode = new TransformNode('wheelSpin' + i, scene);
    spinNode.parent = steerNode;

    const tyre = MeshBuilder.CreateCylinder(
      'tyre' + i,
      { height: 0.3, diameter: radius * 2, tessellation: 22 },
      scene
    );
    tyre.rotation.z = Math.PI / 2;
    tyre.material = tyreMat;
    tyre.parent = spinNode;
    shadowCasters.push(tyre);

    const rim = MeshBuilder.CreateCylinder('rim' + i, { height: 0.305, diameter: radius * 1.36, tessellation: 18 }, scene);
    rim.rotation.z = Math.PI / 2;
    rim.material = chrome;
    rim.parent = spinNode;

    for (let k = 0; k < 5; k++) {
      const spoke = MeshBuilder.CreateBox('spoke', { width: 0.31, height: 0.5, depth: 0.05 }, scene);
      spoke.rotation.x = (k / 5) * Math.PI;
      spoke.material = chrome;
      spoke.parent = spinNode;
      spoke.position.x = x > 0 ? 0.005 : -0.005;
    }

    // Dark wheel well so the arch reads as a real opening.
    const well = MeshBuilder.CreateBox('well' + i, { width: 0.26, height: 0.62, depth: radius * 2.2 }, scene);
    well.position = new Vector3(x + (x > 0 ? -0.16 : 0.16), radius - 0.02, z);
    well.material = trim;
    well.parent = root;

    // Brake caliper, visible through the spokes.
    const caliper = MeshBuilder.CreateBox('caliper' + i, { width: 0.05, height: 0.12, depth: 0.06 }, scene);
    caliper.position = new Vector3(x + (x > 0 ? -0.06 : 0.06), radius + 0.02, z + 0.12);
    const caliperMat = new PBRMaterial('caliperMat' + i, scene);
    caliperMat.albedoColor = new Color3(0.17, 0.18, 0.2);
    caliperMat.metallic = 0.55;
    caliperMat.roughness = 0.45;
    caliper.material = caliperMat;
    caliper.parent = spinNode;

    const disc = MeshBuilder.CreateCylinder('disc' + i, { height: 0.02, diameter: radius * 1.0, tessellation: 16 }, scene);
    disc.rotation.z = Math.PI / 2;
    const discMat = new PBRMaterial('discMat', scene);
    discMat.albedoColor = new Color3(0.25, 0.24, 0.23);
    discMat.metallic = 0.9;
    discMat.roughness = 0.5;
    disc.material = discMat;
    disc.parent = spinNode;

    wheels.push({ steerNode, spinNode, radius });
    void isFront;
  }

  // ---- Wheel arch flares ------------------------------------------------
  // A curved lip around each wheel opening is the strongest cue that this is
  // a car body rather than a box.
  const archMat = new PBRMaterial('archMat', scene);
  archMat.albedoColor = Color3.FromHexString(colorHex);
  archMat.metallic = 0.55;
  archMat.roughness = 0.22;
  archMat.clearCoat.isEnabled = true;
  archMat.clearCoat.intensity = 0.9;
  const archInnerMat = new PBRMaterial('archInnerMat', scene);
  archInnerMat.albedoColor = new Color3(0.02, 0.02, 0.025);
  archInnerMat.roughness = 0.95;

  for (const wz of [FRONT_Z, REAR_Z]) {
    for (const side of [-1, 1]) {
      const cx = side * 0.88;
      const inner: Vector3[] = [];
      const outer: Vector3[] = [];
      const linerA: Vector3[] = [];
      const linerB: Vector3[] = [];
      const steps = 18;
      const start = -1.95;
      const end = 1.95;
      for (let i = 0; i <= steps; i++) {
        const th = start + ((end - start) * i) / steps;
        const y = WHEEL_R + Math.sin(th) * 0.53;
        const z = wz + Math.cos(th) * 0.53;
        inner.push(new Vector3(cx - side * 0.05, y, z));
        outer.push(new Vector3(cx + side * 0.1, y, z));
        linerA.push(new Vector3(cx - side * 0.06, WHEEL_R + Math.sin(th) * 0.47, wz + Math.cos(th) * 0.47));
        linerB.push(new Vector3(cx - side * 0.2, WHEEL_R + Math.sin(th) * 0.45, wz + Math.cos(th) * 0.45));
      }
      const flare = MeshBuilder.CreateRibbon('archFlare', { pathArray: [inner, outer], sideOrientation: Mesh.DOUBLESIDE }, scene);
      flare.material = archMat;
      flare.parent = root;
      shadowCasters.push(flare);
      const liner = MeshBuilder.CreateRibbon('archLiner', { pathArray: [linerA, linerB], sideOrientation: Mesh.DOUBLESIDE }, scene);
      liner.material = archInnerMat;
      liner.parent = root;
    }
  }

  return { root, wheels, paint, brakeLight, headlight, shadowCasters };
}
