import { CropMode, INSTAX_FORMATS, InstaxFormatId } from '../constants/instaxFormats';
import { getImageQualitySpec, useSettingsStore } from '../store/settingsStore';
import { Quad, computeDestToSrcHomography } from './homography';
import { NEUTRAL_WB_GAINS, WhiteBalanceGains } from './autoWhiteBalance';

export interface EnhanceParams {
  autoWhiteBalance: boolean;
  wbGains: WhiteBalanceGains;
  /** -1.0 to +1.0 */
  exposure: number;
  /** -1.0 to +1.0 */
  contrast: number;
  /** -1.0 to +1.0 */
  warmth: number;
  /** -1.0 to +1.0 */
  saturation: number;
  /** 0.0 to 1.0 edge-preserving smart sharpen */
  sharpen: number;
  /** 0.0 to 1.0 subtle shadow lift for Instax dark areas */
  shadowLift: number;
  /** 0.0 to 1.0 anti-glare & dehaze for glossy Instax plastic film */
  dehaze?: number;
  /** True for horizontal/landscape Mini or Square Chekis (swaps output width/height) */
  landscape?: boolean;
  /** Clockwise output rotation in degrees (0, 90, 180, 270) */
  rotation?: 0 | 90 | 180 | 270;
}

export const DEFAULT_ENHANCE_PARAMS: EnhanceParams = {
  autoWhiteBalance: true,
  wbGains: NEUTRAL_WB_GAINS,
  exposure: 0.06,
  contrast: 0.08,
  warmth: 0,
  saturation: 0.06,
  sharpen: 0.28,
  shadowLift: 0.14,
  dehaze: 0.12,
  landscape: false,
  rotation: 0,
};

function rotateQuadCW(quad: Quad, rotation: 0 | 90 | 180 | 270): Quad {
  const [tl, tr, br, bl] = quad;
  if (rotation === 90) return [bl, tl, tr, br];
  if (rotation === 180) return [br, bl, tl, tr];
  if (rotation === 270) return [tr, br, bl, tl];
  return quad;
}

const VERTEX_SHADER = `#version 300 es
in vec2 a_pos;
out vec2 v_uv;
void main() {
  // Map clip-space [-1..1] to UV [0..1] with top-left origin (v=0 at top)
  v_uv = vec2(a_pos.x * 0.5 + 0.5, 0.5 - a_pos.y * 0.5);
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`;

const FRAGMENT_SHADER = `#version 300 es
precision highp float;

in vec2 v_uv;
out vec4 outColor;

uniform sampler2D u_image;
uniform mat3 u_homography;
uniform vec2 u_texelSize;
uniform vec3 u_wbGains;
uniform float u_exposure;
uniform float u_contrast;
uniform float u_warmth;
uniform float u_saturation;
uniform float u_sharpen;
uniform float u_shadowLift;
uniform float u_dehaze;

vec2 warpUV(vec2 uv) {
  vec3 p = u_homography * vec3(uv, 1.0);
  return p.xy / p.z;
}

vec3 sampleWarped(vec2 uv) {
  vec2 src = warpUV(uv);
  if (src.x < 0.0 || src.x > 1.0 || src.y < 0.0 || src.y > 1.0) {
    return vec3(1.0);
  }
  return texture(u_image, src).rgb;
}

void main() {
  vec3 col = sampleWarped(v_uv);

  // 1. Edge-preserving smart sharpen (avoids amplifying flat skin/background noise)
  if (u_sharpen > 0.001) {
    vec2 dx = vec2(u_texelSize.x, 0.0);
    vec2 dy = vec2(0.0, u_texelSize.y);
    vec3 blur = (
      sampleWarped(v_uv - dx) +
      sampleWarped(v_uv + dx) +
      sampleWarped(v_uv - dy) +
      sampleWarped(v_uv + dy)
    ) * 0.25;
    vec3 detail = col - blur;
    float edgeMag = length(detail);
    float edgeWeight = smoothstep(0.012, 0.075, edgeMag);
    col = col + detail * (u_sharpen * 1.35 * edgeWeight);
  }

  // 2. Anti-glare & local dehaze (cuts glossy Instax plastic veiling haze)
  if (u_dehaze > 0.001) {
    vec2 r1 = u_texelSize * 3.5;
    vec3 wideBlur = (
      sampleWarped(v_uv + vec2(r1.x, 0.0)) +
      sampleWarped(v_uv - vec2(r1.x, 0.0)) +
      sampleWarped(v_uv + vec2(0.0, r1.y)) +
      sampleWarped(v_uv - vec2(0.0, r1.y)) +
      sampleWarped(v_uv + r1) +
      sampleWarped(v_uv - r1) +
      sampleWarped(v_uv + vec2(r1.x, -r1.y)) +
      sampleWarped(v_uv + vec2(-r1.x, r1.y))
    ) * 0.125;

    // Dark-channel haze estimate: glossy white glare raises min(R,G,B) across a region
    float darkCh = min(wideBlur.r, min(wideBlur.g, wideBlur.b));
    float hazeAmt = smoothstep(0.18, 0.82, darkCh) * (1.0 - smoothstep(0.86, 0.99, darkCh));
    float strength = u_dehaze * 0.42;
    // Remove mild veiling glare while protecting pure white card borders
    col = (col - vec3(hazeAmt * strength * 0.35)) / max(0.65, 1.0 - hazeAmt * strength * 0.35);
    // Boost local micro-contrast (clarity)
    col = col + (col - wideBlur) * (u_dehaze * 0.38);
  }

  // 3. White-border Auto White Balance
  col *= u_wbGains;

  // 4. Exposure
  col *= pow(2.0, u_exposure * 0.85);

  // 5. Shadow lift (recovers dark Instax shadows without washing out highlights)
  if (u_shadowLift > 0.001) {
    float luma = dot(col, vec3(0.299, 0.587, 0.114));
    float shadowMask = pow(1.0 - clamp(luma, 0.0, 1.0), 2.2);
    col += col * shadowMask * (u_shadowLift * 0.65) + vec3(shadowMask * u_shadowLift * 0.04);
  }

  // 6. Warmth (temperature shift)
  col.r *= (1.0 + u_warmth * 0.14);
  col.b *= (1.0 - u_warmth * 0.14);

  // 7. Contrast around mid-gray
  float c = 1.0 + u_contrast * 0.45;
  col = (col - 0.5) * c + 0.5;

  // 8. Saturation
  float luma2 = dot(col, vec3(0.299, 0.587, 0.114));
  col = mix(vec3(luma2), col, 1.0 + u_saturation * 0.65);

  outColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;

export class WebGLChekiRenderer {
  private canvas: HTMLCanvasElement;
  private gl: WebGL2RenderingContext;
  private program: WebGLProgram;
  private texture: WebGLTexture | null = null;
  private vao: WebGLVertexArrayObject | null = null;
  private uniforms: Record<string, WebGLUniformLocation | null> = {};

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl2', {
      preserveDrawingBuffer: true,
      antialias: true,
      alpha: false,
    });
    if (!gl) {
      throw new Error('WebGL2 is not supported on this browser');
    }
    this.gl = gl;
    this.program = this.createProgram(VERTEX_SHADER, FRAGMENT_SHADER);
    this.initGeometry();
    this.cacheUniforms();
  }

  private compileShader(type: number, source: string): WebGLShader {
    const shader = this.gl.createShader(type);
    if (!shader) throw new Error('Failed to create shader');
    this.gl.shaderSource(shader, source);
    this.gl.compileShader(shader);
    if (!this.gl.getShaderParameter(shader, this.gl.COMPILE_STATUS)) {
      const log = this.gl.getShaderInfoLog(shader);
      this.gl.deleteShader(shader);
      throw new Error(`Shader compile error: ${log}`);
    }
    return shader;
  }

  private createProgram(vsSource: string, fsSource: string): WebGLProgram {
    const vs = this.compileShader(this.gl.VERTEX_SHADER, vsSource);
    const fs = this.compileShader(this.gl.FRAGMENT_SHADER, fsSource);
    const program = this.gl.createProgram();
    if (!program) throw new Error('Failed to create WebGL program');
    this.gl.attachShader(program, vs);
    this.gl.attachShader(program, fs);
    this.gl.linkProgram(program);
    if (!this.gl.getProgramParameter(program, this.gl.LINK_STATUS)) {
      const log = this.gl.getProgramInfoLog(program);
      throw new Error(`Program link error: ${log}`);
    }
    this.gl.deleteShader(vs);
    this.gl.deleteShader(fs);
    return program;
  }

  private initGeometry() {
    const gl = this.gl;
    this.vao = gl.createVertexArray();
    gl.bindVertexArray(this.vao);

    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW
    );

    const posLoc = gl.getAttribLocation(this.program, 'a_pos');
    gl.enableVertexAttribArray(posLoc);
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
  }

  private cacheUniforms() {
    const names = [
      'u_image',
      'u_homography',
      'u_texelSize',
      'u_wbGains',
      'u_exposure',
      'u_contrast',
      'u_warmth',
      'u_saturation',
      'u_sharpen',
      'u_shadowLift',
      'u_dehaze',
    ];
    for (const name of names) {
      this.uniforms[name] = this.gl.getUniformLocation(this.program, name);
    }
  }

  public setSourceImage(source: HTMLImageElement | HTMLCanvasElement | ImageBitmap) {
    const gl = this.gl;
    if (this.texture) {
      gl.deleteTexture(this.texture);
    }
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    this.texture = tex;
  }

  public render(
    quad: Quad,
    formatId: InstaxFormatId,
    cropMode: CropMode,
    params: EnhanceParams,
    scaleFactor = 1
  ) {
    if (!this.texture) return;
    const gl = this.gl;
    const spec = INSTAX_FORMATS[formatId];
    const baseRes = cropMode === 'full' ? spec.fullResolution : spec.photoResolution;
    const rot = params.rotation ?? 0;
    const swapDims = Boolean(params.landscape) !== (rot === 90 || rot === 270);
    const outBaseW = swapDims ? baseRes.height : baseRes.width;
    const outBaseH = swapDims ? baseRes.width : baseRes.height;
    const width = Math.max(1, Math.round(outBaseW * scaleFactor));
    const height = Math.max(1, Math.round(outBaseH * scaleFactor));

    if (this.canvas.width !== width || this.canvas.height !== height) {
      this.canvas.width = width;
      this.canvas.height = height;
    }

    const dstRect =
      cropMode === 'full'
        ? { uMin: 0, vMin: 0, uMax: 1, vMax: 1 }
        : spec.photoWindowUV;

    const effectiveQuad = rotateQuadCW(quad, rot);
    const H = computeDestToSrcHomography(effectiveQuad, dstRect);
    const wb = params.autoWhiteBalance ? params.wbGains : NEUTRAL_WB_GAINS;

    gl.viewport(0, 0, width, height);
    gl.useProgram(this.program);
    gl.bindVertexArray(this.vao);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    gl.uniform1i(this.uniforms.u_image, 0);
    gl.uniformMatrix3fv(this.uniforms.u_homography, false, H);
    gl.uniform2f(this.uniforms.u_texelSize, 1 / width, 1 / height);
    gl.uniform3f(this.uniforms.u_wbGains, wb.r, wb.g, wb.b);
    gl.uniform1f(this.uniforms.u_exposure, params.exposure);
    gl.uniform1f(this.uniforms.u_contrast, params.contrast);
    gl.uniform1f(this.uniforms.u_warmth, params.warmth);
    gl.uniform1f(this.uniforms.u_saturation, params.saturation);
    gl.uniform1f(this.uniforms.u_sharpen, params.sharpen);
    gl.uniform1f(this.uniforms.u_shadowLift, params.shadowLift);
    gl.uniform1f(this.uniforms.u_dehaze, params.dehaze ?? 0);

    gl.drawArrays(gl.TRIANGLES, 0, 6);
    gl.bindVertexArray(null);
  }

  public dispose(releaseContext = true) {
    const gl = this.gl;
    if (this.texture) gl.deleteTexture(this.texture);
    if (this.vao) gl.deleteVertexArray(this.vao);
    gl.deleteProgram(this.program);
    this.texture = null;
    this.vao = null;
    if (releaseContext) {
      // Immediately release GPU WebGL2 context so iOS Safari never hits its active-context limit
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      this.canvas.width = 0;
      this.canvas.height = 0;
    }
  }
}

/**
 * Renders a Cheki output to a Blob (JPEG/PNG) using a fresh offscreen WebGL2 canvas.
 * When mimeType/quality/scaleFactor are omitted, automatically uses the user's persisted
 * imageQuality setting ('standard' 1x JPEG / 'hd' 1.5x JPEG 0.96 / 'ultra' 2x lossless PNG).
 */
export async function renderChekiToBlob(
  source: HTMLImageElement | HTMLCanvasElement | ImageBitmap,
  quad: Quad,
  formatId: InstaxFormatId,
  cropMode: CropMode,
  params: EnhanceParams,
  mimeType?: 'image/jpeg' | 'image/png',
  quality?: number,
  scaleFactor?: number
): Promise<Blob> {
  const spec = getImageQualitySpec(useSettingsStore.getState().imageQuality);
  const resolvedMime = mimeType ?? spec.mimeType;
  const resolvedQuality = quality ?? spec.jpegQuality;
  const resolvedScale = scaleFactor ?? spec.scaleFactor;

  const canvas = document.createElement('canvas');
  const renderer = new WebGLChekiRenderer(canvas);
  try {
    renderer.setSourceImage(source);
    renderer.render(quad, formatId, cropMode, params, resolvedScale);
    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (blob) => {
          if (blob) resolve(blob);
          else reject(new Error('Failed to encode rendered Cheki'));
        },
        resolvedMime,
        resolvedQuality
      );
    });
  } finally {
    renderer.dispose();
  }
}
