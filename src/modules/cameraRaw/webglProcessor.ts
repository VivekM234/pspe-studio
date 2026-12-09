export interface CameraRawParams {
  temp: number;       // -100 .. 100
  tint: number;       // -100 .. 100
  exposure: number;   // -4 .. 4
  contrast: number;   // -100 .. 100
  highlights: number; // -100 .. 100
  shadows: number;    // -100 .. 100
  whites: number;     // -100 .. 100
  blacks: number;     // -100 .. 100
  clarity: number;    // -100 .. 100
  dehaze: number;     // -100 .. 100
  vibrance: number;   // -100 .. 100
  saturation: number; // -100 .. 100
  vignette: number;   // -100 .. 100
  grain: number;      // 0 .. 100
}

export const DEFAULT_CAMERA_RAW: CameraRawParams = {
  temp: 0,
  tint: 0,
  exposure: 0,
  contrast: 0,
  highlights: 0,
  shadows: 0,
  whites: 0,
  blacks: 0,
  clarity: 0,
  dehaze: 0,
  vibrance: 0,
  saturation: 0,
  vignette: 0,
  grain: 0,
};

const VERT_SRC = `#version 300 es
in vec2 a_pos;
out vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}`;

const FRAG_SRC = `#version 300 es
precision highp float;

uniform sampler2D u_tex;
uniform sampler3D u_lut;
uniform float u_hasLut;
uniform float u_lutIntensity;
uniform vec2 u_texelSize;

uniform float u_temp;
uniform float u_tint;
uniform float u_exposure;
uniform float u_contrast;
uniform float u_highlights;
uniform float u_shadows;
uniform float u_whites;
uniform float u_blacks;
uniform float u_clarity;
uniform float u_dehaze;
uniform float u_vibrance;
uniform float u_saturation;
uniform float u_vignette;
uniform float u_grain;

in vec2 v_uv;
out vec4 outColor;

float luma(vec3 c) {
  return dot(c, vec3(0.2126, 0.7152, 0.0722));
}

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

void main() {
  vec4 src = texture(u_tex, v_uv);
  vec3 col = src.rgb;

  // White balance (Temp / Tint)
  col.r += u_temp * 0.14;
  col.b -= u_temp * 0.14;
  col.g += u_tint * 0.12;

  // Exposure
  col *= pow(2.0, u_exposure);

  // Dehaze (black-point + contrast boost)
  if (abs(u_dehaze) > 0.001) {
    float d = u_dehaze * 0.35;
    col = (col - d * 0.25) / max(0.25, 1.0 - d * 0.25);
  }

  // Highlights / Shadows / Whites / Blacks
  float y = clamp(luma(col), 0.0, 1.0);
  float hiMask = smoothstep(0.45, 1.0, y);
  float shMask = 1.0 - smoothstep(0.0, 0.55, y);
  col += hiMask * (u_highlights * 0.35) * (1.0 - col);
  col += shMask * (u_shadows * 0.35) * (1.0 - col * 0.5);
  col += smoothstep(0.7, 1.0, y) * (u_whites * 0.22);
  col += (1.0 - smoothstep(0.0, 0.3, y)) * (u_blacks * 0.22);

  // Contrast
  float cFactor = (1.0 + u_contrast);
  col = (col - 0.5) * cFactor + 0.5;

  // Clarity (local unsharp contrast)
  if (abs(u_clarity) > 0.001) {
    vec3 blur = (
      texture(u_tex, v_uv + vec2(u_texelSize.x * 2.0, 0.0)).rgb +
      texture(u_tex, v_uv - vec2(u_texelSize.x * 2.0, 0.0)).rgb +
      texture(u_tex, v_uv + vec2(0.0, u_texelSize.y * 2.0)).rgb +
      texture(u_tex, v_uv - vec2(0.0, u_texelSize.y * 2.0)).rgb
    ) * 0.25;
    col += (src.rgb - blur) * (u_clarity * 0.65);
  }

  // Vibrance & Saturation
  float gray = luma(col);
  float maxC = max(col.r, max(col.g, col.b));
  float minC = min(col.r, min(col.g, col.b));
  float sat = maxC - minC;
  col = mix(vec3(gray), col, 1.0 + u_vibrance * (1.0 - sat));
  col = mix(vec3(luma(col)), col, 1.0 + u_saturation);

  // Optional 3D LUT
  col = clamp(col, 0.0, 1.0);
  if (u_hasLut > 0.5) {
    vec3 lutCol = texture(u_lut, col).rgb;
    col = mix(col, lutCol, u_lutIntensity);
  }

  // Vignette
  if (abs(u_vignette) > 0.001) {
    float dist = distance(v_uv, vec2(0.5));
    float vig = smoothstep(0.35, 0.9, dist);
    col *= 1.0 + u_vignette * vig * 0.75;
  }

  // Film Grain
  if (u_grain > 0.001) {
    float n = (hash12(v_uv * 1024.0) - 0.5) * u_grain * 0.18;
    col += n;
  }

  outColor = vec4(clamp(col, 0.0, 1.0), src.a);
}`;

export class WebGLImageProcessor {
  private gl: WebGL2RenderingContext;
  private program: WebGLProgram;
  private tex: WebGLTexture;
  private lutTex: WebGLTexture;
  private hasLut = false;
  private width = 1;
  private height = 1;

  constructor(canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl2', { preserveDrawingBuffer: true, premultipliedAlpha: false });
    if (!gl) throw new Error('WebGL2 is not supported');
    this.gl = gl;

    this.program = this.createProgram(VERT_SRC, FRAG_SRC);
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);

    const loc = gl.getAttribLocation(this.program, 'a_pos');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    this.tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

    this.lutTex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_3D, this.lutTex);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_R, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGB8, 2, 2, 2, 0, gl.RGB, gl.UNSIGNED_BYTE, new Uint8Array(2 * 2 * 2 * 3));
  }

  setImage(source: HTMLImageElement | ImageBitmap): void {
    const gl = this.gl;
    this.width = source.width;
    this.height = source.height;
    gl.canvas.width = this.width;
    gl.canvas.height = this.height;
    gl.viewport(0, 0, this.width, this.height);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
  }

  setLut3D(size: number, data: Uint8Array | null): void {
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_3D, this.lutTex);
    if (!data || size < 2) {
      this.hasLut = false;
      return;
    }
    this.hasLut = true;
    gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGB8, size, size, size, 0, gl.RGB, gl.UNSIGNED_BYTE, data);
  }

  render(params: CameraRawParams, lutIntensity = 1): void {
    const gl = this.gl;
    gl.useProgram(this.program);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.uniform1i(gl.getUniformLocation(this.program, 'u_tex'), 0);

    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_3D, this.lutTex);
    gl.uniform1i(gl.getUniformLocation(this.program, 'u_lut'), 1);

    gl.uniform1f(gl.getUniformLocation(this.program, 'u_hasLut'), this.hasLut ? 1.0 : 0.0);
    gl.uniform1f(gl.getUniformLocation(this.program, 'u_lutIntensity'), lutIntensity);
    gl.uniform2f(gl.getUniformLocation(this.program, 'u_texelSize'), 1 / this.width, 1 / this.height);

    gl.uniform1f(gl.getUniformLocation(this.program, 'u_temp'), params.temp / 100);
    gl.uniform1f(gl.getUniformLocation(this.program, 'u_tint'), params.tint / 100);
    gl.uniform1f(gl.getUniformLocation(this.program, 'u_exposure'), params.exposure);
    gl.uniform1f(gl.getUniformLocation(this.program, 'u_contrast'), params.contrast / 100);
    gl.uniform1f(gl.getUniformLocation(this.program, 'u_highlights'), params.highlights / 100);
    gl.uniform1f(gl.getUniformLocation(this.program, 'u_shadows'), params.shadows / 100);
    gl.uniform1f(gl.getUniformLocation(this.program, 'u_whites'), params.whites / 100);
    gl.uniform1f(gl.getUniformLocation(this.program, 'u_blacks'), params.blacks / 100);
    gl.uniform1f(gl.getUniformLocation(this.program, 'u_clarity'), params.clarity / 100);
    gl.uniform1f(gl.getUniformLocation(this.program, 'u_dehaze'), params.dehaze / 100);
    gl.uniform1f(gl.getUniformLocation(this.program, 'u_vibrance'), params.vibrance / 100);
    gl.uniform1f(gl.getUniformLocation(this.program, 'u_saturation'), params.saturation / 100);
    gl.uniform1f(gl.getUniformLocation(this.program, 'u_vignette'), params.vignette / 100);
    gl.uniform1f(gl.getUniformLocation(this.program, 'u_grain'), params.grain / 100);

    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  async toPngBuffer(): Promise<ArrayBuffer> {
    const canvas = this.gl.canvas as HTMLCanvasElement;
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (!blob) throw new Error('Failed to encode WebGL output as PNG');
    return blob.arrayBuffer();
  }

  private createProgram(vsSrc: string, fsSrc: string): WebGLProgram {
    const gl = this.gl;
    const compile = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
        throw new Error(gl.getShaderInfoLog(s) || 'Shader compile failed');
      }
      return s;
    };
    const p = gl.createProgram()!;
    gl.attachShader(p, compile(gl.VERTEX_SHADER, vsSrc));
    gl.attachShader(p, compile(gl.FRAGMENT_SHADER, fsSrc));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      throw new Error(gl.getProgramInfoLog(p) || 'Program link failed');
    }
    return p;
  }
}
