/** False on a device without WebGL. The maps need it: without this check their error takes the whole page away. */
export function canDrawMaps(): boolean {
  const gl = document.createElement('canvas').getContext('webgl2') ?? document.createElement('canvas').getContext('webgl');
  gl?.getExtension('WEBGL_lose_context')?.loseContext();
  return Boolean(gl);
}
