import { packed, N, type Cloth } from '../art/textures.ts';

/**
 * Buttons, tags and cards for the phones and the tablet, made of the same felt, wood and
 * thread as the town. Put `data-craft="paint #c9502f"` on an element and it gets a body that
 * is lit, bevelled, worn and stitched for its exact size, and sinks when it is pressed.
 *
 *   data-craft="<stuff> <colour> [r=<corner>] [stitch=<colour>] [depth=<px>] [flat]"
 *   stuff: felt, paint, wood, paper, linen, ribbon (swallow-tailed), tray (hollowed out of wood)
 */
type Stuff = 'felt' | 'paint' | 'wood' | 'paper' | 'linen' | 'ribbon' | 'tray';
const STUFF: Stuff[] = ['felt', 'paint', 'wood', 'paper', 'linen', 'ribbon', 'tray'];
const CLOTHS: Cloth[] = ['felt', 'wood', 'paper', 'linen', 'ribbon'];
const LAYER: Record<Stuff, number> = { felt: 0, paint: 1, wood: 1, paper: 2, linen: 3, ribbon: 4, tray: 1 };
const PAD = 18;

const vert = `#version 300 es
in vec2 a; void main(){ gl_Position = vec4(a, 0., 1.); }`;
const frag = `#version 300 es
precision highp float;
precision highp sampler2DArray;
uniform sampler2DArray tex;
uniform vec2 size;      // of the element, css px
uniform float dpr, radius, depth, seed, layer, pad, press;
uniform int stuff;
uniform vec3 col, thread;
uniform float hasThread, mean;
out vec4 o;
float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)))*43758.5453); }
float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
float box(vec2 p, vec2 b, float r){ vec2 q=abs(p)-b+r; return length(max(q,0.))+min(max(q.x,q.y),0.)-r; }
float shape(vec2 p){
  vec2 b = size*0.5;
  float d;
  if (stuff == 5) {
    d = box(p, b, 3.0);
    vec2 q = vec2(b.x-abs(p.x), abs(p.y));                       // swallow tail
    d = max(d, ((b.y - q.y)*0.62 - q.x)*0.85);
  } else d = box(p, b, min(radius, min(b.x,b.y)));
  // Cut by hand: the edge wanders a little, and felt and linen have a soft fringe.
  float w = stuff==0 ? 1.5 : stuff==3 ? 0.5 : stuff==4 ? 1.1 : stuff==5 ? 0.7 : 0.35;
  d += (noise(p*0.035+seed)-0.5)*w*2.0;
  if (stuff==0||stuff==4) d += (noise(p*0.55+seed)-0.5)*1.3 + (noise(p*1.7+seed*3.)-0.5)*1.1;
  return d;
}
vec3 lin(vec3 c){ return pow(c, vec3(2.2)); }
// Distance along the edge of a rounded box, for spacing stitches evenly.
vec2 along(vec2 p, vec2 b, float r){
  vec2 q=abs(p), c=b-r; float Q=c.x+c.y+r*1.5708, s;
  if (q.x>c.x && q.y>c.y) s = c.y + atan(q.y-c.y, q.x-c.x)*r;
  else if (q.x-c.x > q.y-c.y) s = min(q.y,c.y);
  else s = Q - min(q.x,c.x);
  return vec2(s, Q);
}
void main(){
  vec2 px = gl_FragCoord.xy/dpr;
  vec2 p = px - pad - size*0.5;                                   // y is up
  float sink = depth*press;
  vec2 pt = p + vec2(0., sink);
  float d = shape(pt), aa = 1.0/dpr;
  vec4 outc = vec4(0.);
  // Shadow on whatever it lies on.
  float lift = mix(1.0, 0.45, press);
  vec2 fall = p + vec2(-2.0*lift, depth + 5.0*lift);
  float sd = stuff==5 ? shape(fall) + 5.0 : box(fall, size*0.5 - 3.0, max(4.0, radius));
  float sh = stuff==6 ? 0.0 : 0.42*(1.0-smoothstep(-9.0, 10.0*lift+1.0, sd));
  float contact = 0.30*(1.0-smoothstep(-2.0, 3.5, stuff==5 ? shape(p) : box(p+vec2(0., depth), size*0.5, max(4.0,radius))));
  if (stuff==6) contact = 0.0;
  outc = vec4(lin(vec3(0.16,0.10,0.10))*(1.-(1.-sh)*(1.-contact)), 1.-(1.-sh)*(1.-contact));
  // The side of the block, seen below the face.
  float under = 1e3;
  if (depth > 0.5) {
    float dd = depth - sink;
    under = shape(p + vec2(0., depth));
    float mid = max(under, 0.0);
    float body = min(under, shape(p + vec2(0., (depth+sink)*0.5)));
    float ca = 1.-smoothstep(-aa, aa, body);
    vec4 g = texture(tex, vec3(p*vec2(1./300.,1./130.)+seed, layer));
    vec3 side = lin(col)*(stuff==0||stuff==3 ? 0.5 : 0.42)*(0.75+g.b*0.4);
    outc = mix(outc, vec4(side,1.), ca);
  }
  float cover = 1.-smoothstep(-aa, aa, d);
  if (cover > 0.0) {
    float e = 0.75;
    vec2 gr = vec2(shape(pt+vec2(e,0.))-shape(pt-vec2(e,0.)), shape(pt+vec2(0.,e))-shape(pt-vec2(0.,e)))/(2.*e);
    float bw = stuff==0 ? 7.0 : stuff==1||stuff==2 ? 5.5 : stuff==3 ? 1.6 : stuff==6 ? 9.0 : 3.0;
    float t = clamp(-d/bw, 0., 1.), slope = 1.-t; slope *= slope;
    float dir = stuff==6 ? -1.0 : 1.0;
    float scale = stuff==0 ? 1./150. : stuff==3 ? 1./105. : stuff==4 ? 1./95. : stuff==5 ? 1./110. : 1./260.;
    vec2 uv = pt*scale + seed;
    if (stuff==5) uv = uv.yx;
    vec4 g = texture(tex, vec3(uv, layer));
    // Evened out, so a dye looks the same on every cloth.
    float tone = 0.95*(1.0 + (g.b*1.5/mean - 1.0)*(stuff==3 ? 0.42 : stuff==1||stuff==2||stuff==6 ? 0.8 : 0.9));
    vec2 gn = (g.rg*2.-1.)*(stuff==1 ? 0.45 : stuff==3 ? 0.42 : 1.0);
    vec3 nrm = normalize(vec3(gr*slope*1.5*dir + gn, 1.0));
    vec3 base = lin(col)*mix(1.0, tone, stuff==1 ? 0.42 : 1.0);
    if (stuff==1) {
      // Milk paint, rubbed away along the edges by many hands.
      float wear = smoothstep(0.62, 0.95, (1.-t)*1.05 + (g.a-0.5)*1.1 - 0.12);
      base = mix(base, vec3(0.55,0.34,0.17)*tone, wear*0.85);
    }
    if (stuff==5) { float s = smoothstep(1.2,0.,abs(abs(pt.y)-size.y*0.5+6.0)-1.6); base = mix(base, lin(thread)*tone, s*hasThread); }
    float st = 0.0;
    if (hasThread > 0.5 && stuff != 5) {
      float inset = stuff==0 ? 8.5 : 7.0; vec2 b = size*0.5-inset; float r = max(3.0, min(radius,min(size.x,size.y)*0.5)-inset);
      vec2 s = along(pt, b, r); float n = max(1., floor(s.y/11.5+0.5)), k = s.x/s.y*n, f = (fract(k+0.5)-0.5)*s.y/n;
      float across = box(pt, b, r) + (hash(vec2(floor(k+0.5),seed))-0.5)*0.9;
      float cd = length(vec2(max(abs(f)-2.6,0.), across)) - 1.55;
      base *= 1.0-0.38*(1.-smoothstep(0.,2.6,cd));                  // the cloth puckers
      st = 1.-smoothstep(-aa,aa,cd);
      vec2 td = vec2(gr.y,-gr.x);
      float tw = sin((f*1.2+across*1.5)*2.4);
      vec3 sn = normalize(vec3(gr*across*0.55 + td*tw*0.16, 0.75));
      nrm = mix(nrm, sn, st);
      base = mix(base, lin(thread)*(0.9+0.12*tw), st);
    }
    vec3 L = normalize(vec3(-0.42,0.72,0.86));
    float dif = max(dot(nrm,L),0.)/L.z;
    vec3 c = base*(vec3(0.40,0.37,0.40) + vec3(0.68,0.645,0.57)*dif);
    if ((stuff==1||stuff==2||stuff==6) && st < 0.5) { vec3 h = normalize(L+vec3(0,0,1)); c += vec3(1.,0.93,0.8)*pow(max(dot(nrm,h),0.), 34.)*(stuff==1?0.13:0.07); }
    if (stuff==0||stuff==4) c += lin(mix(col,vec3(1.),0.5))*0.10*slope;                       // light caught in the fringe
    if (stuff==6) { float top = smoothstep(0., 24., -d), up = smoothstep(-0.2,1.,gr.y*slope); c *= mix(0.50,1.,top); c*=1.-0.3*(1.-smoothstep(0.,16.,size.y*0.5-pt.y)); }
    outc = mix(outc, vec4(c,1.), cover);
  }
  vec3 rgb = outc.a>0. ? outc.rgb/outc.a : vec3(0.);
  o = vec4(pow(rgb, vec3(1./2.2))*outc.a, outc.a);
}`;

const means: number[] = [];
const average = (px: Uint8Array) => { let a = 0; for (let i = 2; i < px.length; i += 64) a += px[i]; return (a / (px.length / 64) / 255) * 1.5; };
let gl: WebGL2RenderingContext | null = null;
let sheet: HTMLCanvasElement;
let U: Record<string, WebGLUniformLocation | null> = {};
let dead = false;
function start() {
  if (gl || dead) return gl;
  sheet = document.createElement('canvas');
  gl = sheet.getContext('webgl2', { premultipliedAlpha: true, preserveDrawingBuffer: true, antialias: false });
  if (!gl) {
    dead = true;
    document.documentElement.classList.add('plain');
    return null;
  }
  const p = gl.createProgram()!;
  for (const [t, s] of [[gl.VERTEX_SHADER, vert], [gl.FRAGMENT_SHADER, frag]] as const) {
    const sh = gl.createShader(t)!;
    gl.shaderSource(sh, s);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(sh));
    gl.attachShader(p, sh);
  }
  gl.linkProgram(p);
  gl.useProgram(p);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const a = gl.getAttribLocation(p, 'a');
  gl.enableVertexAttribArray(a);
  gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
  U = Object.fromEntries(['size', 'dpr', 'radius', 'depth', 'seed', 'layer', 'pad', 'press', 'stuff', 'col', 'thread', 'hasThread', 'mean'].map((n) => [n, gl!.getUniformLocation(p, n)]));
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, gl.createTexture());
  gl.texImage3D(gl.TEXTURE_2D_ARRAY, 0, gl.RGBA8, N, N, CLOTHS.length, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  CLOTHS.forEach((c, i) => {
    const px = packed(c);
    means[i] = average(px);
    gl!.texSubImage3D(gl!.TEXTURE_2D_ARRAY, 0, 0, 0, i, N, N, 1, gl!.RGBA, gl!.UNSIGNED_BYTE, px);
  });
  gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  sheet.addEventListener('webglcontextlost', () => { gl = null; });
  return gl;
}

const hex = (c: string) => { const n = parseInt(c.slice(1), 16); return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255] as const; };
interface Spec { stuff: Stuff; col: string; r: number; depth: number; stitch: string | null }
function read(s: string): Spec {
  const [stuff, col, ...rest] = s.trim().split(/\s+/), o: Spec = { stuff: STUFF.includes(stuff as Stuff) ? (stuff as Stuff) : 'felt', col: col ?? '#f4e6c8', r: 16, depth: stuff === 'paint' || stuff === 'wood' ? 5 : stuff === 'felt' ? 2 : 0, stitch: null };
  for (const x of rest) {
    const [k, v] = x.split('=');
    if (k === 'r') o.r = Number(v);
    else if (k === 'depth') o.depth = Number(v);
    else if (k === 'stitch') o.stitch = v;
    else if (k === 'flat') o.depth = 0;
  }
  return o;
}

interface Body { cv: HTMLCanvasElement; key: string; seed: number }
const bodies = new WeakMap<HTMLElement, Body>();
const pressed = new WeakSet<HTMLElement>();
let seeds = 0.13;
function paint(el: HTMLElement) {
  const spec = el.dataset.craft;
  if (!spec || !el.isConnected || !start() || !gl) return;
  const w = el.offsetWidth, h = el.offsetHeight;
  if (!w || !h) return;
  let b = bodies.get(el);
  if (!b) {
    const cv = document.createElement('canvas');
    cv.className = 'craft';
    cv.setAttribute('aria-hidden', 'true');
    b = { cv, key: '', seed: (seeds = (seeds + 0.618) % 1) * 7 };
    bodies.set(el, b);
  }
  if (b.cv.parentElement !== el) el.prepend(b.cv);
  const dpr = Math.min(3, devicePixelRatio || 1), down = pressed.has(el) || el.getAttribute('aria-pressed') === 'true' ? 1 : 0, off = (el as HTMLButtonElement).disabled ? 1 : 0;
  const key = [spec, w, h, dpr, down, off].join('|');
  if (key === b.key) return;
  b.key = key;
  const o = read(spec), W = Math.round((w + PAD * 2) * dpr), H = Math.round((h + PAD * 2) * dpr);
  if (sheet.width < W || sheet.height < H) {
    sheet.width = Math.max(sheet.width, W);
    sheet.height = Math.max(sheet.height, H);
  }
  gl.viewport(0, 0, W, H);
  gl.scissor(0, 0, W, H);
  gl.enable(gl.SCISSOR_TEST);
  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT);
  let c = hex(o.col) as readonly number[];
  if (off) { const l = c[0] * 0.3 + c[1] * 0.6 + c[2] * 0.1; c = c.map((x) => (x * 0.35 + l * 0.65) * 0.6 + 0.34); }
  gl.uniform2f(U.size, w, h);
  gl.uniform1f(U.dpr, dpr);
  gl.uniform1f(U.radius, o.r);
  gl.uniform1f(U.depth, o.depth);
  gl.uniform1f(U.press, down * 0.75);
  gl.uniform1f(U.seed, b.seed);
  gl.uniform1f(U.pad, PAD);
  gl.uniform1f(U.layer, LAYER[o.stuff]);
  gl.uniform1f(U.mean, means[LAYER[o.stuff]]);
  gl.uniform1i(U.stuff, STUFF.indexOf(o.stuff));
  gl.uniform3f(U.col, c[0], c[1], c[2]);
  gl.uniform3f(U.thread, ...hex(o.stitch ?? '#ffffff'));
  gl.uniform1f(U.hasThread, o.stitch ? 1 : 0);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  b.cv.width = W;
  b.cv.height = H;
  b.cv.style.cssText = `width:${W / dpr}px;height:${H / dpr}px;left:${-PAD}px;top:${-PAD}px`;
  b.cv.getContext('2d')!.drawImage(sheet, 0, sheet.height - H, W, H, 0, 0, W, H);
  el.style.setProperty('--sink', `${o.depth * down * 0.75}px`);
}

/** The patchwork cloth the town stands on, as a picture for the page behind everything. `px` is one patch. */
export function tablecloth(px = 190): string {
  const src = packed('linen'), m = average(src), d = Math.min(3, devicePixelRatio || 1), S = Math.round(px * d), P = Math.round(S / Math.max(1, Math.round(px / 95)));
  const weave = document.createElement('canvas'), w = document.createElement('canvas');
  weave.width = weave.height = N;
  const x = weave.getContext('2d')!, im = x.createImageData(N, N);
  for (let i = 0; i < N * N; i++) {
    const nx = src[i * 4] / 127.5 - 1, ny = src[i * 4 + 1] / 127.5 - 1, l = (0.97 - nx * 0.1 + ny * 0.14) * (1 + (((src[i * 4 + 2] / 255) * 1.5) / m - 1) * 0.2);
    im.data.set([l * 245, l * 245, l * 245, 255], i * 4);
  }
  x.putImageData(im, 0, 0);
  w.width = w.height = P;
  const wc = w.getContext('2d')!;
  wc.imageSmoothingQuality = 'high';
  wc.drawImage(weave, 0, 0, P, P);
  const out = document.createElement('canvas'), c = out.getContext('2d')!;
  out.width = out.height = S * 2;
  ['#a3c4bf', '#b0cec5', '#b4d1c9', '#9dbfbc'].forEach((col, i) => { c.fillStyle = col; c.fillRect((i % 2) * S, Math.floor(i / 2) * S, S, S); });
  c.globalCompositeOperation = 'multiply';
  c.fillStyle = c.createPattern(w, 'repeat')!;
  c.fillRect(0, 0, S * 2, S * 2);
  c.globalCompositeOperation = 'source-over';
  c.lineCap = 'round';
  const seam = (v: number, down: boolean) => {
    const g = down ? c.createLinearGradient(v - 9 * d, 0, v + 9 * d, 0) : c.createLinearGradient(0, v - 9 * d, 0, v + 9 * d);
    g.addColorStop(0, 'rgb(40 80 80 / 0)'); g.addColorStop(0.5, 'rgb(40 80 80 / .3)'); g.addColorStop(0.56, 'rgb(255 255 255 / .2)'); g.addColorStop(1, 'rgb(255 255 255 / 0)');
    c.fillStyle = g;
    if (down) c.fillRect(v - 9 * d, 0, 18 * d, S * 2); else c.fillRect(0, v - 9 * d, S * 2, 18 * d);
    const n = Math.round((S * 2) / (13 * d)), step = (S * 2) / n, at = v + 5 * d;
    for (const [o, col, wd] of [[1.1 * d, 'rgb(50 80 80 / .35)', 2.6 * d], [0, '#fbf3de', 2.2 * d]] as const) for (let i = 0; i < n; i++) {
      c.strokeStyle = col; c.lineWidth = wd; c.beginPath();
      if (down) { c.moveTo(at + o * 0.5, i * step + 2 * d + o); c.lineTo(at + o * 0.5, i * step + 9 * d + o); } else { c.moveTo(i * step + 2 * d, at + o); c.lineTo(i * step + 9 * d, at + o); }
      c.stroke();
    }
  };
  seam(S, true); seam(S, false);
  return `url(${out.toDataURL('image/webp', 0.92)}) 50% 0 / ${px * 2}px`;
}

export function startCraft(root: HTMLElement = document.body) {
  const size = new ResizeObserver((list) => list.forEach((e) => paint(e.target as HTMLElement)));
  const take = (n: Node) => {
    if (!(n instanceof HTMLElement)) return;
    for (const el of [n, ...n.querySelectorAll<HTMLElement>('[data-craft]')]) if (el.dataset.craft) {
      size.observe(el);
      paint(el);
    }
  };
  new MutationObserver((list) => {
    for (const m of list) {
      if (m.type === 'attributes') paint(m.target as HTMLElement);
      else m.addedNodes.forEach(take);
    }
  }).observe(root, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-craft', 'disabled', 'aria-pressed'] });
  take(root);
  const btn = (e: Event) => (e.target as HTMLElement).closest?.<HTMLElement>('button[data-craft]:not(:disabled)');
  addEventListener('pointerdown', (e) => { const b = btn(e); if (b) { pressed.add(b); paint(b); } }, true);
  for (const t of ['pointerup', 'pointercancel'] as const) addEventListener(t, () => root.querySelectorAll<HTMLElement>('button[data-craft]').forEach((b) => { if (pressed.delete(b)) paint(b); }), true);
}
