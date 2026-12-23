// Water: a small real simulation of waves over a drawn swimming pool. The level is the guess.

import { calm, ticker } from '../motion';
import { PALETTE, rgb } from '../palette';
import { context, fit, program, release, type Program } from './gl';

const VERTEX = `in vec2 a; out vec2 v; void main(){ v=a*.5+.5; gl_Position=vec4(a,0.,1.); }`;
// r: height of the wave, g: its speed
const WAVES = `
in vec2 v; out vec4 o; uniform sampler2D uT; uniform vec2 uPx,uAt; uniform float uAspect,uForce,uRadius,uLevel;
void main(){ vec2 c=texture(uT,v).rg; float s=texture(uT,v+vec2(uPx.x,0.)).r+texture(uT,v-vec2(uPx.x,0.)).r+texture(uT,v+vec2(0.,uPx.y)).r+texture(uT,v-vec2(0.,uPx.y)).r;
 float speed=(c.g+(s*.25-c.r)*1.7)*.986, h=(c.r+speed)*.996; if(uForce!=0.){ vec2 d=(v-uAt)*vec2(uAspect,1.); h-=uForce*exp(-dot(d,d)/(uRadius*uRadius)); } float w=smoothstep(uLevel+.01,uLevel-.02,v.y); o=vec4(h*w,speed*w,0.,1.); }`;
const SHOW = `
in vec2 v; out vec4 o; uniform sampler2D uT; uniform vec2 uPx; uniform float uAspect,uLevel,uTime; uniform vec3 uWall,uLine,uDeep,uShallow,uRed;
vec3 wall(vec2 p){ vec2 t=vec2(p.x*uAspect,p.y)*12.; vec2 g=abs(fract(t)-.5); float joint=smoothstep(.485,.46,max(g.x,g.y)); vec3 c=mix(uLine,uWall,joint);
 c*=.96+.05*fract(sin(dot(floor(t),vec2(12.99,78.2)))*437.5); float lane=abs(fract(p.x*uAspect*1.1+.5)-.5); c=mix(uDeep*.8,c,smoothstep(.028,.034,lane)); return c; }
void main(){ float l=texture(uT,v-vec2(uPx.x,0.)).r,r=texture(uT,v+vec2(uPx.x,0.)).r,d=texture(uT,v-vec2(0.,uPx.y)).r,u=texture(uT,v+vec2(0.,uPx.y)).r; vec2 g=vec2(r-l,u-d);
 float top=uLevel+texture(uT,vec2(v.x,max(0.,uLevel-.03))).r*.05+.0025*sin(v.x*uAspect*16.+uTime*2.); vec3 c=wall(v);
 if(v.y<top&&uLevel>.001){ float deep=clamp((top-v.y)*1.5,0.,1.); vec2 q=v+g*.3+vec2(sin(v.y*24.+uTime*1.3),cos(v.x*uAspect*18.+uTime))*.0035; c=wall(q)*mix(uShallow,uDeep,deep)*1.35;
  float web=abs(sin(v.x*uAspect*17.+sin(v.y*13.+uTime)*2.)+sin(v.y*19.+sin(v.x*uAspect*11.-uTime*.8)*2.)); c+=vec3(.9,1.,1.)*pow(max(0.,1.-web*.75),5.)*.3*(1.-deep*.6);
  vec3 n=normalize(vec3(-g*12.,1.)); float s=pow(max(dot(n,normalize(vec3(-.35,.5,.8))),0.),50.)-pow(.8/1.0065,50.); c+=c*clamp(g.y*5.,-.5,.9)+vec3(1.,.97,.9)*max(s,0.)*.8; c=mix(vec3(1.),c,smoothstep(0.,.007,top-v.y)); }
 o=vec4(c,1.); }`;

export interface Water {
  level(share: number): void;
  destroy(): void;
}

export function water(canvas: HTMLCanvasElement): Water | null {
  const gl = context(canvas, false);
  if (!gl) return null;
  if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) return null;
  gl.getExtension('OES_texture_float_linear');
  let waves: Program;
  let show: Program;
  try {
    waves = program(gl, VERTEX, WAVES);
    show = program(gl, VERTEX, SHOW);
  } catch {
    release(gl);
    return null;
  }
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  for (const p of [waves, show]) {
    gl.enableVertexAttribArray(p.a('a'));
    gl.vertexAttribPointer(p.a('a'), 2, gl.FLOAT, false, 0, 0);
  }

  let [gridW, gridH] = [0, 0];
  let fields: { texture: WebGLTexture; frame: WebGLFramebuffer }[] = [];
  const grid = () => {
    fields.forEach((f) => {
      gl.deleteTexture(f.texture);
      gl.deleteFramebuffer(f.frame);
    });
    const k = 300 / Math.max(canvas.width, canvas.height);
    [gridW, gridH] = [Math.max(2, Math.round(canvas.width * k)), Math.max(2, Math.round(canvas.height * k))];
    fields = [0, 1].map(() => {
      const texture = gl.createTexture()!;
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, gridW, gridH, 0, gl.RGBA, gl.HALF_FLOAT, null);
      for (const [name, value] of [
        [gl.TEXTURE_MIN_FILTER, gl.LINEAR],
        [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
        [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
        [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
      ])
        gl.texParameteri(gl.TEXTURE_2D, name, value);
      const frame = gl.createFramebuffer()!;
      gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
      gl.clearColor(0, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
      return { texture, frame };
    });
  };

  let goal = 0;
  let level = 0;
  let busy = 0;
  let left = 0;
  const drops: [number, number, number, number][] = [];
  const drop = (x: number, y: number, force: number, radius: number) => {
    if (drops.length < 6) drops.push([x, y, force, radius]);
    busy = performance.now();
    clock.wake();
  };
  const step = (d?: [number, number, number, number]) => {
    waves.use();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fields[1].frame);
    gl.viewport(0, 0, gridW, gridH);
    gl.bindTexture(gl.TEXTURE_2D, fields[0].texture);
    gl.uniform2f(waves.u('uPx'), 1 / gridW, 1 / gridH);
    gl.uniform1f(waves.u('uAspect'), gridW / gridH);
    gl.uniform1f(waves.u('uLevel'), level);
    gl.uniform1f(waves.u('uForce'), d ? d[2] : 0);
    gl.uniform1f(waves.u('uRadius'), d ? d[3] : 1);
    gl.uniform2f(waves.u('uAt'), d ? d[0] : 0, d ? d[1] : 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    fields.reverse();
  };

  const clock = ticker(canvas, (seconds, now) => {
    if (fit(canvas) || !fields.length) grid();
    const old = level;
    level += (goal - level) * (calm() ? 1 : Math.min(1, seconds * 5));
    // A level that rises or falls stirs the surface
    if (Math.abs(level - old) > 0.002 && !calm() && Math.random() < 0.35) drop(Math.random(), Math.max(0.02, level - 0.05), 0.16, 0.03);
    left = calm() ? 0 : left + seconds;
    while (left >= 1 / 90) {
      step(drops.shift());
      left -= 1 / 90;
    }
    show.use();
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.bindTexture(gl.TEXTURE_2D, fields[0].texture);
    gl.uniform2f(show.u('uPx'), 1 / gridW, 1 / gridH);
    gl.uniform1f(show.u('uAspect'), canvas.width / canvas.height);
    gl.uniform1f(show.u('uLevel'), level);
    gl.uniform1f(show.u('uTime'), calm() ? 0 : now / 1000);
    gl.uniform3fv(show.u('uWall'), rgb('#E9EEEA'));
    gl.uniform3fv(show.u('uLine'), rgb('#C3D2D5'));
    gl.uniform3fv(show.u('uDeep'), rgb(PALETTE.petrolMid));
    gl.uniform3fv(show.u('uShallow'), rgb(PALETTE.water));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    return !calm() && (Math.abs(goal - level) > 0.0005 || now - busy < 5000);
  });

  let last: [number, number] = [0, 0];
  const touch = (e: PointerEvent) => {
    if (calm()) return;
    const r = canvas.getBoundingClientRect();
    const [x, y] = [(e.clientX - r.left) / r.width, 1 - (e.clientY - r.top) / r.height];
    const moved = Math.hypot((x - last[0]) * r.width, (y - last[1]) * r.height);
    if (y > level || (e.type === 'pointermove' && moved < 9)) return;
    last = [x, y];
    if (e.type === 'pointerdown') drop(x, y, 0.6, 0.034);
    else drop(x, y, Math.min(0.4, 0.11 + moved / 220), 0.02);
  };
  const resize = new ResizeObserver(() => clock.wake());
  resize.observe(canvas);
  canvas.addEventListener('pointermove', touch);
  canvas.addEventListener('pointerdown', touch);
  return {
    level(share) {
      goal = share;
      busy = performance.now();
      clock.wake();
    },
    destroy() {
      clock.stop();
      resize.disconnect();
      canvas.removeEventListener('pointermove', touch);
      canvas.removeEventListener('pointerdown', touch);
      release(gl);
    },
  };
}
