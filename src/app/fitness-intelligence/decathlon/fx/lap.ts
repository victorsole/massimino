// Playable navigation: a runner on an athletics track, with a board for each country beside it.
// It runs to a board by itself, or the visitor steers it. three.js is fetched only when this event is opened.

import * as THREE from 'three';
import { calm, clamp, ticker } from '../motion';
import { PALETTE } from '../palette';

export interface Lap {
  /** Runs to a board, the short way round */
  send(index: number): void;
  /** Takes the arrow keys and the finger, or gives them back */
  steer(on: boolean): void;
  key(name: 'up' | 'down' | 'left' | 'right', down: boolean): void;
  destroy(): void;
}

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export function lap(canvas: HTMLCanvasElement, names: string[], pictures: Promise<HTMLCanvasElement>[], reached: (index: number) => void): Lap | null {
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  } catch {
    return null;
  }
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.NeutralToneMapping;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 0.5, 120);
  scene.add(new THREE.HemisphereLight('#FBF8F2', PALETTE.petrol, 1.9));
  const sun = new THREE.DirectionalLight('#fff1d2', 2.7);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -20, right: 20, top: 16, bottom: -16, near: 1, far: 50 });
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.03;
  scene.add(sun, sun.target);

  // ---- The track: two straights and two bends, passing in front of every board
  const n = names.length;
  const columns = Math.ceil(n / 2);
  const gap = 5.6;
  const boardX = (i: number) => ((i % columns) - (columns - 1) / 2) * gap * (i < columns ? 1 : -1);
  const L = ((columns - 1) / 2) * gap + 1.2;
  const [back, front] = [-3.2, 6.6];
  const bend = (front - back) / 2;
  const middle = (front + back) / 2;
  const length = 4 * L + 2 * Math.PI * bend;
  const onTrack = (where: number): [number, number] => {
    let s = ((where % length) + length) % length;
    if (s < 2 * L) return [-L + s, front];
    s -= 2 * L;
    if (s < Math.PI * bend) return [L + Math.sin(s / bend) * bend, middle + Math.cos(s / bend) * bend];
    s -= Math.PI * bend;
    if (s < 2 * L) return [L - s, back];
    s -= 2 * L;
    return [-L - Math.sin(s / bend) * bend, middle - Math.cos(s / bend) * bend];
  };
  /** x, z of the board, and where along the track its runner stops */
  const boards = names.map((_, i) => (i < columns ? [boardX(i), front - 2.7, boardX(i) + L] : [boardX(i), back - 2.7, 2 * L + Math.PI * bend + L - boardX(i)]));

  const material = (color: string, more: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...more });
  const add = (geometry: THREE.BufferGeometry, m: THREE.Material, at: [number, number, number], to: THREE.Object3D = scene) => {
    const mesh = new THREE.Mesh(geometry, m);
    mesh.position.set(...at);
    mesh.castShadow = mesh.receiveShadow = true;
    to.add(mesh);
    return mesh;
  };
  const pill = (r: number) => {
    const s = new THREE.Shape();
    s.moveTo(-L, -r);
    s.lineTo(L, -r);
    s.absarc(L, 0, r, -Math.PI / 2, Math.PI / 2, false);
    s.lineTo(-L, r);
    s.absarc(-L, 0, r, Math.PI / 2, Math.PI * 1.5, false);
    return s;
  };
  const flat = (geometry: THREE.BufferGeometry, m: THREE.Material, y: number) => {
    const mesh = new THREE.Mesh(geometry, m);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(0, y, middle);
    mesh.receiveShadow = true;
    scene.add(mesh);
  };
  const ring = (outer: number, inner: number) => {
    const s = pill(outer);
    s.holes.push(pill(inner));
    return new THREE.ShapeGeometry(s, 48);
  };
  flat(new THREE.ExtrudeGeometry(pill(bend + 5), { depth: 1.2, bevelEnabled: true, bevelSize: 0.25, bevelThickness: 0.25, bevelSegments: 4, curveSegments: 48 }), material('#5F8F72'), -1.45);
  flat(ring(bend + 1.25, bend - 1.25), material(PALETTE.track), 0.012);
  const chalk = material(PALETTE.cream);
  for (const r of [1.25, 0.42, -0.42, -1.25]) flat(ring(bend + r + 0.045, bend + r - 0.045), chalk, 0.016);

  // The podium in the middle of the field
  const steps: [number, number, string][] = [
    [0, 1.2, PALETTE.gold],
    [-1.3, 0.85, PALETTE.silver],
    [1.3, 0.6, PALETTE.bronze],
  ];
  for (const [x, h, colour] of steps) {
    add(new THREE.BoxGeometry(1.26, h, 1.2), chalk, [x, h / 2, middle - 0.6]);
    add(new THREE.CylinderGeometry(0.3, 0.3, 0.1, 32).rotateX(Math.PI / 2), material(colour, { metalness: 0.3, roughness: 0.4 }), [x, h * 0.58, middle + 0.02]);
  }
  // Trees round the outside
  const crown = new THREE.IcosahedronGeometry(0.75, 1);
  const trunk = new THREE.CylinderGeometry(0.09, 0.13, 0.7, 7);
  const [leaf, wood] = [material('#3F7558', { flatShading: true }), material('#7A5A3E')];
  for (let i = 0; i < 26; i++) {
    const [x, z] = [0, 1].map((k) => {
      const s = (i / 26) * length;
      const [px, pz] = onTrack(s);
      const dx = px - clamp(px, -L, L);
      const dz = pz - middle;
      const far = Math.hypot(dx, dz) || 1;
      return k ? pz + (dz / far) * 3.6 : px + (dx / far) * 3.6;
    });
    // None in front of the boards or of the visitor
    if (z > front || boards.some((b) => Math.abs(b[0] - x) < 2.9 && Math.abs(b[1] - z) < 2.4)) continue;
    const k = 0.8 + ((i * 37) % 10) / 22;
    add(trunk, wood, [x, 0.35, z]);
    add(crown, leaf, [x, 0.6 + 0.65 * k, z]).scale.setScalar(k);
  }

  // ---- The boards
  const texture = (image: HTMLCanvasElement) => {
    const t = new THREE.CanvasTexture(image);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  };
  const font = getComputedStyle(canvas.parentElement!).getPropertyValue('--font-inter-tight') || 'sans-serif';
  const signs = names.map((name, i) => {
    const group = new THREE.Group();
    group.position.set(boards[i][0], 0, boards[i][1]);
    scene.add(group);
    add(new THREE.BoxGeometry(3.9, 3.14, 0.2), chalk, [0, 2.12, -0.12], group);
    for (const x of [-1.4, 1.4]) add(new THREE.BoxGeometry(0.18, 0.9, 0.18), chalk, [x, 0.3, -0.12], group);
    const face = (h: number, y: number, m: THREE.MeshBasicMaterial) => {
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(3.66, h), m);
      mesh.position.set(0, y, -0.005);
      group.add(mesh);
    };
    const picture = new THREE.MeshBasicMaterial({ color: PALETTE.petrolLight, toneMapped: false });
    face(2.44, 2.35, picture);
    pictures[i]
      .then((image) => {
        if (gone) return;
        picture.map = texture(image);
        picture.color.set('#ffffff');
        picture.needsUpdate = true;
        clock.wake();
      })
      .catch(() => {}); // The name is enough
    const label = document.createElement('canvas');
    [label.width, label.height] = [768, 120];
    const g = label.getContext('2d')!;
    g.fillStyle = PALETTE.cream;
    g.fillRect(0, 0, 768, 120);
    g.fillStyle = PALETTE.petrol;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = `800 82px ${font}`;
    g.fillText(name, 384, 64, 720);
    face(0.572, 0.84, new THREE.MeshBasicMaterial({ map: texture(label), toneMapped: false }));
    const spot = new THREE.Mesh(new THREE.RingGeometry(0.85, 1.05, 48), new THREE.MeshBasicMaterial({ color: PALETTE.gold, transparent: true, opacity: 0.3 }));
    spot.rotation.x = -Math.PI / 2;
    spot.position.set(boards[i][0], 0.03, boards[i][1] + 2.7);
    scene.add(spot);
    return { group, spot, lit: 0, sunk: 0 };
  });

  // ---- The runner
  const runner = new THREE.Group();
  scene.add(runner);
  const [skin, shirt, shorts, shoes] = [material('#C98F68'), material(PALETTE.gold, { roughness: 0.5 }), material(PALETTE.petrol), material(PALETTE.cream)];
  add(new THREE.CapsuleGeometry(0.2, 0.42, 6, 16), shirt, [0, 1.16, 0], runner);
  add(new THREE.CapsuleGeometry(0.19, 0.12, 6, 16), shorts, [0, 0.86, 0], runner);
  add(new THREE.SphereGeometry(0.2, 24, 16), skin, [0, 1.78, 0.03], runner);
  add(new THREE.SphereGeometry(0.21, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.45), material('#3A2A22'), [0, 1.81, 0], runner);
  const limb = (x: number, y: number, thick: number, part: number, upper: THREE.Material, lower: THREE.Material, shoe: boolean) => {
    const top = new THREE.Group();
    top.position.set(x, y, 0);
    runner.add(top);
    add(new THREE.CapsuleGeometry(thick, part, 4, 10), upper, [0, -part / 2 - thick * 0.6, 0], top);
    const joint = new THREE.Group();
    joint.position.y = -part - thick * 1.2;
    top.add(joint);
    add(new THREE.CapsuleGeometry(thick * 0.85, part, 4, 10), lower, [0, -part / 2 - thick * 0.5, 0], joint);
    if (shoe) add(new THREE.BoxGeometry(0.13, 0.09, 0.27), shoes, [0, -part - thick * 1.1, 0.06], joint);
    return { top, joint };
  };
  const legs = [-0.11, 0.11].map((x) => limb(x, 0.84, 0.09, 0.27, shorts, skin, true));
  const arms = [-0.27, 0.27].map((x) => limb(x, 1.4, 0.065, 0.22, skin, skin, false));

  // ---- Running
  const [startX, startZ] = onTrack(L);
  const me = { x: startX, z: startZ, angle: Math.PI / 2, speed: 0, turn: 0, stride: 0 };
  let near = -1;
  let aim: { index: number; way: number } | null = null;
  let steering = false;
  const keys = { up: false, down: false, left: false, right: false };
  let finger: [number, number] | null = null;
  let overview = 1;
  let started = false;
  const eye = [me.x, me.z];
  let gone = false;
  let left = 0;

  const nearest = () => {
    let [best, far] = [0, Infinity];
    for (let s = 0; s < length; s += 0.25) {
      const [x, z] = onTrack(s);
      const d = (x - me.x) ** 2 + (z - me.z) ** 2;
      if (d < far) [best, far] = [s, d];
    }
    return best;
  };
  const mark = (index: number) => {
    if (index === near) return;
    near = index;
    reached(index);
  };

  const step = (dt: number) => {
    let push = 0;
    let turn = 0;
    let want: number | null = null;
    if (aim) {
      const s = nearest();
      const [x, z] = onTrack(boards[aim.index][2]);
      const far = Math.hypot(x - me.x, z - me.z);
      if (far < 0.55 || (far < 1.2 && Math.abs(me.speed) < 0.25)) {
        aim = null;
        me.speed *= 0.5;
      } else {
        const ahead = far < 2.2 ? [x, z] : onTrack(s + aim.way * 1.9);
        want = Math.atan2(ahead[0] - me.x, ahead[1] - me.z);
        push = far < 3 ? clamp(far / 3 - me.speed * 0.12, -0.6, 1) : 1;
      }
    } else if (finger) {
      const v = new THREE.Vector3(me.x, 0.8, me.z).project(camera);
      const dx = finger[0] - (v.x * canvas.clientWidth) / 2;
      const dy = finger[1] + (v.y * canvas.clientHeight) / 2;
      const far = Math.hypot(dx, dy);
      if (far > 26) {
        want = Math.atan2(dx, dy * 1.5);
        push = clamp(far / 130, 0.35, 1);
      }
    } else {
      push = Number(keys.up) - Number(keys.down) * 0.5;
      turn = Number(keys.left) - Number(keys.right);
      if (turn && !push) push = 0.25;
    }
    if (want !== null) {
      const off = wrap(want - me.angle);
      turn = clamp(off * 2.4, -1, 1);
      push *= 1 - 0.55 * Math.min(1, Math.abs(off));
    }
    me.speed += (push * 11 - me.speed * 1.75) * dt;
    me.turn += (turn - me.turn) * Math.min(1, dt * 9);
    me.angle = wrap(me.angle + me.turn * clamp(me.speed / 2.2, -1, 1) * 2.9 * dt);
    me.x += Math.sin(me.angle) * me.speed * dt;
    me.z += Math.cos(me.angle) * me.speed * dt;
    me.stride += me.speed * dt * 2.5;

    // The edge of the field, the boards and the podium stop the runner
    const outX = me.x - clamp(me.x, -L, L);
    const outZ = me.z - middle;
    const out = Math.hypot(outX, outZ);
    if (out > bend + 4.3) {
      me.x += outX * ((bend + 4.3) / out - 1);
      me.z = middle + outZ * ((bend + 4.3) / out);
      me.speed *= 0.9;
    }
    const block = (x: number, z: number, w: number, h: number) => {
      const [qx, qz] = [clamp(me.x, x - w, x + w), clamp(me.z, z - h, z + h)];
      const far = Math.hypot(me.x - qx, me.z - qz);
      if (far >= 0.5) return;
      const [nx, nz] = far ? [(me.x - qx) / far, (me.z - qz) / far] : [0, 1];
      me.x = qx + nx * 0.5;
      me.z = qz + nz * 0.5;
      me.speed *= 0.8;
    };
    boards.forEach(([x, z]) => block(x, z - 0.1, 1.9, 0.15));
    block(0, middle - 0.6, 1.95, 0.6);

    let [index, close] = [-1, 1.5];
    boards.forEach(([x, z], i) => {
      const far = Math.hypot(me.x - x, me.z - z - 2.7);
      if (far < close) [index, close] = [i, far];
    });
    mark(index);
  };

  const place = (k: number) => {
    const aspect = canvas.clientWidth / Math.max(1, canvas.clientHeight);
    overview += ((started ? 0 : 1) - overview) * k * 0.7;
    const close = aspect > 1.2 ? 1 : (1.2 / Math.max(0.45, aspect)) * 0.72 + 0.2;
    const whole = aspect > 1.2 ? 1 : Math.min(2.5, 1.72 / Math.max(0.6, aspect));
    eye[0] += (me.x + Math.sin(me.angle) * me.speed * 0.22 - eye[0]) * k;
    eye[1] += (me.z + Math.cos(me.angle) * me.speed * 0.16 - eye[1]) * k;
    const tx = eye[0] * (1 - overview);
    const tz = (eye[1] - 1.4) * (1 - overview) + (middle + 0.75) * overview;
    camera.position.set(tx, 8 * close * (1 - overview) + 21 * whole * overview, tz + 10.6 * close * (1 - overview) + 24 * whole * overview);
    camera.lookAt(tx, 0.9, tz - 0.2);
    const effort = clamp(me.speed / 5);
    runner.position.set(me.x, Math.abs(Math.sin(me.stride)) * 0.1 * effort, me.z);
    runner.rotation.set(0, me.angle, 0);
    runner.rotateX(effort * 0.16);
    legs.forEach((leg, i) => {
      const swing = Math.sin(me.stride + i * Math.PI);
      leg.top.rotation.x = -swing * 0.95 * effort;
      leg.joint.rotation.x = (0.15 + Math.max(0, Math.cos(me.stride + i * Math.PI)) * 1.5) * effort;
    });
    arms.forEach((arm, i) => {
      arm.top.rotation.x = Math.sin(me.stride + i * Math.PI) * 0.9 * effort;
      arm.joint.rotation.x = -0.25 - 1.3 * effort;
    });
    signs.forEach((sign, i) => {
      sign.lit += ((i === near ? 1 : 0) - sign.lit) * Math.min(1, k * 2.4);
      // A board sinks when the runner is behind it: the runner never disappears
      const behind = Math.abs(me.x - boards[i][0]) < 2.7 && me.z < boards[i][1] && me.z > boards[i][1] - 4.2 ? 1 : 0;
      sign.sunk += (behind - sign.sunk) * Math.min(1, k * 2.4);
      sign.group.position.y = sign.lit * 0.28 - sign.sunk * 3.5;
      (sign.spot.material as THREE.MeshBasicMaterial).opacity = 0.3 + 0.7 * sign.lit;
    });
    sun.position.set(tx - 7, 15, tz + 6);
    sun.target.position.set(tx, 0, tz - 1);
    renderer.render(scene, camera);
  };

  const clock = ticker(canvas, (seconds) => {
    left += seconds;
    while (left > 1 / 90) {
      step(1 / 90);
      left -= 1 / 90;
    }
    place(calm() ? 1 : Math.min(1, seconds * 3.2));
    return Boolean(aim || finger || Object.values(keys).some(Boolean)) || Math.abs(me.speed) > 0.02 || Math.abs(overview - (started ? 0 : 1)) > 0.003 || signs.some((s, i) => Math.abs(s.lit - (i === near ? 1 : 0)) > 0.01 || (s.sunk > 0.01 && s.sunk < 0.99));
  });

  const size = () => {
    const [w, h] = [canvas.clientWidth, canvas.clientHeight];
    if (!w || !h) return;
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    clock.wake();
  };
  const resize = new ResizeObserver(size);
  resize.observe(canvas);
  size();

  const point = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect();
    finger = [e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2];
    aim = null;
    clock.wake();
  };
  const down = (e: PointerEvent) => {
    if (!steering) return;
    canvas.setPointerCapture(e.pointerId);
    point(e);
  };
  const move = (e: PointerEvent) => {
    if (finger) point(e);
  };
  const up = () => {
    finger = null;
  };
  canvas.addEventListener('pointerdown', down);
  canvas.addEventListener('pointermove', move);
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);

  return {
    send(index) {
      started = true;
      if (calm()) {
        [me.x, me.z] = onTrack(boards[index][2]);
        me.angle = index < columns ? Math.PI / 2 : -Math.PI / 2;
        me.speed = 0;
        eye[0] = me.x;
        eye[1] = me.z;
        mark(index);
      } else {
        let far = (((boards[index][2] - nearest()) % length) + length) % length;
        if (far > length / 2) far -= length;
        aim = { index, way: Math.sign(far) || 1 };
      }
      clock.wake();
    },
    steer(on) {
      steering = on;
      if (on) started = true;
      else {
        finger = null;
        keys.up = keys.down = keys.left = keys.right = false;
      }
      clock.wake();
    },
    key(name, pressed) {
      if (!steering) return;
      keys[name] = pressed;
      if (pressed) aim = null;
      clock.wake();
    },
    destroy() {
      gone = true;
      clock.stop();
      resize.disconnect();
      scene.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return;
        o.geometry.dispose();
        (o.material as THREE.MeshBasicMaterial).map?.dispose();
        (o.material as THREE.Material).dispose();
      });
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
