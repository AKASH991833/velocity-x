import {
  BaseTexture,
  Color3,
  DynamicTexture,
  Mesh,
  MeshBuilder,
  PBRMaterial,
  Scene,
  StandardMaterial,
  EquiRectangularCubeTexture,
  Texture,
  TransformNode,
  Vector3
} from '@babylonjs/core';
import type { Track } from '../track';

/** Deterministic pseudo-random so the world looks the same on every device. */
export function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function canvasTexture(
  scene: Scene,
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  name = 'procedural'
): DynamicTexture {
  const tex = new DynamicTexture(name, { width, height }, scene, false);
  const ctx = tex.getContext() as unknown as CanvasRenderingContext2D;
  draw(ctx, width, height);
  tex.update(false);
  tex.wrapU = Texture.WRAP_ADDRESSMODE;
  tex.wrapV = Texture.WRAP_ADDRESSMODE;
  tex.anisotropicFilteringLevel = 4;
  return tex;
}

function noise(ctx: CanvasRenderingContext2D, w: number, h: number, count: number, rand: () => number, alpha: number, light: boolean): void {
  for (let i = 0; i < count; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const r = 0.5 + rand() * 1.8;
    const v = Math.floor(rand() * 60) + (light ? 120 : 0);
    ctx.fillStyle = `rgba(${v},${v},${v},${alpha})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function asphaltTexture(scene: Scene): DynamicTexture {
  const rand = rng(7);
  return canvasTexture(
    scene,
    512,
    512,
    (ctx, w, h) => {
      ctx.fillStyle = '#22252b';
      ctx.fillRect(0, 0, w, h);
      // Coarse aggregate.
      for (let i = 0; i < 9000; i++) {
        const x = rand() * w;
        const y = rand() * h;
        const r = 0.6 + rand() * 2.2;
        const g = 30 + Math.floor(rand() * 34);
        ctx.fillStyle = `rgba(${g},${g + 2},${g + 6},0.55)`;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
      // Faint tarmac seams.
      ctx.strokeStyle = 'rgba(20,20,24,0.35)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 4; i++) {
        const y = rand() * h;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.bezierCurveTo(w * 0.3, y + 8, w * 0.6, y - 8, w, y + 3);
        ctx.stroke();
      }
      // Standing water: darker pools with soft edges.
      for (let i = 0; i < 26; i++) {
        const cx = rand() * w;
        const cy = rand() * h;
        const rx = 18 + rand() * 70;
        const ry = 10 + rand() * 34;
        const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(rx, ry));
        g.addColorStop(0, 'rgba(10,13,18,0.85)');
        g.addColorStop(0.7, 'rgba(12,16,22,0.55)');
        g.addColorStop(1, 'rgba(12,16,22,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(cx, cy, rx, ry, rand() * Math.PI, 0, Math.PI * 2);
        ctx.fill();
      }
      noise(ctx, w, h, 2500, rand, 0.12, true);
    },
    'asphalt'
  );
}

export function grassTexture(scene: Scene): DynamicTexture {
  const rand = rng(11);
  return canvasTexture(
    scene,
    512,
    512,
    (ctx, w, h) => {
      ctx.fillStyle = '#4f5a41';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 14000; i++) {
        const x = rand() * w;
        const y = rand() * h;
        const g = 62 + Math.floor(rand() * 40);
        ctx.strokeStyle = `rgba(${Math.floor(g * 0.92)},${g},${Math.floor(g * 0.8)},0.45)`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + (rand() - 0.5) * 2, y - 2 - rand() * 3);
        ctx.stroke();
      }
      // Dry patches.
      for (let i = 0; i < 40; i++) {
        ctx.fillStyle = `rgba(112,108,86,${0.07 + rand() * 0.1})`;
        ctx.beginPath();
        ctx.ellipse(rand() * w, rand() * h, 10 + rand() * 50, 8 + rand() * 30, rand() * Math.PI, 0, Math.PI * 2);
        ctx.fill();
      }
    },
    'grass'
  );
}

export function kerbTexture(scene: Scene): DynamicTexture {
  return canvasTexture(
    scene,
    64,
    64,
    (ctx, w, h) => {
      ctx.fillStyle = '#e8e8ec';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#d02020';
      ctx.fillRect(0, 0, w, h / 2);
      ctx.fillStyle = 'rgba(0,0,0,0.18)';
      ctx.fillRect(0, h / 2 - 1, w, 2);
    },
    'kerb'
  );
}

export function barrierTexture(scene: Scene): DynamicTexture {
  const rand = rng(23);
  return canvasTexture(
    scene,
    512,
    128,
    (ctx, w, h) => {
      ctx.fillStyle = '#e9eaee';
      ctx.fillRect(0, 0, w, h);
      // Sponsor-style bands.
      ctx.fillStyle = '#c81f2c';
      ctx.fillRect(0, 0, w, 16);
      ctx.fillStyle = '#12151b';
      ctx.fillRect(0, h - 18, w, 18);
      ctx.fillStyle = '#2f6bd8';
      for (let i = 0; i < 4; i++) ctx.fillRect(40 + i * 130, 34, 70, 44);
      ctx.fillStyle = '#f2c33d';
      for (let i = 0; i < 4; i++) ctx.fillRect(60 + i * 130, 44, 30, 24);
      noise(ctx, w, h, 1200, rand, 0.06, false);
      ctx.strokeStyle = 'rgba(0,0,0,0.25)';
      ctx.lineWidth = 3;
      ctx.strokeRect(0, 0, w, h);
    },
    'barrier'
  );
}

export function concreteTexture(scene: Scene): DynamicTexture {
  const rand = rng(31);
  return canvasTexture(
    scene,
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#8d8f95';
      ctx.fillRect(0, 0, w, h);
      noise(ctx, w, h, 5000, rand, 0.18, true);
      noise(ctx, w, h, 2500, rand, 0.2, false);
      ctx.strokeStyle = 'rgba(60,60,66,0.4)';
      ctx.lineWidth = 2;
      ctx.strokeRect(4, 4, w - 8, h - 8);
    },
    'concrete'
  );
}

export function standTexture(scene: Scene): DynamicTexture {
  const rand = rng(41);
  return canvasTexture(
    scene,
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#cfd3d8';
      ctx.fillRect(0, 0, w, h);
      for (let y = 0; y < 8; y++) {
        // Row of seats with a concrete step between rows.
        ctx.fillStyle = '#b7bcc2';
        ctx.fillRect(0, y * 32, w, 32);
        for (let x = 0; x < 12; x++) {
          const c = rand();
          ctx.fillStyle = c < 0.62 ? '#3a4a5c' : c < 0.88 ? '#7a4a44' : '#c9ccd1';
          ctx.fillRect(x * 21 + 2, y * 32 + 4, 17, 20);
        }
        ctx.fillStyle = 'rgba(255,255,255,0.35)';
        ctx.fillRect(0, y * 32 + 26, w, 2);
      }
    },
    'stand'
  );
}

export function checkerTexture(scene: Scene): DynamicTexture {
  return canvasTexture(
    scene,
    128,
    64,
    (ctx, w, h) => {
      const cells = 8;
      const cw = w / cells;
      const ch = h / 2;
      for (let y = 0; y < 2; y++) {
        for (let x = 0; x < cells; x++) {
          ctx.fillStyle = (x + y) % 2 === 0 ? '#f4f4f4' : '#111114';
          ctx.fillRect(x * cw, y * ch, cw, ch);
        }
      }
    },
    'checker'
  );
}

export interface SkyResult {
  sky: Mesh;
  sunDirection: Vector3;
  environmentTexture: BaseTexture;
}

const SUN_AZIMUTH = 3.15;
const SUN_ELEVATION_DAY = 1.02;
const SUN_ELEVATION_DUSK = 0.2;

export type TimeOfDay = 'day' | 'dusk';

export function createSky(scene: Scene, timeOfDay: TimeOfDay = 'day'): SkyResult {
  const dusk = timeOfDay === 'dusk';
  const SUN_ELEVATION = dusk ? SUN_ELEVATION_DUSK : SUN_ELEVATION_DAY;
  const width = 2048;
  const height = 1024;
  const tex = canvasTexture(
    scene,
    width,
    height,
    (ctx, w, h) => {
      const horizon = dusk ? '#ffd9a6' : '#9cc3e8';
      const mid = dusk ? '#a8bcd8' : '#2c74cc';
      const zenith = dusk ? '#2b4a86' : '#0d4a9e';
      const ground = dusk ? '#6d7a6a' : '#93a494';
      // One linear gradient for the dome; painted in a single pass so it can
      // never be left half-filled.
      const grad = ctx.createLinearGradient(0, 0, 0, h * 0.5);
      grad.addColorStop(0, zenith);
      grad.addColorStop(0.5, mid);
      grad.addColorStop(0.86, dusk ? '#f0c79a' : '#6ba4de');
      grad.addColorStop(1, horizon);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h * 0.5);
      ctx.fillStyle = ground;
      ctx.fillRect(0, h * 0.5, w, h * 0.5);
      // Sun glow and disc.
      const sunX = w * 0.5;
      const sunY = h * (0.5 - SUN_ELEVATION / Math.PI);
      const glow = ctx.createRadialGradient(sunX, sunY, 0, sunX, sunY, h * (dusk ? 0.34 : 0.22));
      glow.addColorStop(0, 'rgba(255,255,255,1)');
      glow.addColorStop(0.05, dusk ? 'rgba(255,238,200,0.95)' : 'rgba(255,255,252,0.9)');
      glow.addColorStop(0.20, dusk ? 'rgba(255,190,120,0.35)' : 'rgba(255,255,255,0.16)');
      glow.addColorStop(1, 'rgba(255,240,210,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, w, h);

      // Soft clouds near the horizon.
      const rand = rng(97);
      for (let i = 0; i < 46; i++) {
        const cx = rand() * w;
        const cy = h * (0.12 + rand() * 0.3);
        const cw = 60 + rand() * 220;
        const chh = 8 + rand() * 26;
        const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, cw);
        g.addColorStop(0, `rgba(255,255,255,${0.18 + rand() * 0.3})`);
        g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(cx, cy, cw, chh, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    },
    'sky'
  );

  // The same painted sky, converted into a cube environment so PBR paint and
  // glass have something real to reflect without re-rendering the scene.
  const canvas = (tex.getContext() as unknown as CanvasRenderingContext2D).canvas as HTMLCanvasElement;
  const environmentTexture = new EquiRectangularCubeTexture(canvas.toDataURL('image/png'), scene, 256, true);

  const sky = MeshBuilder.CreateSphere('sky', { diameter: 6000, segments: 32, sideOrientation: Mesh.BACKSIDE }, scene);
  const mat = new StandardMaterial('skyMat', scene);
  mat.emissiveTexture = tex;
  mat.diffuseColor = Color3.Black();
  mat.specularColor = Color3.Black();
  mat.disableLighting = true;
  mat.backFaceCulling = false;
  mat.fogEnabled = false;
  sky.material = mat;
  sky.infiniteDistance = true;
  sky.isPickable = false;
  // Rotate so the painted sun lines up with the directional light.
  sky.rotation.y = SUN_AZIMUTH - Math.PI / 2;

  const sunDirection = new Vector3(
    Math.cos(SUN_ELEVATION) * Math.sin(SUN_AZIMUTH),
    Math.sin(SUN_ELEVATION),
    Math.cos(SUN_ELEVATION) * Math.cos(SUN_AZIMUTH)
  );
  return { sky, sunDirection, environmentTexture };
}

function mixHex(a: string, b: string, t: number): string {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const ar = (pa >> 16) & 255;
  const ag = (pa >> 8) & 255;
  const ab = pa & 255;
  const br = (pb >> 16) & 255;
  const bg = (pb >> 8) & 255;
  const bb = pb & 255;
  const r = Math.round(ar + (br - ar) * t);
  const g = Math.round(ag + (bg - ag) * t);
  const bl = Math.round(ab + (bb - ab) * t);
  return `rgb(${r},${g},${bl})`;
}

export function createGround(scene: Scene, grass: Texture): Mesh {
  const ground = MeshBuilder.CreateGround('ground', { width: 6000, height: 6000, subdivisions: 32 }, scene);
  // Sit the terrain below the road surface: a single huge quad interpolates
  // depth poorly and was drawing over the asphalt.
  ground.position.y = -0.09;
  const mat = new PBRMaterial('groundMat', scene);
  mat.albedoTexture = grass;
  grass.uScale = 420;
  grass.vScale = 420;
  mat.albedoColor = new Color3(0.86, 0.88, 0.82);
  mat.roughness = 0.95;
  mat.metallic = 0;
  ground.material = mat;
  ground.receiveShadows = true;
  ground.isPickable = false;
  return ground;
}

export interface TrackMeshes {
  road: Mesh;
  barriers: Mesh[];
  kerbs: Mesh[];
  lineMeshes: Mesh[];
  startLine: Mesh;
}

export function createTrackMeshes(scene: Scene, track: Track, textures: {
  asphalt: DynamicTexture;
  kerb: DynamicTexture;
  barrier: DynamicTexture;
  checker: DynamicTexture;
}): TrackMeshes {
  const samples = track.samples;
  const n = samples.length;

  const leftPath: Vector3[] = [];
  const rightPath: Vector3[] = [];
  for (let i = 0; i <= n; i++) {
    const s = samples[i % n];
    leftPath.push(new Vector3(s.left.x, 0.02, s.left.z));
    rightPath.push(new Vector3(s.right.x, 0.02, s.right.z));
  }

  const road = MeshBuilder.CreateRibbon(
    'road',
    { pathArray: [leftPath, rightPath], closePath: true, sideOrientation: Mesh.DOUBLESIDE, updatable: false },
    scene
  );
  const roadMat = new PBRMaterial('roadMat', scene);
  roadMat.albedoTexture = textures.asphalt;
  textures.asphalt.uScale = track.length / 9;
  textures.asphalt.vScale = 1.6;
  roadMat.albedoColor = new Color3(0.62, 0.63, 0.66);
  roadMat.roughness = 0.42;
  roadMat.metallic = 0.05;
  roadMat.environmentIntensity = 0.7;
  roadMat.clearCoat.isEnabled = true;
  roadMat.clearCoat.intensity = 1;
  roadMat.clearCoat.roughness = 0.04;
  roadMat.clearCoat.indexOfRefraction = 1.4;
  roadMat.bumpTexture = null;
  road.material = roadMat;
  road.receiveShadows = true;
  road.isPickable = false;

  // Painted edge lines.
  const lineMat = new PBRMaterial('lineMat', scene);
  lineMat.albedoColor = new Color3(0.92, 0.92, 0.9);
  lineMat.roughness = 0.7;
  lineMat.metallic = 0;
  const lineMeshes: Mesh[] = [];
  for (const side of [-1, 1]) {
    const inner: Vector3[] = [];
    const outer: Vector3[] = [];
    for (let i = 0; i <= n; i++) {
      const s = samples[i % n];
      const a = side * (track.halfWidth - 0.55);
      const b = side * (track.halfWidth - 0.18);
      inner.push(new Vector3(s.x + s.nx * a, 0.035, s.z + s.nz * a));
      outer.push(new Vector3(s.x + s.nx * b, 0.035, s.z + s.nz * b));
    }
    const line = MeshBuilder.CreateRibbon('edgeLine', { pathArray: [inner, outer], closePath: true }, scene);
    line.material = lineMat;
    line.isPickable = false;
    lineMeshes.push(line);
  }

  // Kerbs on the corners.
  const kerbMat = new PBRMaterial('kerbMat', scene);
  kerbMat.albedoTexture = textures.kerb;
  textures.kerb.uScale = 1;
  textures.kerb.vScale = 1;
  kerbMat.roughness = 0.75;
  kerbMat.metallic = 0;
  const kerbs: Mesh[] = [];
  const cornerFlags = samples.map((s) => Math.abs(s.curvature) > 0.0085);
  for (const side of [-1, 1]) {
    let run: number[] = [];
    const flush = () => {
      if (run.length > 4) {
        const a: Vector3[] = [];
        const b: Vector3[] = [];
        for (const idx of run) {
          const s = samples[idx];
          const i0 = side * track.halfWidth;
          const i1 = side * (track.halfWidth + 1.35);
          a.push(new Vector3(s.x + s.nx * i0, 0.05, s.z + s.nz * i0));
          b.push(new Vector3(s.x + s.nx * i1, 0.09, s.z + s.nz * i1));
        }
        const kerb = MeshBuilder.CreateRibbon('kerb', { pathArray: [a, b] }, scene);
        kerb.material = kerbMat;
        kerb.isPickable = false;
        kerbs.push(kerb);
      }
      run = [];
    };
    for (let i = 0; i < n; i++) {
      if (cornerFlags[i]) run.push(i);
      else flush();
    }
    flush();
  }

  // Barrier walls: a solid wall with thickness sitting on the ground.
  const barrierMat = new PBRMaterial('barrierMat', scene);
  barrierMat.albedoTexture = textures.barrier;
  textures.barrier.uScale = track.length / 26;
  textures.barrier.vScale = 1;
  barrierMat.roughness = 0.72;
  barrierMat.metallic = 0.02;
  const barriers: Mesh[] = [];
  for (const side of [-1, 1]) {
    const face: Vector3[] = [];
    const topIn: Vector3[] = [];
    const topOut: Vector3[] = [];
    const back: Vector3[] = [];
    const off = side * (track.halfWidth + 2.3);
    const thickness = 0.42;
    for (let i = 0; i <= n; i++) {
      const s = samples[i % n];
      const bx = s.x + s.nx * off;
      const bz = s.z + s.nz * off;
      const ox = s.x + s.nx * (off + side * thickness);
      const oz = s.z + s.nz * (off + side * thickness);
      face.push(new Vector3(bx, 0.0, bz));
      topIn.push(new Vector3(bx, 1.05, bz));
      topOut.push(new Vector3(ox, 1.05, oz));
      back.push(new Vector3(ox, 0.0, oz));
    }
    const wall = MeshBuilder.CreateRibbon(
      'barrier',
      { pathArray: [face, topIn, topOut, back], closePath: true, sideOrientation: Mesh.DOUBLESIDE },
      scene
    );
    wall.material = barrierMat;
    wall.isPickable = false;
    wall.receiveShadows = true;
    barriers.push(wall);
  }

  // Start/finish line.
  const s0 = samples[0];
  const startLine = MeshBuilder.CreateGround('startLine', { width: track.halfWidth * 2, height: 1.6 }, scene);
  startLine.rotation.y = Math.atan2(s0.tx, s0.tz);
  startLine.position = new Vector3(s0.x, 0.045, s0.z);
  const checkMat = new PBRMaterial('checkMat', scene);
  checkMat.albedoTexture = textures.checker;
  textures.checker.uScale = 3;
  textures.checker.vScale = 1;
  checkMat.roughness = 0.7;
  startLine.material = checkMat;
  startLine.isPickable = false;

  return { road, barriers, kerbs, lineMeshes, startLine };
}

export interface SceneryResult {
  root: TransformNode;
}

export function createScenery(scene: Scene, track: Track, concrete: Texture, stand: Texture): SceneryResult {
  const root = new TransformNode('scenery', scene);
  const rand = rng(2026);

  // ---- Trees: trunk plus two stacked canopies, merged per material -------
  const trunkMat = new PBRMaterial('trunkMat', scene);
  trunkMat.albedoColor = new Color3(0.3, 0.21, 0.15);
  trunkMat.roughness = 0.95;
  const canopyMat = new PBRMaterial('canopyMat', scene);
  canopyMat.albedoColor = new Color3(0.19, 0.36, 0.17);
  canopyMat.roughness = 0.92;

  const trunkTemplate = MeshBuilder.CreateCylinder('trunkT', { height: 3.4, diameterTop: 0.26, diameterBottom: 0.44, tessellation: 6 }, scene);
  const canopyTemplate = MeshBuilder.CreateCylinder('canopyT', { height: 3.2, diameterTop: 0.25, diameterBottom: 3.0, tessellation: 8 }, scene);
  const canopyTopTemplate = MeshBuilder.CreateCylinder('canopyTopT', { height: 2.6, diameterTop: 0.2, diameterBottom: 2.2, tessellation: 8 }, scene);

  const treePositions: { x: number; z: number; scale: number; rot: number }[] = [];
  let attempts = 0;
  while (treePositions.length < 170 && attempts < 5000) {
    attempts++;
    const angle = rand() * Math.PI * 2;
    const radius = 90 + rand() * 560;
    const x = Math.cos(angle) * radius + 120;
    const z = Math.sin(angle) * radius - 40;
    const proj = track.project(x, z);
    // Keep trees well clear of the barriers so none can ever sit on the road.
    if (proj && proj.distance < 30) continue;
    let tooClose = false;
    for (const p of treePositions) {
      if ((p.x - x) * (p.x - x) + (p.z - z) * (p.z - z) < 190) {
        tooClose = true;
        break;
      }
    }
    if (tooClose) continue;
    treePositions.push({ x, z, scale: 0.75 + rand() * 0.8, rot: rand() * Math.PI * 2 });
  }

  const trunks: Mesh[] = [];
  const canopies: Mesh[] = [];
  for (const p of treePositions) {
    const t = trunkTemplate.clone('trunk')!;
    t.position.set(p.x, 1.7 * p.scale, p.z);
    t.scaling.setAll(p.scale);
    trunks.push(t);

    const c1 = canopyTemplate.clone('canopy')!;
    c1.position.set(p.x, (3.4 + 1.3) * p.scale, p.z);
    c1.scaling.setAll(p.scale);
    c1.rotation.y = p.rot;
    canopies.push(c1);

    const c2 = canopyTopTemplate.clone('canopyTop')!;
    c2.position.set(p.x, (3.4 + 3.3) * p.scale, p.z);
    c2.scaling.setAll(p.scale * 0.92);
    c2.rotation.y = p.rot + 0.8;
    canopies.push(c2);
  }
  trunkTemplate.dispose();
  canopyTemplate.dispose();
  canopyTopTemplate.dispose();

  const mergedTrunks = Mesh.MergeMeshes(trunks, true, true, undefined, false, false);
  if (mergedTrunks) {
    mergedTrunks.name = 'treesTrunks';
    mergedTrunks.material = trunkMat;
    mergedTrunks.isPickable = false;
    mergedTrunks.receiveShadows = true;
    mergedTrunks.parent = root;
  }
  const mergedCanopies = Mesh.MergeMeshes(canopies, true, true, undefined, false, false);
  if (mergedCanopies) {
    mergedCanopies.name = 'treesCanopies';
    mergedCanopies.material = canopyMat;
    mergedCanopies.isPickable = false;
    mergedCanopies.receiveShadows = true;
    mergedCanopies.parent = root;
  }

  // ---- Grandstands: concrete structure, tiered seats, roof --------------
  const standMat = new PBRMaterial('standMat', scene);
  standMat.albedoTexture = stand;
  stand.uScale = 3;
  stand.vScale = 1;
  standMat.roughness = 0.9;
  const structureMat = new PBRMaterial('structureMat', scene);
  structureMat.albedoTexture = concrete;
  concrete.uScale = 6;
  concrete.vScale = 3;
  structureMat.albedoColor = new Color3(0.86, 0.87, 0.88);
  structureMat.roughness = 0.85;
  const roofMat = new PBRMaterial('roofMat', scene);
  roofMat.albedoColor = new Color3(0.16, 0.18, 0.22);
  roofMat.metallic = 0.35;
  roofMat.roughness = 0.55;

  for (let k = 0; k < 3; k++) {
    const sIndex = Math.floor(((38 + k * 92) / track.length) * track.samples.length) % track.samples.length;
    const sm = track.samples[sIndex];
    const standGroup = new TransformNode('stand' + k, scene);
    const tiers = 6;
    for (let t = 0; t < tiers; t++) {
      const seat = MeshBuilder.CreateBox('tier', { width: 30, height: 0.75, depth: 1.6 }, scene);
      seat.position = new Vector3(0, 0.5 + t * 0.75, t * 1.55);
      seat.material = standMat;
      seat.parent = standGroup;
      seat.receiveShadows = true;
      seat.isPickable = false;
    }
    // Concrete base and side walls so it reads as a building.
    const base = MeshBuilder.CreateBox('standBase', { width: 30.4, height: 1.0, depth: 10.4 }, scene);
    base.position = new Vector3(0, 0.5, 3.6);
    base.material = structureMat;
    base.parent = standGroup;
    base.isPickable = false;
    for (const sx of [-15.2, 15.2]) {
      const side = MeshBuilder.CreateBox('standSide', { width: 0.4, height: 5.4, depth: 10.4 }, scene);
      side.position = new Vector3(sx, 2.7, 3.6);
      side.material = structureMat;
      side.parent = standGroup;
      side.isPickable = false;
    }
    const back = MeshBuilder.CreateBox('standBack', { width: 30.4, height: 5.4, depth: 0.4 }, scene);
    back.position = new Vector3(0, 2.7, 8.8);
    back.material = structureMat;
    back.parent = standGroup;
    back.isPickable = false;

    const roof = MeshBuilder.CreateBox('standRoof', { width: 31.5, height: 0.3, depth: 11 }, scene);
    roof.position = new Vector3(0, 6.6, 4.2);
    roof.material = roofMat;
    roof.parent = standGroup;
    roof.isPickable = false;
    const fascia = MeshBuilder.CreateBox('standFascia', { width: 31.5, height: 1.1, depth: 0.25 }, scene);
    fascia.position = new Vector3(0, 6.05, -1.2);
    fascia.material = roofMat;
    fascia.parent = standGroup;
    fascia.isPickable = false;
    for (const sx of [-14.5, 0, 14.5]) {
      const pillar = MeshBuilder.CreateBox('standPillar', { width: 0.35, height: 6.6, depth: 0.35 }, scene);
      pillar.position = new Vector3(sx, 3.3, -1.1);
      pillar.material = structureMat;
      pillar.parent = standGroup;
      pillar.isPickable = false;
    }
    const off = -(track.halfWidth + 16);
    standGroup.position = new Vector3(sm.x + sm.nx * off, 0, sm.z + sm.nz * off);
    // Face the track: local +z runs away from the circuit so the 30 m width
    // sits parallel to the barrier instead of poking toward the racing line.
    standGroup.rotation.y = Math.atan2(-sm.nx, -sm.nz);
    standGroup.parent = root;
  }

  // ---- Floodlight poles ------------------------------------------------
  const poleMat = new PBRMaterial('poleMat', scene);
  poleMat.albedoColor = new Color3(0.42, 0.44, 0.47);
  poleMat.metallic = 0.7;
  poleMat.roughness = 0.45;
  const lampMat = new PBRMaterial('lampMat', scene);
  lampMat.albedoColor = new Color3(1, 0.97, 0.88);
  lampMat.emissiveColor = new Color3(0.9, 0.88, 0.8);
  lampMat.emissiveIntensity = 0.6;
  for (let i = 0; i < 10; i++) {
    const idx = Math.floor((i / 10) * track.samples.length);
    const sm = track.samples[idx];
    const side = i % 2 === 0 ? -1 : 1;
    const off = side * (track.halfWidth + 5.5);
    const pole = MeshBuilder.CreateCylinder('pole', { height: 9, diameter: 0.28, tessellation: 6 }, scene);
    pole.position = new Vector3(sm.x + sm.nx * off, 4.5, sm.z + sm.nz * off);
    pole.material = poleMat;
    pole.parent = root;
    pole.isPickable = false;
    const head = MeshBuilder.CreateBox('lamp', { width: 2.4, height: 0.3, depth: 0.8 }, scene);
    head.position = new Vector3(pole.position.x - sm.nx * side * 0.8, 9, pole.position.z - sm.nz * side * 0.8);
    head.material = lampMat;
    head.parent = root;
    head.isPickable = false;
  }

  // ---- Start gantry ----------------------------------------------------
  const gantryMat = new PBRMaterial('gantryMat', scene);
  gantryMat.albedoColor = new Color3(0.1, 0.11, 0.13);
  gantryMat.metallic = 0.6;
  gantryMat.roughness = 0.4;
  const s0 = track.samples[0];
  const gantry = new TransformNode('gantry', scene);
  for (const side of [-1, 1]) {
    const leg = MeshBuilder.CreateBox('gantryLeg', { width: 0.95, height: 7, depth: 0.95 }, scene);
    leg.position = new Vector3(side * (track.halfWidth + 1.6), 3.5, 0);
    const plinth = MeshBuilder.CreateBox('gantryPlinth', { width: 1.6, height: 0.6, depth: 1.6 }, scene);
    plinth.position = new Vector3(side * (track.halfWidth + 1.6), 0.3, 0);
    plinth.material = gantryMat;
    plinth.parent = gantry;
    plinth.isPickable = false;
    leg.material = gantryMat;
    leg.parent = gantry;
    leg.isPickable = false;
  }
  const brace = MeshBuilder.CreateBox('gantryBrace', { width: (track.halfWidth + 2) * 2, height: 0.35, depth: 0.35 }, scene);
  brace.position = new Vector3(0, 5.6, 0);
  brace.material = gantryMat;
  brace.parent = gantry;
  brace.isPickable = false;
  const beam = MeshBuilder.CreateBox('gantryBeam', { width: (track.halfWidth + 2) * 2, height: 1.4, depth: 0.7 }, scene);
  beam.position = new Vector3(0, 7.2, 0);
  beam.material = gantryMat;
  beam.parent = gantry;
  beam.isPickable = false;

  const liveryMat = new PBRMaterial('liveryMat', scene);
  liveryMat.albedoColor = new Color3(0.82, 0.1, 0.12);
  liveryMat.roughness = 0.5;
  for (const y of [6.55, 7.85]) {
    const stripe = MeshBuilder.CreateBox('gantryStripe', { width: (track.halfWidth + 2) * 2, height: 0.16, depth: 0.74 }, scene);
    stripe.position = new Vector3(0, y, 0);
    stripe.material = liveryMat;
    stripe.parent = gantry;
    stripe.isPickable = false;
  }
  // Start light pod.
  const podMat = new PBRMaterial('podMat', scene);
  podMat.albedoColor = new Color3(0.08, 0.08, 0.09);
  podMat.roughness = 0.6;
  const pod = MeshBuilder.CreateBox('startPod', { width: 3.4, height: 0.7, depth: 0.5 }, scene);
  pod.position = new Vector3(0, 6.1, 0.2);
  pod.material = podMat;
  pod.parent = gantry;
  pod.isPickable = false;
  for (let i = 0; i < 5; i++) {
    const lamp = MeshBuilder.CreateSphere('startLamp', { diameter: 0.34, segments: 8 }, scene);
    lamp.position = new Vector3(-1.2 + i * 0.6, 6.1, 0.48);
    const lampM = new PBRMaterial('startLampMat', scene);
    lampM.albedoColor = new Color3(0.25, 0.03, 0.03);
    lampM.emissiveColor = new Color3(0.9, 0.1, 0.1);
    lampM.emissiveIntensity = 0.8;
    lamp.material = lampM;
    lamp.parent = gantry;
    lamp.isPickable = false;
  }

  const banner = MeshBuilder.CreatePlane('banner', { width: 14, height: 1.3 }, scene);
  const bannerTex = canvasTexture(
    scene,
    1024,
    96,
    (ctx, w, h) => {
      ctx.fillStyle = '#0d0f14';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#ff2d2d';
      ctx.fillRect(0, 0, w, 6);
      ctx.fillRect(0, h - 6, w, 6);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 62px Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('VELOCITY  X', w / 2, h / 2 + 2);
    },
    'banner'
  );
  const bannerMat = new StandardMaterial('bannerMat', scene);
  bannerMat.emissiveTexture = bannerTex;
  bannerMat.disableLighting = true;
  bannerMat.backFaceCulling = false;
  banner.position = new Vector3(0, 7.2, 0.42);
  banner.material = bannerMat;
  banner.parent = gantry;
  banner.isPickable = false;

  gantry.position = new Vector3(s0.x, 0, s0.z);
  gantry.rotation.y = Math.atan2(s0.tx, s0.tz);
  gantry.parent = root;

  // ---- Distant hills ---------------------------------------------------
  const hillMat = new PBRMaterial('hillMat', scene);
  hillMat.albedoColor = new Color3(0.42, 0.5, 0.44);
  hillMat.roughness = 1;
  hillMat.metallic = 0;
  for (let i = 0; i < 22; i++) {
    const angle = (i / 22) * Math.PI * 2 + rand() * 0.2;
    const radius = 1500 + rand() * 900;
    const hill = MeshBuilder.CreateSphere('hill', { diameter: 1, segments: 6 }, scene);
    const w = 500 + rand() * 700;
    hill.scaling = new Vector3(w, 70 + rand() * 130, w * (0.6 + rand() * 0.6));
    hill.position = new Vector3(Math.cos(angle) * radius + 120, -30, Math.sin(angle) * radius - 40);
    hill.material = hillMat;
    hill.isPickable = false;
    hill.parent = root;
  }

  // ---- Tyre stacks at a few corners ------------------------------------
  const tyreMat = new PBRMaterial('tyreStackMat', scene);
  tyreMat.albedoColor = new Color3(0.09, 0.09, 0.1);
  tyreMat.roughness = 0.95;
  for (let i = 0; i < 6; i++) {
    const idx = Math.floor((i / 6) * track.samples.length);
    const sm = track.samples[idx];
    const side = i % 2 === 0 ? -1 : 1;
    for (let k = 0; k < 3; k++) {
      const stack = MeshBuilder.CreateCylinder('tyreStack', { height: 0.32, diameter: 1.15, tessellation: 10 }, scene);
      stack.position = new Vector3(
        sm.x + sm.nx * side * (track.halfWidth + 3.4) + (rand() - 0.5) * 2,
        0.16 + k * 0.33,
        sm.z + sm.nz * side * (track.halfWidth + 3.4) + (rand() - 0.5) * 2
      );
      stack.material = tyreMat;
      stack.isPickable = false;
      stack.parent = root;
    }
  }

  return { root };
}

export function createPitBuilding(scene: Scene, track: Track, concrete: Texture): TransformNode {
  const root = new TransformNode('pits', scene);
  const mat = new PBRMaterial('pitMat', scene);
  mat.albedoTexture = concrete;
  concrete.uScale = 4;
  concrete.vScale = 2;
  mat.roughness = 0.8;
  const s = track.samples[Math.floor(track.samples.length * 0.94)];
  const off = -(track.halfWidth + 16);
  const building = MeshBuilder.CreateBox('pitBuilding', { width: 70, height: 8, depth: 12 }, scene);
  building.material = mat;
  const bandMat = new PBRMaterial('pitBand', scene);
  bandMat.albedoColor = new Color3(0.1, 0.12, 0.16);
  bandMat.roughness = 0.6;
  const band = MeshBuilder.CreateBox('pitBand', { width: 70.2, height: 0.5, depth: 12.2 }, scene);
  band.position = new Vector3(0, 5.2, 0);
  band.material = bandMat;
  band.parent = root;
  band.isPickable = false;
  building.position = new Vector3(0, 4, 0);
  building.parent = root;
  building.isPickable = false;
  const roof = MeshBuilder.CreateBox('pitRoof', { width: 72, height: 0.5, depth: 13 }, scene);
  roof.material = mat;
  roof.position = new Vector3(0, 8.3, 0);
  roof.parent = root;
  roof.isPickable = false;

  // Garage doors and a window band so it reads as a pit block, not a slab.
  const doorMat = new PBRMaterial('doorMat', scene);
  doorMat.albedoColor = new Color3(0.12, 0.13, 0.15);
  doorMat.roughness = 0.6;
  doorMat.metallic = 0.2;
  for (let i = 0; i < 7; i++) {
    const door = MeshBuilder.CreateBox('pitDoor', { width: 7.4, height: 4.6, depth: 0.3 }, scene);
    door.position = new Vector3(-27 + i * 9, 2.4, -6.1);
    door.material = doorMat;
    door.parent = root;
    door.isPickable = false;
    const trim = MeshBuilder.CreateBox('pitDoorTrim', { width: 7.8, height: 0.25, depth: 0.4 }, scene);
    trim.position = new Vector3(-27 + i * 9, 4.85, -6.15);
    trim.material = doorMat;
    trim.parent = root;
    trim.isPickable = false;
  }
  const windowBand = MeshBuilder.CreateBox('pitWindows', { width: 66, height: 1.5, depth: 0.25 }, scene);
  windowBand.position = new Vector3(0, 6.4, -6.05);
  const glassMat = new PBRMaterial('pitGlass', scene);
  glassMat.albedoColor = new Color3(0.1, 0.16, 0.22);
  glassMat.metallic = 0.6;
  glassMat.roughness = 0.12;
  windowBand.material = glassMat;
  windowBand.parent = root;
  windowBand.isPickable = false;
  root.position = new Vector3(s.x + s.nx * off, 0, s.z + s.nz * off);
  // Turn the garage doors toward the track instead of down it.
  root.rotation.y = Math.atan2(s.tx, s.tz) - Math.PI / 2;
  return root;
}
