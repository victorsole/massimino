// Interactive 3D scene: the medals of a country float together. A pointer or a finger pushes
// through them and they gather again. three.js is fetched only when this event is opened.

import * as THREE from 'three';
import { calm, ticker } from '../motion';
import { MEDAL_COLOUR } from '../palette';
import type { Medal } from '../rounds';

interface Piece {
  mesh: THREE.Group;
  medal: Medal;
  at: number[];
  speed: number[];
  spin: number[];
  dim: number;
}
const R = 0.52;

/** Bright panels in a dark room, so the metal has something to mirror */
function room(renderer: THREE.WebGLRenderer): THREE.Texture {
  const scene = new THREE.Scene();
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(20, 16, 12), new THREE.MeshBasicMaterial({ color: '#7F9CAF', side: THREE.BackSide })));
  const panel = (colour: string, light: number, w: number, h: number, x: number, y: number, z: number) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(colour).multiplyScalar(light), side: THREE.DoubleSide }));
    m.position.set(x, y, z);
    m.lookAt(0, 0, 0);
    scene.add(m);
  };
  panel('#ffffff', 8, 9, 5, -6, 9, 7);
  panel('#ffe6b0', 4, 4, 9, 11, 2, 4);
  panel('#c1d3df', 3, 5, 9, -12, -1, 2);
  panel('#ffffff', 3, 14, 3, 0, -10, 5);
  const maker = new THREE.PMREMGenerator(renderer);
  const texture = maker.fromScene(scene, 0.035).texture;
  maker.dispose();
  return texture;
}

export interface MedalScene {
  /** Lets the gold ones shine and the others step back */
  reveal(): void;
  destroy(): void;
}

export function medalScene(canvas: HTMLCanvasElement, numbers: Record<Medal, number>): MedalScene | null {
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  } catch {
    return null;
  }
  renderer.toneMapping = THREE.NeutralToneMapping;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 60);
  const environment = room(renderer);
  scene.environment = environment;
  const sun = new THREE.DirectionalLight('#fff4dc', 2);
  sun.position.set(-4, 6, 7);
  scene.add(sun);

  // A medal: a thick disc with a raised rim and a raised star, and the loop for its ribbon
  const disc = new THREE.CylinderGeometry(R, R, 0.1, 48).rotateX(Math.PI / 2);
  const rim = new THREE.TorusGeometry(R * 0.93, 0.05, 12, 48);
  const loop = new THREE.TorusGeometry(0.1, 0.028, 8, 20).translate(0, R + 0.08, 0);
  const outline = new THREE.Shape();
  for (let k = 0; k < 10; k++) {
    const [r, a] = [k % 2 ? R * 0.26 : R * 0.6, (k / 10) * 2 * Math.PI];
    outline[k ? 'lineTo' : 'moveTo'](r * Math.sin(a), r * Math.cos(a));
  }
  const star = new THREE.ExtrudeGeometry(outline, { depth: 0.2, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 2 }).translate(0, 0, -0.1);
  const shapes = [disc, rim, loop, star];
  const materials = Object.fromEntries((['gold', 'silver', 'bronze'] as const).map((m) => [m, new THREE.MeshStandardMaterial({ color: MEDAL_COLOUR[m], metalness: 0.6, roughness: 0.3 })])) as Record<Medal, THREE.MeshStandardMaterial>;

  // The face lies in the shade of its rim, so that the star stands out
  const faces = Object.fromEntries(Object.entries(materials).map(([m, material]) => { const face = material.clone(); face.color.multiplyScalar(0.78); return [m, face]; })) as typeof materials;

  let seed = 11;
  const chance = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const kinds = (Object.entries(numbers) as [Medal, number][]).flatMap(([m, n]) => Array<Medal>(n).fill(m));
  for (let i = kinds.length - 1; i > 0; i--) {
    const j = Math.floor(chance() * (i + 1));
    [kinds[i], kinds[j]] = [kinds[j], kinds[i]];
  }
  const spread = Math.sqrt(kinds.length / 33);
  const pieces: Piece[] = kinds.map((medal, i) => {
    const mesh = new THREE.Group();
    shapes.forEach((s) => mesh.add(new THREE.Mesh(s, s === disc ? faces[medal] : materials[medal])));
    scene.add(mesh);
    const [a, q] = [i * 2.4, Math.sqrt((i + 0.5) / kinds.length) * 3 * spread];
    mesh.rotation.set((chance() - 0.5) * 0.8, (chance() - 0.5) * 0.8, (chance() - 0.5) * 0.7);
    return { mesh, medal, at: [Math.cos(a) * q * 1.7, Math.sin(a) * q * 0.8, calm() ? 0 : (chance() - 0.5) * 1.2], speed: [0, 0, 0], spin: [0, 0, 0], dim: 0 };
  });

  let [halfW, halfH] = [1, 1];
  let pointer: [number, number] | null = null;
  let drag: [number, number] = [0, 0];
  let busy = 0;
  let left = 0;
  let shown = false;
  /** The cloud takes the form of the screen, so no medal hides behind another more than it must */
  let [pullX, pullY] = [1, 1];

  const step = (dt: number, time: number) => {
    const slow = Math.exp(-dt * 1.8);
    for (const [index, p] of pieces.entries()) {
      p.speed[0] += (-p.at[0] * pullX + Math.sin(time * 0.7 + index * 9) * 0.1) * dt;
      p.speed[1] += (-p.at[1] * pullY + Math.cos(time * 0.6 + index * 7) * 0.1) * dt;
      p.speed[2] -= p.at[2] * 5 * dt;
      if (pointer) {
        const d = [p.at[0] - pointer[0], p.at[1] - pointer[1], p.at[2] - 0.3];
        const far = Math.hypot(d[0], d[1], d[2]) + 1e-4;
        const deep = R + 0.8 - far;
        if (deep > 0) {
          const f = deep * 55 * dt;
          p.speed[0] += (d[0] / far) * f + drag[0] * dt * 3;
          p.speed[1] += (d[1] / far) * f + drag[1] * dt * 3;
          p.speed[2] += (d[2] / far) * f;
          p.spin[0] -= (d[1] / far) * f * 0.6;
          p.spin[1] += (d[0] / far) * f * 0.6;
        }
      }
    }
    for (let i = 0; i < pieces.length; i++) {
      for (let j = i + 1; j < pieces.length; j++) {
        const [a, b] = [pieces[i], pieces[j]];
        const d = [0, 1, 2].map((k) => b.at[k] - a.at[k]);
        const far = Math.hypot(d[0], d[1], d[2]) + 1e-5;
        const deep = R * 2.02 - far;
        if (deep <= 0) continue;
        const closing = [0, 1, 2].reduce((sum, k) => sum + ((b.speed[k] - a.speed[k]) * d[k]) / far, 0);
        const hit = closing < 0 ? -closing * 0.6 : 0;
        for (const k of [0, 1, 2]) {
          const n = d[k] / far;
          a.at[k] -= n * deep * 0.3;
          b.at[k] += n * deep * 0.3;
          a.speed[k] -= n * hit;
          b.speed[k] += n * hit;
        }
      }
    }
    for (const p of pieces) {
      for (const k of [0, 1, 2]) {
        p.speed[k] *= slow;
        p.at[k] += p.speed[k] * dt;
        p.spin[k] *= Math.exp(-dt * 1.2);
      }
      // They turn when touched and face the visitor again
      const r = p.mesh.rotation;
      r.x += (p.spin[0] - Math.sin(r.x) * 0.9) * dt;
      r.y += (p.spin[1] - Math.sin(r.y) * 0.9) * dt;
    }
  };

  const size = () => {
    const [w, h] = [canvas.clientWidth, canvas.clientHeight];
    if (!w || !h) return;
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    const wide = camera.aspect > 1.2;
    camera.position.z = (wide ? 9.2 : 11.5) * Math.sqrt(spread);
    camera.updateProjectionMatrix();
    halfH = Math.tan((camera.fov * Math.PI) / 360) * camera.position.z;
    halfW = halfH * camera.aspect;
    [pullX, pullY] = wide ? [0.75, 4.2] : [2.6, 1.9];
    clock.wake();
  };

  const place = () => {
    for (const p of pieces) {
      p.mesh.position.set(p.at[0], p.at[1], p.at[2]);
      p.mesh.scale.setScalar(1 - p.dim * 0.55 + (shown && p.medal === 'gold' ? 0.12 : 0));
    }
    renderer.render(scene, camera);
  };
  const clock = ticker(canvas, (seconds, now) => {
    left += seconds;
    while (left > 1 / 90) {
      step(1 / 90, now / 1000);
      left -= 1 / 90;
    }
    drag = [drag[0] * 0.9, drag[1] * 0.9];
    for (const p of pieces) if (shown && p.medal !== 'gold') p.dim += (1 - p.dim) * Math.min(1, seconds * 4);
    place();
    return !calm() && now - busy < 6000;
  });
  const touch = () => {
    busy = performance.now();
    clock.wake();
  };
  const move = (e: PointerEvent) => {
    if (calm()) return;
    const r = canvas.getBoundingClientRect();
    const now: [number, number] = [(((e.clientX - r.left) / r.width) * 2 - 1) * halfW, (1 - ((e.clientY - r.top) / r.height) * 2) * halfH];
    if (pointer) drag = [(now[0] - pointer[0]) * 40, (now[1] - pointer[1]) * 40];
    pointer = now;
    touch();
  };
  const off = (e: PointerEvent) => {
    if (e.type !== 'pointerup' || e.pointerType !== 'mouse') pointer = null;
  };

  size();
  for (let i = 0; i < 400; i++) step(1 / 90, 0);
  pieces.forEach((p) => p.speed.fill(0));
  touch();
  const resize = new ResizeObserver(size);
  resize.observe(canvas);
  const events = [
    ['pointermove', move],
    ['pointerdown', move],
    ['pointerleave', off],
    ['pointercancel', off],
    ['pointerup', off],
  ] as const;
  events.forEach(([name, act]) => canvas.addEventListener(name, act));

  return {
    reveal() {
      shown = true;
      if (calm()) pieces.forEach((p) => (p.dim = p.medal === 'gold' ? 0 : 1));
      touch();
    },
    destroy() {
      clock.stop();
      resize.disconnect();
      events.forEach(([name, act]) => canvas.removeEventListener(name, act));
      shapes.forEach((s) => s.dispose());
      [...Object.values(materials), ...Object.values(faces)].forEach((m) => m.dispose());
      environment.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
