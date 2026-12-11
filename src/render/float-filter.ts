/** Verify actual RGBA32F filtering; older iOS advertises the extension even
 * when the format is not filterable (WebKit 252359). Call on a fresh context,
 * before renderer setup. Only an RGBA8 render target/readback is required. */
export function supportsFloatFiltering(g: WebGL2RenderingContext): boolean {
  if (!g.getExtension("OES_texture_float_linear")) return false;
  const shaders: WebGLShader[] = [];
  const program = g.createProgram(), input = g.createTexture(), output = g.createTexture();
  const fbo = g.createFramebuffer(), vao = g.createVertexArray();
  try {
    if (!program || !input || !output || !fbo || !vao) return false;
    for (const [type, source] of [
      [g.VERTEX_SHADER, `#version 300 es
void main(){vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));gl_Position=vec4(p*2.-1.,0,1);}`],
      [g.FRAGMENT_SHADER, `#version 300 es
precision highp float;
uniform highp sampler2D source;
out vec4 color;
void main(){color=texture(source,vec2(gl_FragCoord.x/4.,.5))*.125+.5;}`],
    ] as const) {
      const shader = g.createShader(type);
      if (!shader) return false;
      shaders.push(shader); g.shaderSource(shader, source); g.compileShader(shader);
      if (!g.getShaderParameter(shader, g.COMPILE_STATUS)) return false;
      g.attachShader(program, shader);
    }
    g.linkProgram(program);
    if (!g.getProgramParameter(program, g.LINK_STATUS)) return false;
    g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, input);
    g.texImage2D(g.TEXTURE_2D, 0, g.RGBA32F, 2, 1, 0, g.RGBA, g.FLOAT,
      new Float32Array([-2, 0, 2, 4, 2, 4, -2, 0]));
    for (const k of [g.TEXTURE_MIN_FILTER, g.TEXTURE_MAG_FILTER]) g.texParameteri(g.TEXTURE_2D, k, g.LINEAR);
    for (const k of [g.TEXTURE_WRAP_S, g.TEXTURE_WRAP_T]) g.texParameteri(g.TEXTURE_2D, k, g.CLAMP_TO_EDGE);
    g.bindTexture(g.TEXTURE_2D, output);
    g.texImage2D(g.TEXTURE_2D, 0, g.RGBA8, 4, 1, 0, g.RGBA, g.UNSIGNED_BYTE, null);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.NEAREST);
    g.bindFramebuffer(g.FRAMEBUFFER, fbo);
    g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, output, 0);
    if (g.checkFramebufferStatus(g.FRAMEBUFFER) !== g.FRAMEBUFFER_COMPLETE) return false;
    g.bindTexture(g.TEXTURE_2D, input); g.bindVertexArray(vao); g.useProgram(program);
    g.uniform1i(g.getUniformLocation(program, "source"), 0); g.viewport(0, 0, 4, 1);
    g.disable(g.BLEND); g.disable(g.DEPTH_TEST); g.disable(g.SCISSOR_TEST);
    g.drawArrays(g.TRIANGLES, 0, 3);
    const pixel = new Uint8Array(16);
    g.readPixels(0, 0, 4, 1, g.RGBA, g.UNSIGNED_BYTE, pixel);
    const expected = [64, 128, 191, 255, 96, 159, 159, 223, 159, 223, 96, 159, 191, 255, 64, 128];
    return g.getError() === g.NO_ERROR && expected.every((value, i) => Math.abs(pixel[i] - value) <= 1);
  } catch {
    return false;
  } finally {
    g.bindFramebuffer(g.FRAMEBUFFER, null); g.bindVertexArray(null); g.useProgram(null);
    g.bindTexture(g.TEXTURE_2D, null);
    g.deleteFramebuffer(fbo); g.deleteVertexArray(vao);
    g.deleteTexture(input); g.deleteTexture(output); g.deleteProgram(program);
    for (const shader of shaders) g.deleteShader(shader);
  }
}
