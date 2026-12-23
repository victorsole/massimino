/** The small part of WebGL that the crowd, the wheel and the pool share */
export interface Program {
  use(): void;
  /** Where a uniform or an attribute lives */
  u(name: string): WebGLUniformLocation | null;
  a(name: string): number;
}

export function context(canvas: HTMLCanvasElement, alpha = true): WebGL2RenderingContext | null {
  return canvas.getContext('webgl2', { alpha, antialias: true, premultipliedAlpha: true });
}

export function program(gl: WebGL2RenderingContext, vertex: string, fragment: string): Program {
  const p = gl.createProgram()!;
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, `#version 300 es\nprecision highp float;\n${source}`);
    gl.compileShader(shader);
    gl.attachShader(p, shader);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? 'The shaders do not link');
  const places = new Map<string, WebGLUniformLocation | null>();
  return {
    use: () => gl.useProgram(p),
    u: (name) => {
      if (!places.has(name)) places.set(name, gl.getUniformLocation(p, name));
      return places.get(name)!;
    },
    a: (name) => gl.getAttribLocation(p, name),
  };
}

export function buffer(gl: WebGL2RenderingContext, data: Float32Array): WebGLBuffer {
  const b = gl.createBuffer()!;
  gl.bindBuffer(gl.ARRAY_BUFFER, b);
  gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
  return b;
}

/** Fits the canvas to its box. True when the size changed. */
export function fit(canvas: HTMLCanvasElement): boolean {
  const d = Math.min(devicePixelRatio || 1, 2);
  const [w, h] = [Math.round(canvas.clientWidth * d), Math.round(canvas.clientHeight * d)];
  if (canvas.width === w && canvas.height === h) return false;
  canvas.width = w;
  canvas.height = h;
  return true;
}

/** Gives the memory of the graphics card back at once: a page may hold only a few of these */
export const release = (gl: WebGL2RenderingContext) => gl.getExtension('WEBGL_lose_context')?.loseContext();
