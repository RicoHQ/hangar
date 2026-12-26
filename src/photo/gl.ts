import { hex2, vers, type C, type Rect } from './types'

export const MODES: [string, string][] = [['pass', 'Pass through'], ['normal', 'Normal'], ['dissolve', 'Dissolve'], ['darken', 'Darken'], ['multiply', 'Multiply'], ['colorBurn', 'Color burn'], ['linearBurn', 'Linear burn'], ['darkerColor', 'Darker color'], ['lighten', 'Lighten'], ['screen', 'Screen'], ['colorDodge', 'Color dodge'], ['linearDodge', 'Linear dodge (add)'], ['lighterColor', 'Lighter color'], ['overlay', 'Overlay'], ['softLight', 'Soft light'], ['hardLight', 'Hard light'], ['vividLight', 'Vivid light'], ['linearLight', 'Linear light'], ['pinLight', 'Pin light'], ['hardMix', 'Hard mix'], ['difference', 'Difference'], ['exclusion', 'Exclusion'], ['subtract', 'Subtract'], ['divide', 'Divide'], ['hue', 'Hue'], ['saturation', 'Saturation'], ['color', 'Color'], ['luminosity', 'Luminosity']]
const MI = Object.fromEntries(MODES.map(([k], i) => [k, i]))
export type Tex = { t: WebGLTexture; f?: WebGLFramebuffer; w: number; h: number }
const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D; precision highp isampler2D; precision highp sampler3D;
uniform sampler2D T; uniform vec2 R; out vec4 O;
#define P gl_FragCoord.xy
#define PI 3.14159265
vec4 S(vec2 p){ return texture(T, clamp(p, vec2(.5), R-.5)/R); }
vec4 U(vec4 c){ return c.a>0. ? vec4(min(c.rgb/c.a,1.),c.a) : vec4(0); }
vec4 Q(vec4 c){ c=clamp(c,0.,1.); return vec4(c.rgb*c.a,c.a); }
float lum(vec3 c){ return dot(c,vec3(.3,.59,.11)); }
float H(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec2 H2(vec2 p){ return vec2(H(p),H(p+71.7)); }
float N(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(H(i),H(i+vec2(1,0)),f.x),mix(H(i+vec2(0,1)),H(i+vec2(1,1)),f.x),f.y); }
float F(vec2 p){ float a=.5,s=0.; for(int i=0;i<7;i++){ s+=a*N(p); p=p*2.03+17.1; a*=.5; } return s; }
mat2 rot(float a){ float c=cos(a),s=sin(a); return mat2(c,s,-s,c); }
vec3 hsl(vec3 c){ float a=max(c.r,max(c.g,c.b)),b=min(c.r,min(c.g,c.b)),l=(a+b)/2.,d=a-b,h=0.,s=0.; if(d>1e-5){ s=l>.5?d/(2.-a-b):d/(a+b); h=a==c.r?(c.g-c.b)/d+(c.g<c.b?6.:0.):a==c.g?(c.b-c.r)/d+2.:(c.r-c.g)/d+4.; h/=6.; } return vec3(h,s,l); }
vec3 unhsl(vec3 c){ vec3 r=clamp(abs(mod(c.x*6.+vec3(0,4,2),6.)-3.)-1.,0.,1.); return c.z+c.y*(r-.5)*(1.-abs(2.*c.z-1.)); }
`
export const BLEND = `
vec3 cclip(vec3 c){ float l=lum(c),n=min(c.r,min(c.g,c.b)),x=max(c.r,max(c.g,c.b)); if(n<0.) c=l+(c-l)*l/(l-n); if(x>1.) c=l+(c-l)*(1.-l)/(x-l); return c; }
vec3 setL(vec3 c,float l){ return cclip(c+(l-lum(c))); }
float satr(vec3 c){ return max(c.r,max(c.g,c.b))-min(c.r,min(c.g,c.b)); }
vec3 setS(vec3 c,float s){ float a=max(c.r,max(c.g,c.b)),b=min(c.r,min(c.g,c.b)); return a>b?(c-b)*s/(a-b):vec3(0); }
float bn(float b,float s,int m){
 if(m==3) return min(b,s); if(m==4) return b*s; if(m==5) return s<=0.?(b>=1.?1.:0.):1.-min(1.,(1.-b)/s); if(m==6) return max(0.,b+s-1.);
 if(m==8) return max(b,s); if(m==9) return b+s-b*s; if(m==10) return s>=1.?(b<=0.?0.:1.):min(1.,b/(1.-s)); if(m==11) return min(1.,b+s);
 if(m==13) return b<.5?2.*b*s:1.-2.*(1.-b)*(1.-s); if(m==14) return s<=.5?b-(1.-2.*s)*b*(1.-b):b+(2.*s-1.)*((b<=.25?((16.*b-12.)*b+4.)*b:sqrt(b))-b);
 if(m==15) return s<.5?2.*b*s:1.-2.*(1.-b)*(1.-s); if(m==16) return s<.5?bn5(b,2.*s):bd(b,2.*s-1.); if(m==17) return clamp(b+2.*s-1.,0.,1.);
 if(m==18) return s<.5?min(b,2.*s):max(b,2.*s-1.); if(m==19) return b+s>=1.?1.:0.; if(m==20) return abs(b-s); if(m==21) return b+s-2.*b*s; if(m==22) return max(0.,b-s); if(m==23) return s<=0.?1.:min(1.,b/s); return s; }
vec3 bl(vec3 b,vec3 s,int m){ if(m<=2) return s; if(m==7) return lum(b)<lum(s)?b:s; if(m==12) return lum(b)>lum(s)?b:s; if(m==24) return setL(setS(s,satr(b)),lum(b)); if(m==25) return setL(setS(b,satr(s)),lum(b)); if(m==26) return setL(s,lum(b)); if(m==27) return setL(b,lum(s)); return vec3(bn(b.r,s.r,m),bn(b.g,s.g,m),bn(b.b,s.b,m)); }
`.replace('float bn(', 'float bn5(float b,float s){ return s<=0.?(b>=1.?1.:0.):1.-min(1.,(1.-b)/s); } float bd(float b,float s){ return s>=1.?(b<=0.?0.:1.):min(1.,b/(1.-s)); }\nfloat bn(')
const MASK = `uniform sampler2D M; uniform vec2 mo; uniform float mk; float mask(){ if(mk<.5) return 1.; ivec2 q=ivec2(P-mo); ivec2 s=textureSize(M,0); if(q.x<0||q.y<0||q.x>=s.x||q.y>=s.y) return 1.; vec4 c=texelFetch(M,q,0); return c.r+(1.-c.a); }`
const LAYER = `uniform sampler2D B; uniform vec2 so; uniform float op; uniform int mode; uniform float atop; ${MASK} ${BLEND}
void main(){ vec4 b=texelFetch(B,ivec2(P),0); ivec2 q=ivec2(floor(P-so)); ivec2 z=textureSize(T,0); vec4 s=(q.x<0||q.y<0||q.x>=z.x||q.y>=z.y)?vec4(0):texelFetch(T,q,0); float k=op*mask(); if(mode==2){ float a=s.a*k; s=H(P)<a?vec4(s.rgb/max(s.a,1e-4),1.):vec4(0); k=1.; } s*=k; if(atop>.5) s*=b.a;
 vec3 r=bl(U(b).rgb,U(s).rgb,mode); O=vec4(s.rgb*(1.-b.a)+b.rgb*(1.-s.a)+s.a*b.a*r, atop>.5?b.a:s.a+b.a-s.a*b.a); if(atop>.5) O.rgb=b.rgb*(1.-s.a/max(b.a,1e-4))+s.a*r; }`

export class GL {
  gl: WebGL2RenderingContext; max: number; private progs = new Map<string, { p: WebGLProgram; u: Map<string, { l: WebGLUniformLocation; t: number }> }>(); private pool: Tex[] = []; private ups = new Map<C, Tex & { v: number; used: number }>(); private quad: WebGLBuffer; frame = 0; blank: Tex; /** While set, surfaces of the document's size are only touched inside this box. */ clip: (Rect & { W: number; H: number }) | null = null; private mesh: WebGLBuffer
  constructor(public canvas: C) {
    const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false }); if (!gl) throw new Error("This browser can't run the photo editor. Try a current Chrome, Edge, Safari or Firefox.")
    this.gl = gl; this.max = gl.getParameter(gl.MAX_TEXTURE_SIZE); this.quad = gl.createBuffer()!; gl.bindBuffer(gl.ARRAY_BUFFER, this.quad); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); this.mesh = gl.createBuffer()!
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE); this.blank = this.tex(1, 1)
  }
  tex(w: number, h: number, fmt = this.gl.RGBA8, filter = this.gl.LINEAR): Tex { const gl = this.gl, t = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, fmt, w, h); this.flt(filter); const f = gl.createFramebuffer()!; gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return { t, f, w, h } }
  private flt(f: number) { const gl = this.gl; gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, f); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, f); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE) }
  del(t: Tex) { this.gl.deleteTexture(t.t); if (t.f) this.gl.deleteFramebuffer(t.f) }
  /** Borrow a clear drawing surface; give it back with free(). */
  get(w: number, h: number, clear = true): Tex { const i = this.pool.findIndex(t => t.w === w && t.h === h), t = i >= 0 ? this.pool.splice(i, 1)[0] : this.tex(w, h); if (clear) { const gl = this.gl, c = this.clip; gl.bindFramebuffer(gl.FRAMEBUFFER, t.f!); if (c && w === c.W && h === c.H) { gl.enable(gl.SCISSOR_TEST); gl.scissor(c.x, c.y, c.w, c.h) } else gl.disable(gl.SCISSOR_TEST); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT) } return t }
  free(...l: Tex[]) { for (const t of l) { if (this.pool.length > 7) this.del(this.pool.shift()!); this.pool.push(t) } }
  drain() { this.pool.forEach(t => this.del(t)); this.pool = [] }
  private prog(fs: string, vs?: string) {
    const k = (vs ?? '') + fs; let e = this.progs.get(k); if (e) return e
    const gl = this.gl, p = gl.createProgram()!, sh = (t: number, s: string) => { const o = gl.createShader(t)!; gl.shaderSource(o, s); gl.compileShader(o); gl.attachShader(p, o); return o }, v = sh(gl.VERTEX_SHADER, vs ?? '#version 300 es\nin vec2 a; void main(){ gl_Position=vec4(a,0,1); }'), f = sh(gl.FRAGMENT_SHADER, HEAD + fs); gl.bindAttribLocation(p, 0, 'a'); gl.linkProgram(p)
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { const m = gl.getShaderInfoLog(f) || gl.getShaderInfoLog(v) || gl.getProgramInfoLog(p); console.error(m, fs); throw new Error('This effect could not start on your graphics card.') }
    const u = new Map(), c = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); for (let i = 0; i < c; i++) { const a = gl.getActiveUniform(p, i)!, nm = a.name.replace('[0]', ''); u.set(nm, { l: gl.getUniformLocation(p, a.name)!, t: a.type }) }
    this.progs.set(k, e = { p, u }); return e
  }
  /** Run a fragment program over a surface. Numbers, arrays and textures are bound by name. */
  run(fs: string, out: Tex | null, uni: Record<string, any>, o: { over?: boolean; vs?: string; verts?: Float32Array; size?: [number, number]; rect?: Rect } = {}) {
    const gl = this.gl, { p, u } = this.prog(fs, o.vs), W = out ? out.w : o.size![0], Hh = out ? out.h : o.size![1]; gl.useProgram(p); gl.bindFramebuffer(gl.FRAMEBUFFER, out ? out.f! : null); gl.viewport(0, 0, W, Hh); let unit = 0
    if (!uni.R && uni.T?.w) uni.R = [uni.T.w, uni.T.h]
    for (const [k, { l, t }] of u) { const v = uni[k]; if (t === gl.SAMPLER_2D || t === gl.INT_SAMPLER_2D || t === gl.SAMPLER_3D) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(t === gl.SAMPLER_3D ? gl.TEXTURE_3D : gl.TEXTURE_2D, (v ?? this.blank).t); gl.uniform1i(l, unit++); continue }
      if (v === undefined) { continue } if (t === gl.FLOAT) { if (v.length !== undefined) gl.uniform1fv(l, v); else gl.uniform1f(l, +v) } else if (t === gl.INT || t === gl.BOOL) gl.uniform1i(l, +v); else if (t === gl.FLOAT_VEC2) gl.uniform2fv(l, v); else if (t === gl.FLOAT_VEC3) gl.uniform3fv(l, v); else if (t === gl.FLOAT_VEC4) gl.uniform4fv(l, v); else if (t === gl.FLOAT_MAT3) gl.uniformMatrix3fv(l, false, v); else if (t === gl.INT_VEC2) gl.uniform2iv(l, v) }
    if (o.over) { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA) } else gl.disable(gl.BLEND)
    const box = o.rect ?? (this.clip && out && out.w === this.clip.W && out.h === this.clip.H ? this.clip : null); if (box) { gl.enable(gl.SCISSOR_TEST); gl.scissor(box.x, box.y, Math.max(0, box.w), Math.max(0, box.h)) } else gl.disable(gl.SCISSOR_TEST)
    gl.enableVertexAttribArray(0)
    if (o.verts) { gl.bindBuffer(gl.ARRAY_BUFFER, this.mesh); gl.bufferData(gl.ARRAY_BUFFER, o.verts, gl.STREAM_DRAW); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0); gl.drawArrays(gl.TRIANGLES, 0, o.verts.length / 4) }
    else { gl.bindBuffer(gl.ARRAY_BUFFER, this.quad); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.drawArrays(gl.TRIANGLES, 0, 3) }
    gl.disable(gl.SCISSOR_TEST)
  }
  /** Graphics-card copy of a canvas, refreshed only where it changed. */
  up(c: C): Tex {
    const gl = this.gl, ver = vers.get(c), v = ver?.v ?? 0; let e = this.ups.get(c)
    if (e && (e.w !== c.width || e.h !== c.height)) { this.del(e); e = undefined }
    if (!e) { e = { ...this.tex(c.width, c.height), v: -1, used: 0 }; this.ups.set(c, e) }
    if (e.v !== v) {
      gl.bindTexture(gl.TEXTURE_2D, e.t); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); const r = ver?.r
      if (e.v >= 0 && ver && ver.from <= e.v && r && r.w * r.h < c.width * c.height * .7) { if (r.w && r.h) gl.texSubImage2D(gl.TEXTURE_2D, 0, r.x, r.y, gl.RGBA, gl.UNSIGNED_BYTE, c.getContext('2d')!.getImageData(r.x, r.y, r.w, r.h)) } else gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, c)
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); e.v = v; if (ver) vers.set(c, { v, r: null, from: v })
    }
    e.used = this.frame; return e
  }
  tick() { this.frame++; for (const [c, e] of this.ups) if (this.frame - e.used > 40) { this.del(e); this.ups.delete(c) } }
  data(d: Float32Array, w: number, h: number, fmt: 'rg' | 'rgba' = 'rg'): Tex { const gl = this.gl, t = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, fmt === 'rg' ? gl.RG16F : gl.RGBA16F, w, h, 0, fmt === 'rg' ? gl.RG : gl.RGBA, gl.FLOAT, d); this.flt(gl.LINEAR); return { t, w, h } }
  bytes(d: Uint8Array, w: number, h: number): Tex { const gl = this.gl, t = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, d); this.flt(gl.LINEAR); return { t, w, h } }
  cube(d: Uint8Array, s: number): Tex { const gl = this.gl, t = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_3D, t); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA8, s, s, s, 0, gl.RGBA, gl.UNSIGNED_BYTE, d); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_3D, k, gl.LINEAR); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(gl.TEXTURE_3D, k, gl.CLAMP_TO_EDGE); return { t, w: s, h: s } }
  /** Read a surface back as an ordinary picture. */
  read(t: Tex, r: Rect = { x: 0, y: 0, w: t.w, h: t.h }): ImageData { const gl = this.gl, o = this.get(t.w, t.h, false); this.run('void main(){ O=U(texelFetch(T,ivec2(P),0)); }', o, { T: t }, { rect: r }); const d = new Uint8ClampedArray(r.w * r.h * 4); gl.bindFramebuffer(gl.FRAMEBUFFER, o.f!); gl.readPixels(r.x, r.y, r.w, r.h, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(d.buffer)); this.free(o); return new ImageData(d, r.w, r.h) }
  toCanvas(t: Tex): C { const c = document.createElement('canvas'); c.width = t.w; c.height = t.h; c.getContext('2d', { willReadFrequently: true })!.putImageData(this.read(t), 0, 0); return c }

  // ---- compositing ----
  /** Blend a picture onto a surface at an offset. */
  blend(dst: Tex, src: Tex, x: number, y: number, o: { op?: number; mode?: string; atop?: boolean; mask?: { t: Tex; x: number; y: number } | null } = {}) {
    const m = o.mode && o.mode !== 'pass' ? o.mode : 'normal', op = o.op ?? 1, mu = { M: o.mask?.t, mo: [o.mask?.x ?? 0, o.mask?.y ?? 0], mk: o.mask ? 1 : 0 }
    if (m === 'normal' && !o.atop) return this.run(`uniform vec2 so; uniform float op; ${MASK} void main(){ ivec2 q=ivec2(floor(P-so)), z=textureSize(T,0); if(q.x<0||q.y<0||q.x>=z.x||q.y>=z.y) discard; O=texelFetch(T,q,0)*op*mask(); }`, dst, { T: src, so: [x, y], op, ...mu }, { over: true })
    const t = this.get(dst.w, dst.h, false); this.run(LAYER, t, { T: src, B: dst, so: [x, y], op, mode: MI[m], atop: o.atop ? 1 : 0, ...mu }); this.swap(dst, t); this.free(t)
  }
  swap(a: Tex, b: Tex) { const t = a.t, f = a.f; a.t = b.t; a.f = b.f; b.t = t; b.f = f }
  /** Replace a surface by the result of a program that reads it as T. */
  pass(dst: Tex, fs: string, uni: Record<string, any> = {}) { const t = this.get(dst.w, dst.h, false); this.run(fs, t, { T: dst, ...uni }); this.swap(dst, t); this.free(t) }
  /** Recolor a surface with an adjustment, honoring opacity, mask and blend mode. */
  adjust(dst: Tex, fn: string, uni: Record<string, any>, op: number, mode: string, mask: { t: Tex; x: number; y: number } | null) { this.pass(dst, `uniform float op; uniform int mode; ${MASK} ${BLEND} ${fn} void main(){ vec4 c=texelFetch(T,ivec2(P),0); vec4 u=U(c); vec3 r=clamp(adj(u.rgb),0.,1.); r=bl(u.rgb,r,mode); O=vec4(mix(u.rgb,r,op*mask())*c.a,c.a); }`, { ...uni, op, mode: MI[mode] ?? 1, M: mask?.t, mo: [mask?.x ?? 0, mask?.y ?? 0], mk: mask ? 1 : 0 }) }
  gauss(src: Tex, sigma: number, out = this.get(src.w, src.h, false)): Tex {
    if (sigma < .15) { this.run('void main(){ O=texelFetch(T,ivec2(P),0); }', out, { T: src }); return out }
    const fs = `uniform vec2 d; uniform float s; void main(){ vec4 a=S(P); float w=1.; float st=max(1.,3.*s/48.); for(float i=1.;i<=48.;i++){ float x=(i-.5+.0)*st+ (st>1.?0.:.5); if(x>3.*s) break; float g=exp(-x*x/(2.*s*s)); a+=(S(P+d*x)+S(P-d*x))*g; w+=2.*g; } O=a/w; }`, t = this.get(src.w, src.h, false)
    this.run(fs, t, { T: src, d: [1, 0], s: sigma }); this.run(fs, out, { T: t, d: [0, 1], s: sigma }); this.free(t); return out
  }
  /** Distance in pixels to the edge of a shape: negative inside, positive outside. Kept in a half-float surface. */
  dist(src: Tex, ch = 'a'): Tex {
    const gl = this.gl, I = () => { const t = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA16I, src.w, src.h); this.flt(gl.NEAREST); const f = gl.createFramebuffer()!; gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return { t, f, w: src.w, h: src.h } as Tex }
    let a = I(), b = I(); const h = HEAD.replace('out vec4 O;', 'out ivec4 O;').replace(/vec4 S\([^\n]*\n/, '')
    const seed = `void main(){ ivec2 p=ivec2(P); bool i=texelFetch(T,p,0).${ch}>=.5; O=i?ivec4(p,-9999,-9999):ivec4(-9999,-9999,p); }`, jump = `uniform isampler2D J; uniform int k; void main(){ ivec2 p=ivec2(P); ivec4 o=ivec4(-9999); float d1=1e18,d2=1e18; for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ ivec2 q=p+ivec2(x,y)*k; if(q.x<0||q.y<0||q.x>=int(R.x)||q.y>=int(R.y)) continue; ivec4 s=texelFetch(J,q,0); if(s.x>-9999){ vec2 v=vec2(s.xy-p); float d=dot(v,v); if(d<d1){ d1=d; o.xy=s.xy; } } if(s.z>-9999){ vec2 v=vec2(s.zw-p); float d=dot(v,v); if(d<d2){ d2=d; o.zw=s.zw; } } } O=o; }`
    const go = (fs: string, out: Tex, u: any) => { const k = 'I' + fs; let e = this.progs.get(k); if (!e) { const p = gl.createProgram()!; for (const [t, s] of [[gl.VERTEX_SHADER, '#version 300 es\nin vec2 a; void main(){ gl_Position=vec4(a,0,1); }'], [gl.FRAGMENT_SHADER, h + fs]] as [number, string][]) { const o = gl.createShader(t)!; gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)!); gl.attachShader(p, o) } gl.bindAttribLocation(p, 0, 'a'); gl.linkProgram(p); const m = new Map(); for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const q = gl.getActiveUniform(p, i)!; m.set(q.name, { l: gl.getUniformLocation(p, q.name)!, t: q.type }) } this.progs.set(k, e = { p, u: m }) } gl.useProgram(e.p); gl.bindFramebuffer(gl.FRAMEBUFFER, out.f!); gl.viewport(0, 0, out.w, out.h); gl.disable(gl.BLEND); gl.disable(gl.SCISSOR_TEST); let n = 0; for (const [nm, { l, t }] of e.u) { if (t === gl.SAMPLER_2D || t === gl.INT_SAMPLER_2D) { gl.activeTexture(gl.TEXTURE0 + n); gl.bindTexture(gl.TEXTURE_2D, u[nm].t); gl.uniform1i(l, n++) } else if (t === gl.INT) gl.uniform1i(l, u[nm]); else gl.uniform2f(l, src.w, src.h) } gl.enableVertexAttribArray(0); gl.bindBuffer(gl.ARRAY_BUFFER, this.quad); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.drawArrays(gl.TRIANGLES, 0, 3) }
    go(seed, a, { T: src }); for (let k = 1 << Math.ceil(Math.log2(Math.max(src.w, src.h, 2)) - 1); k >= 1; k >>= 1) { go(jump, b, { J: a, k });[a, b] = [b, a] } go(jump, b, { J: a, k: 1 });[a, b] = [b, a]
    // packed as value = 0.5 + distance / 512 across two 8-bit channels
    const out = this.get(src.w, src.h, false); this.run(`uniform isampler2D J; void main(){ ivec2 p=ivec2(P); ivec4 s=texelFetch(J,p,0); float a=texelFetch(T,p,0).${ch}; float d; if(a>=.5) d=s.z>-9999?-(distance(vec2(s.zw),vec2(p)))+.5+(.5-a)*.0:-255.; else d=s.x>-9999?distance(vec2(s.xy),vec2(p))-.5:255.; if(a>0.&&a<1.) d=.5-a; float v=clamp(.5+d/512.,0.,.99999)*255.; O=vec4(floor(v)/255.,fract(v),0,1); }`, out, { T: src, J: a }); this.del(a); this.del(b); return out
  }
  /** Draw a picture through a grid of moved points. verts: x, y, u, v per corner. */
  warp(src: Tex, out: Tex, verts: Float32Array, nearest = false) {
    const gl = this.gl; let t = src; let mip = false
    if (!nearest) { const c = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, c); const lv = Math.floor(Math.log2(Math.max(src.w, src.h))) + 1; gl.texStorage2D(gl.TEXTURE_2D, lv, gl.RGBA8, src.w, src.h); const f = gl.createFramebuffer()!; gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, c, 0); this.run('void main(){ O=texelFetch(T,ivec2(P),0); }', { t: c, f, w: src.w, h: src.h }, { T: src }); gl.bindTexture(gl.TEXTURE_2D, c); gl.generateMipmap(gl.TEXTURE_2D); this.flt(gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); t = { t: c, f, w: src.w, h: src.h }; mip = true }
    this.run(`in vec2 v; uniform float nn; void main(){ vec2 px=v*R; vec2 fw=max(fwidth(px),vec2(1e-4)); vec2 e=clamp(min(px,R-px)/fw+.5,0.,1.); vec4 c;
      if(nn>.5) c=texelFetch(T,ivec2(clamp(px,vec2(0),R-1.)),0); else if(max(fw.x,fw.y)>1.05) c=texture(T,v); else { vec2 q=px-.5,i=floor(q),f=q-i; vec4 s=vec4(0); float tw=0.; for(int y=-1;y<=2;y++) for(int x=-1;x<=2;x++){ vec2 o=vec2(x,y); vec2 d=abs(o-f); vec2 k=mix(((-.5*d+2.5)*d-4.)*d+2.,(1.5*d-2.5)*d*d+1.,vec2(lessThanEqual(d,vec2(1)))); k*=vec2(lessThan(d,vec2(2))); float w=k.x*k.y; s+=texelFetch(T,ivec2(clamp(i+o,vec2(0),R-1.)),0)*w; tw+=w; } c=clamp(s/tw,0.,1.); c.rgb=min(c.rgb,c.a); } O=c*(nn>.5?step(.5,e.x)*step(.5,e.y):e.x*e.y); }`.replace('texture(T,v)', 'texture(T,clamp(v,vec2(0),vec2(1)))'), out, { T: t, nn: nearest ? 1 : 0, Z: [out.w, out.h] }, { verts, vs: `#version 300 es\nin vec4 a; out vec2 v; uniform vec2 Z; void main(){ v=a.zw; gl_Position=vec4(a.xy/Z*2.-1.,0,1); }`, over: true })
    if (mip) this.del(t)
  }
}
export const DIST = 'float D(vec2 q){ vec4 c=texelFetch(X,ivec2(clamp(q,vec2(0),vec2(textureSize(X,0)-1))),0); return ((c.r*255.+c.g)/255.-.5)*512.; }'
export const rgbf = (h: string) => hex2(h).map(v => v / 255)
