// Particle shapes: a hundred people made of grains. The grains fly up, form the true number,
// and come back as the crowd with the right people lit.

import { calm, clamp, smooth, ticker } from '../motion';
import { PALETTE, rgb } from '../palette';
import { buffer, context, fit, program, release } from './gl';

const VERTEX = `
in vec4 a0; in vec3 a1; in vec2 s; // a0: place in the crowd and height of the surface; a1: place in the number; s: chance, person
uniform float uMorph,uTime,uLit,uYaw,uAspect,uScale,uSize,uPush; uniform vec2 uAt; uniform vec3 uOn,uOff; out vec3 vColour;
void main(){
  float k=clamp(uMorph*1.5-s.x*.5,0.,1.); k=k*k*(3.-2.*k); float air=sin(k*3.14159), r=s.x*43.7;
  vec3 p=mix(a0.xyz,a1,k);
  p+=vec3(sin(p.y*3.+r+uTime*.8),cos(p.x*2.7-r+uTime*.7),sin(p.x*2.3+r*2.))*air*(.14+.3*fract(s.x*91.7));
  float turn=uYaw+air*.7, c=cos(turn), n=sin(turn); p.xz=mat2(c,n,-n,c)*p.xz;
  vec2 d=p.xy-uAt; float l=length(d), push=uPush*exp(-l*l*26.); p.xy+=d/(l+.03)*push*.16; p.z+=push*.3;
  float z=3.4-p.z, lit=max(step(s.y+.5,uLit),smoothstep(.0,.6,k)*step(.5,uLit));
  float light=.62+.5*a0.w+.3*fract(s.x*17.3)*air; vColour=mix(uOff,uOn,lit)*light;
  gl_Position=vec4(p.x*uScale/uAspect,p.y*uScale,(z-1.)/6.*z,z); gl_PointSize=uSize*(.7+.6*fract(s.x*57.3))/z*3.4;
}`;
const FRAGMENT = `
in vec3 vColour; out vec4 o; void main(){ vec2 q=gl_PointCoord-.5; float r=length(q); if(r>.5) discard; o=vec4(vColour*(1.06-.8*r*r),1.); }`;

type Pen = (g: CanvasRenderingContext2D, w: number, h: number) => void;

/** Points spread evenly over a drawing: x and y from -1 to 1 of its height, and how high the surface stands (0 to 1) */
function points(pen: Pen, w: number, h: number, count: number, chance: () => number): [number, number, number][] {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [w, h];
  const g = canvas.getContext('2d', { willReadFrequently: true })!;
  pen(g, w, h);
  const pixels = g.getImageData(0, 0, w, h).data;
  const full = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && pixels[(y * w + x) * 4 + 3] > 110;
  const reach = Math.max(2, Math.round(h * 0.05));
  const inside: [number, number, number][] = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!full(x, y)) continue;
      // How far the nearest edge is, up to `reach`: the middle of a shape stands higher
      let far = 1;
      while (far < reach && full(x - far, y) && full(x + far, y) && full(x, y - far) && full(x, y + far)) far++;
      inside.push([x, y, Math.sqrt(1 - (1 - far / reach) ** 2)]);
    }
  }
  return Array.from({ length: count }, (_, i) => {
    const [x, y, up] = inside[Math.floor(((i + chance()) / count) * inside.length)];
    return [((x + chance()) / w - 0.5) * 2 * (w / h), (0.5 - (y + chance()) / h) * 2, up];
  });
}

const person: Pen = (g, w, h) => {
  g.beginPath();
  g.arc(w / 2, h * 0.16, h * 0.125, 0, 7);
  g.roundRect(w * 0.2, h * 0.34, w * 0.6, h * 0.33, w * 0.22);
  g.roundRect(w * 0.24, h * 0.5, w * 0.2, h * 0.46, w * 0.09);
  g.roundRect(w * 0.56, h * 0.5, w * 0.2, h * 0.46, w * 0.09);
  g.fill();
};

export interface Grains {
  light(people: number): void;
  reveal(people: number): void;
  destroy(): void;
}

/** Null when this device cannot draw it: the page then shows its own simple crowd */
export function grains(canvas: HTMLCanvasElement): Grains | null {
  const gl = context(canvas);
  if (!gl) return null;
  const box = canvas.parentElement!;
  const wide = box.clientWidth > 640;
  const [columns, rows] = wide ? [20, 5] : [10, 10];
  const each = wide ? 760 : 420;
  const total = each * 100;
  let seed = 7;
  const chance = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  // The people stand in rows, counted as one reads
  const [stepX, stepY] = wide ? [0.19, 0.44] : [0.19, 0.25];
  const high = wide ? 0.2 : 0.112;
  const [halfW, halfH] = [(columns * stepX) / 2, (rows * stepY) / 2];
  const crowd = new Float32Array(total * 4);
  const chances = new Float32Array(total * 2);
  const one = points(person, 60, 120, each * 5, chance);
  for (let i = 0; i < total; i++) {
    const who = Math.floor(i / each);
    const [x, y, up] = one[Math.floor(chance() * one.length)];
    crowd.set([((who % columns) - (columns - 1) / 2) * stepX + x * high, ((rows - 1) / 2 - Math.floor(who / columns)) * stepY + y * high, (chance() < 0.25 ? -1 : 1) * up * 0.045, up], i * 4);
    chances.set([chance(), who], i * 2);
  }

  let draw: ReturnType<typeof program>;
  try {
    draw = program(gl, VERTEX, FRAGMENT);
  } catch {
    release(gl);
    return null;
  }
  draw.use();
  gl.enable(gl.DEPTH_TEST);
  const attribute = (name: string, size: number, data: WebGLBuffer) => {
    gl.bindBuffer(gl.ARRAY_BUFFER, data);
    gl.enableVertexAttribArray(draw.a(name));
    gl.vertexAttribPointer(draw.a(name), size, gl.FLOAT, false, 0, 0);
  };
  attribute('a0', 4, buffer(gl, crowd));
  attribute('a1', 3, buffer(gl, new Float32Array(total * 3)));
  attribute('s', 2, buffer(gl, chances));
  gl.uniform3fv(draw.u('uOn'), rgb(PALETTE.gold));
  gl.uniform3fv(draw.u('uOff'), rgb(PALETTE.petrolLight));

  let lit = 0;
  let shown = 0;
  let morph = 0;
  let story = -1; // seconds since the answer, or -1
  let answer = 0;
  let yaw = 0;
  let yawGoal = 0;
  let push = 0;
  let pushGoal = 0;
  let at: [number, number] = [9, 9];

  const clock = ticker(canvas, (seconds, now) => {
    const resized = fit(canvas);
    if (resized) gl.viewport(0, 0, canvas.width, canvas.height);
    const aspect = canvas.width / canvas.height;
    const scale = Math.min((0.93 * 3.4 * aspect) / halfW, (0.9 * 3.4) / halfH);
    if (story >= 0) {
      story += seconds;
      morph = story < 3.4 ? smooth(story / 1.6) : 1 - smooth((story - 3.4) / 1.6);
      if (story > 1.6) lit = answer;
      if (story > 5.2) story = -1;
    }
    shown += clamp(lit - shown, -seconds * 220, seconds * 220);
    yaw += (yawGoal - yaw) * Math.min(1, seconds * 5);
    pushGoal *= 0.96;
    push += (pushGoal - push) * Math.min(1, seconds * 9);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const values = { uMorph: morph, uTime: now / 1000, uLit: shown, uYaw: yaw, uAspect: aspect, uScale: scale, uPush: push, uSize: ((scale / 3.4) * canvas.height * high * 0.5 * 3.1) / Math.sqrt(each) };
    for (const [name, value] of Object.entries(values)) gl.uniform1f(draw.u(name), value);
    gl.uniform2f(draw.u('uAt'), at[0], at[1]);
    gl.drawArrays(gl.POINTS, 0, total);
    return story >= 0 || Math.abs(lit - shown) > 0.01 || Math.abs(yawGoal - yaw) > 0.003 || push > 0.004;
  });

  const move = (e: PointerEvent) => {
    if (calm()) return;
    const r = canvas.getBoundingClientRect();
    const [x, y] = [((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2];
    const aspect = r.width / r.height;
    const scale = Math.min((0.93 * 3.4 * aspect) / halfW, (0.9 * 3.4) / halfH);
    at = [(x * aspect * 3.4) / scale, (y * 3.4) / scale];
    yawGoal = x * 0.28;
    pushGoal = Math.min(1, pushGoal + 0.2);
    clock.wake();
  };
  const leave = () => {
    yawGoal = 0;
    clock.wake();
  };
  const resize = new ResizeObserver(() => clock.wake());
  resize.observe(canvas);
  canvas.addEventListener('pointermove', move);
  canvas.addEventListener('pointerleave', leave);
  canvas.addEventListener('pointercancel', leave);

  return {
    light(people) {
      lit = people;
      clock.wake();
    },
    reveal(people) {
      answer = people;
      if (calm()) {
        lit = shown = people;
        clock.wake();
        return;
      }
      const font = getComputedStyle(box).getPropertyValue('--font-inter-tight') || 'sans-serif';
      const number = points(
        (g, w, h) => {
          g.font = `900 ${h * 1.15}px ${font}`;
          g.textAlign = 'center';
          g.textBaseline = 'alphabetic';
          g.fillText(String(people), w / 2, h * 0.92);
        },
        440,
        260,
        total,
        chance,
      );
      const size = Math.min(halfH * 0.86, halfW * 0.78);
      const places = new Float32Array(total * 3);
      number.forEach(([x, y, up], i) => places.set([x * size, y * size, (i % 4 ? 1 : -1) * up * 0.12], i * 3));
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer(gl, places));
      gl.vertexAttribPointer(draw.a('a1'), 3, gl.FLOAT, false, 0, 0);
      story = 0;
      clock.wake();
    },
    destroy() {
      clock.stop();
      resize.disconnect();
      canvas.removeEventListener('pointermove', move);
      canvas.removeEventListener('pointerleave', leave);
      canvas.removeEventListener('pointercancel', leave);
      release(gl);
    },
  };
}
