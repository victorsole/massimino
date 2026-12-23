// Curved carousel: pictures bent round the inside of a cylinder, with their reflection below.

import { calm, clamp, ticker } from '../motion';
import { buffer, context, fit, program, release, type Program } from './gl';

const SEGMENTS = 40;
const WIDE = 0.66; // the angle one picture takes
const STEP = WIDE * 1.09;
const EYE = 0.42;
const RATIO = 1.5;
const HIGH = WIDE / RATIO;
const GAP = HIGH * 0.07;

const VERTEX = `
in vec2 a; uniform float uAt,uIndex,uF,uAspect,uSpeed,uMirror; out vec2 v; out float vOff;
void main(){ float off=uIndex-uAt, angle=off*${STEP.toFixed(4)}+(a.x-.5)*${WIDE.toFixed(4)}+uSpeed*.05*cos((a.y-.5)*3.14159), R=1.+.1*smoothstep(0.,1.5,abs(off)), h=(a.y-.5)*${HIGH.toFixed(4)};
 if(uMirror>.5) h=-${(HIGH + GAP).toFixed(4)}-h; vec2 p=vec2(R*sin(angle),h+${(GAP / 2).toFixed(4)}); float z=R*cos(angle)+${EYE}; v=a; vOff=off; gl_Position=z<.05?vec4(2.,2.,2.,1.):vec4(p.x*uF,p.y*uF*uAspect+uF*uAspect*.035,(z-.1)/6.*z,z); }`;
const FRAGMENT = `
in vec2 v; in float vOff; out vec4 o; uniform sampler2D uT; uniform float uMirror,uReady; uniform vec2 uPoint;
void main(){ vec2 q=(v-.5)*vec2(${RATIO.toFixed(1)},1.), b=vec2(${RATIO.toFixed(1)},1.)*.5-.05, d=abs(q)-b; float s=length(max(d,0.))+min(max(d.x,d.y),0.)-.05, w=fwidth(s), m=1.-smoothstep(-w,w*.2,s); if(m<=0.) discard;
 float near=1.-smoothstep(0.,1.,abs(vOff)); vec2 uv=(v-.5)/1.06+.5+uPoint*.02*near-vec2(vOff*.05,0.); vec3 c=mix(vec3(.4,.5,.56),texture(uT,vec2(uv.x,1.-uv.y)).rgb,uReady); float g=dot(c,vec3(.3,.59,.11)); c=mix(vec3(g),c,mix(.75,1.,near))*mix(.55,1.,near);
 if(uMirror>.5) m*=.28*pow(clamp(1.-v.y*1.7,0.,1.),1.4); o=vec4(c*m,m); }`;

export interface Wheel {
  go(index: number): void;
  destroy(): void;
}

/** `turned` is told which picture is in the middle whenever that changes */
export function wheel(canvas: HTMLCanvasElement, pictures: Promise<HTMLCanvasElement>[], turned: (index: number) => void): Wheel | null {
  const gl = context(canvas);
  if (!gl) return null;
  const n = pictures.length;
  const mod = (i: number) => ((i % n) + n) % n;
  let draw: Program;
  try {
    draw = program(gl, VERTEX, FRAGMENT);
  } catch {
    release(gl);
    return null;
  }
  draw.use();
  const strip = new Float32Array((SEGMENTS + 1) * 4);
  for (let i = 0; i <= SEGMENTS; i++) strip.set([i / SEGMENTS, 0, i / SEGMENTS, 1], i * 4);
  buffer(gl, strip);
  gl.enableVertexAttribArray(draw.a('a'));
  gl.vertexAttribPointer(draw.a('a'), 2, gl.FLOAT, false, 0, 0);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

  let gone = false;
  const textures = pictures.map((picture) => {
    const t = { texture: gl.createTexture(), ready: 0 };
    picture
      .then((image) => {
        if (gone) return;
        gl.bindTexture(gl.TEXTURE_2D, t.texture);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        t.ready = 1;
        clock.wake();
      })
      .catch(() => {}); // The names below the wheel still work
    return t;
  });

  let at = 0;
  let goal = 0;
  let speed = 0;
  let f = 1;
  let step = 400; // pixels from one picture to the next
  let held: { x: number; at: number; far: number; time: number; last: number; speed: number } | null = null;
  const point = [0, 0];
  const pointGoal = [0, 0];
  let told = 0;
  const tell = () => {
    const now = mod(Math.round(goal));
    if (now !== told) turned((told = now));
  };

  const clock = ticker(canvas, (seconds) => {
    if (fit(canvas)) gl.viewport(0, 0, canvas.width, canvas.height);
    const [w, h] = [canvas.clientWidth, canvas.clientHeight];
    const share = w < 640 ? 0.8 : w < 1000 ? 0.62 : 0.48;
    f = Math.min((share * (Math.cos(WIDE / 2) + EYE)) / Math.sin(WIDE / 2), (((0.72 * 2 * (1 + EYE)) / HIGH) * (h / w)) / 1.12);
    step = ((w / 2) * f * Math.sin(STEP)) / (Math.cos(STEP) + EYE);
    if (held) speed *= 0.9;
    else if (calm()) [at, speed] = [goal, 0];
    else {
      speed += ((goal - at) * 90 - speed * 17) * seconds;
      at += speed * seconds;
    }
    for (const i of [0, 1]) point[i] += (pointGoal[i] - point[i]) * Math.min(1, seconds * 6);
    const rest = !held && Math.abs(goal - at) < 5e-4 && Math.abs(speed) < 5e-3 && Math.abs(pointGoal[0] - point[0]) + Math.abs(pointGoal[1] - point[1]) < 0.004;
    if (rest) [at, speed] = [goal, 0];
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform1f(draw.u('uAt'), at);
    gl.uniform1f(draw.u('uF'), f);
    gl.uniform1f(draw.u('uAspect'), w / h);
    gl.uniform1f(draw.u('uSpeed'), clamp(speed, -6, 6));
    gl.uniform2f(draw.u('uPoint'), point[0], point[1]);
    for (const mirror of [1, 0]) {
      gl.uniform1f(draw.u('uMirror'), mirror);
      for (const off of [-3, 3, -2, 2, -1, 1, 0]) {
        const i = Math.round(at) + off;
        if (Math.abs(i - at) * STEP > 1.9) continue;
        const t = textures[mod(i)];
        gl.uniform1f(draw.u('uIndex'), i);
        gl.uniform1f(draw.u('uReady'), t.ready);
        gl.bindTexture(gl.TEXTURE_2D, t.texture);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, (SEGMENTS + 1) * 2);
      }
    }
    return !rest;
  });

  const go = (i: number) => {
    goal = i;
    tell();
    clock.wake();
  };
  const down = (e: PointerEvent) => {
    if (e.button) return;
    held = { x: e.clientX, at, far: 0, time: e.timeStamp, last: e.clientX, speed: 0 };
    canvas.setPointerCapture(e.pointerId);
    clock.wake();
  };
  const move = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect();
    if (e.pointerType === 'mouse' && !calm()) [pointGoal[0], pointGoal[1]] = [((e.clientX - r.left) / r.width - 0.5) * 2, (0.5 - (e.clientY - r.top) / r.height) * 2];
    if (held) {
      const seconds = Math.max(1, e.timeStamp - held.time) / 1000;
      held.far = Math.max(held.far, Math.abs(e.clientX - held.x));
      held.speed = held.speed * 0.6 - ((e.clientX - held.last) / step / seconds) * 0.4;
      [held.time, held.last] = [e.timeStamp, e.clientX];
      at = held.at - (e.clientX - held.x) / step;
      speed = held.speed;
      goal = Math.round(at);
      tell();
    }
    clock.wake();
  };
  const up = (e: PointerEvent) => {
    if (!held) return;
    const h = held;
    held = null;
    if (e.type === 'pointerup' && h.far < 6) {
      // A press on a picture at the side brings it to the middle
      const r = canvas.getBoundingClientRect();
      const x = e.clientX - r.left - r.width / 2;
      if (Math.abs(x) > step / 2) go(goal + Math.sign(x));
    } else {
      speed = e.timeStamp - h.time > 80 ? 0 : clamp(h.speed, -9, 9);
      go(clamp(Math.round(at + speed * 0.16), Math.floor(h.at) - 2, Math.ceil(h.at) + 2));
    }
    clock.wake();
  };
  const leave = () => {
    pointGoal.fill(0);
    clock.wake();
  };
  const resize = new ResizeObserver(() => clock.wake());
  resize.observe(canvas);
  canvas.addEventListener('pointerdown', down);
  canvas.addEventListener('pointermove', move);
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('pointerleave', leave);
  return {
    // The short way round
    go(index) {
      const now = mod(Math.round(goal));
      let turn = index - now;
      if (turn > n / 2) turn -= n;
      if (turn < -n / 2) turn += n;
      go(Math.round(goal) + turn);
    },
    destroy() {
      gone = true;
      clock.stop();
      resize.disconnect();
      release(gl);
    },
  };
}
