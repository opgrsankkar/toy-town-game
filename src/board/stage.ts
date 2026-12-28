import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { setSheen } from '../art/materials.ts';
import { HALF_TOWN, edge } from './track.ts';
import { clamp, lerp } from '../shared/rng.ts';

export type Quality = 'high' | 'medium' | 'low';
const quadVert = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

/** Soft contact shadows from the depth buffer, for a perspective camera. */
const aoFrag = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform highp sampler2D tDepth;
uniform vec2 uTexel, uTan;
uniform vec2 uNF;
float eye(vec2 uv){ float d = texture2D(tDepth, uv).x; return uNF.x*uNF.y/(uNF.y - d*(uNF.y-uNF.x)); }
vec3 pos(vec2 uv){ float z = eye(uv); return vec3((uv*2.0-1.0)*uTan*z, -z); }
float hash(vec2 p){ return fract(52.9829189*fract(dot(p, vec2(0.06711056,0.00583715)))); }
void main(){
  vec3 p = pos(vUv);
  vec3 r = pos(vUv+vec2(uTexel.x,0.))-p, l = p-pos(vUv-vec2(uTexel.x,0.));
  vec3 u = pos(vUv+vec2(0.,uTexel.y))-p, d = p-pos(vUv-vec2(0.,uTexel.y));
  vec3 n = normalize(cross(abs(r.z)<abs(l.z)?r:l, abs(u.z)<abs(d.z)?u:d));
  float rot = hash(gl_FragCoord.xy)*6.2831853, occ = 0.0;
  for(int i=0;i<16;i++){
    float t=(float(i)+0.5)/16.0, a=rot+float(i)*2.39996, rad=0.85*t;
    vec3 v = pos(vUv + vec2(cos(a),sin(a))*rad/(uTan*-p.z)*0.5) - p;
    float vv = dot(v,v);
    occ += max(0.0,1.0-vv/1.0)*max(0.0,dot(v,n)-0.02)/(vv+0.02)*0.3;
  }
  gl_FragColor = vec4(vec3(clamp(1.0-occ*2.3/16.0,0.0,1.0)),1.0);
}`;
const blurFrag = /* glsl */ `
precision highp float; varying vec2 vUv; uniform sampler2D tColor; uniform vec2 uDir;
void main(){ vec4 s=vec4(0.); float w=0.; for(int i=-4;i<=4;i++){ float f=float(i), g=exp(-f*f/8.0); vec4 c=texture2D(tColor,vUv+uDir*f); if(!(c.r<60.0&&c.g<60.0&&c.b<60.0)) c=vec4(0.8); s+=c*g; w+=g; } gl_FragColor=s/w; }`;
const finalFrag = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D tColor, tBlur, tAO;
uniform float uAO, uTime, uVig;
uniform mat3 uHoop; // screen to the ground, where the edge of town is at 1
uniform float uClose;
uniform vec3 uGrade;
vec3 aces(vec3 x){ return clamp((x*(2.35*x+0.05))/(x*(2.18*x+0.62)+0.13),0.,1.); }
float hash(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
void main(){
  vec3 c = texture2D(tColor,vUv).rgb, b = texture2D(tBlur,vUv).rgb;
  float ao = mix(1.0, texture2D(tAO,vUv).r, uAO);
  vec3 shade = mix(vec3(0.38,0.25,0.27),vec3(1.),ao);
  // The table falls out of focus round the town, as in a photograph of something small.
  vec3 ground = uHoop * vec3(vUv*2.0-1.0,1.0);
  float far = smoothstep(1.06,1.5,pow(dot(pow(abs(ground.xy/ground.z),vec2(6.)),vec2(1.)),1./6.));
  far = max(far, uClose * 0.68 * smoothstep(0.23,0.51,abs(vUv.y-0.5)));
  c = mix(c*shade,b*shade,far);
  c += max(b-0.95,0.0)*0.3;
  c = aces(c);
  float l = dot(c,vec3(0.299,0.587,0.114));
  c = mix(vec3(l),c,1.12)*uGrade;
  vec2 q=vUv-0.5; c*=1.0-smoothstep(0.32,0.9,length(q))*uVig;
  c = mix(c*12.92, 1.055*pow(max(c,0.),vec3(1./2.4))-0.055, step(0.0031308,c));
  c += (hash(vUv+fract(uTime))-0.5)*0.012;
  gl_FragColor = vec4(c,1.);
}`;

export interface Mood {
  name: string;
  sun: string; sunI: number; from: [number, number, number];
  sky: string; ground: string; hemiI: number; env: number;
  bg: string; grade: [number, number, number]; vig: number; glow: number; lamps: number;
}
export const MOODS: Record<string, Mood> = {
  morning: { name: 'morning', sun: '#ffe9c8', sunI: 2.9, from: [-13, 20, 7], sky: '#dcebff', ground: '#d9b088', hemiI: 0.85, env: 0.3, bg: '#8fb0b4', grade: [1.02, 1, 0.965], vig: 0.3, glow: 0.12, lamps: 0 },
  golden: { name: 'golden', sun: '#ffc27a', sunI: 4.0, from: [-19, 12, 5], sky: '#e5d6ee', ground: '#d08d62', hemiI: 0.8, env: 0.28, bg: '#a98a70', grade: [1.04, 0.985, 0.92], vig: 0.4, glow: 0.8, lamps: 0.25 },
  evening: { name: 'evening', sun: '#a9bdf5', sunI: 0.95, from: [-10, 18, 8], sky: '#7f92d8', ground: '#6a4a58', hemiI: 0.75, env: 0.14, bg: '#2b2f4d', grade: [1.0, 0.97, 1.0], vig: 0.6, glow: 2.6, lamps: 1 },
};

const FOV = 20;
export class Stage {
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(FOV, 1, 4, 240);
  renderer: THREE.WebGLRenderer;
  sun = new THREE.DirectionalLight();
  hemi = new THREE.HemisphereLight();
  quality: Quality = 'high';
  mood: Mood = MOODS.morning;
  /** The part of the screen, in CSS pixels, that the hoop should fill. */
  frame = { x: 0, y: 0, w: innerWidth, h: innerHeight };
  /** How far beyond the edge of town must stay inside the frame. */
  reach = 0.75;
  private overview = { dist: 0, dx: 0, dy: 0, bottom: 0 };
  private projection = new THREE.Matrix4();
  elevation = 61;
  nudge = new THREE.Vector3();
  private rt!: THREE.WebGLRenderTarget;
  private ao: THREE.WebGLRenderTarget[] = [];
  private bl: THREE.WebGLRenderTarget[] = [];
  private qs = new THREE.Scene();
  private qc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private quad: THREE.Mesh;
  private mats: Record<'ao' | 'blur' | 'final', THREE.ShaderMaterial>;
  private frameNo = 0;
  private auto = { t: 0, n: 0, slow: 0, rest: 2 };
  autoQuality = true;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.NoToneMapping;
    const pm = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.background = new THREE.Color();
    this.renderer.info.autoReset = false;
    this.sun.castShadow = true;
    this.sun.shadow.radius = 4;
    this.sun.shadow.bias = -0.0005;
    this.sun.shadow.normalBias = 0.03;
    const sc = this.sun.shadow.camera;
    sc.left = sc.bottom = -(HALF_TOWN + 5);
    sc.right = sc.top = HALF_TOWN + 5;
    sc.near = 1;
    sc.far = 70;
    this.scene.add(this.sun, this.sun.target, this.hemi);
    const mk = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>) => new THREE.ShaderMaterial({ vertexShader: quadVert, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false });
    this.mats = {
      ao: mk(aoFrag, { tDepth: { value: null }, uTexel: { value: new THREE.Vector2() }, uTan: { value: new THREE.Vector2() }, uNF: { value: new THREE.Vector2() } }),
      blur: mk(blurFrag, { tColor: { value: null }, uDir: { value: new THREE.Vector2() } }),
      final: mk(finalFrag, { tColor: { value: null }, tBlur: { value: null }, tAO: { value: null }, uAO: { value: 1 }, uTime: { value: 0 }, uVig: { value: 0.3 }, uHoop: { value: new THREE.Matrix3() }, uClose: { value: 0 }, uGrade: { value: new THREE.Vector3(1, 1, 1) } }),
    };
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mats.final);
    this.quad.frustumCulled = false;
    this.qs.add(this.quad);
    this.setMood(MOODS.morning);
    this.setQuality('high');
  }

  setMood(m: Mood) {
    this.mood = m;
    this.sun.color.set(m.sun);
    this.sun.intensity = m.sunI;
    this.sun.position.set(...m.from).setLength(34);
    this.hemi.color.set(m.sky);
    this.hemi.groundColor.set(m.ground);
    this.hemi.intensity = m.hemiI;
    this.scene.environmentIntensity = m.env;
    (this.scene.background as THREE.Color).set(m.bg);
    this.mats.final.uniforms.uGrade.value.set(...m.grade);
    this.mats.final.uniforms.uVig.value = m.vig;
  }

  setQuality(q: Quality) {
    this.quality = q;
    this.auto = { t: 0, n: 0, slow: 0, rest: 1.5 };
    setSheen(q !== 'low');
    const size = q === 'high' ? 2048 : q === 'medium' ? 1536 : 1024;
    this.sun.shadow.mapSize.set(size, size);
    this.sun.shadow.map?.dispose();
    this.sun.shadow.map = null;
    this.resize();
  }
  /** Steps the quality down until frames arrive on time. */
  watch(raw: number) {
    const a = this.auto;
    if (!this.autoQuality || raw > 0.5 || this.quality === 'low') return;
    if (a.rest > 0) return void (a.rest -= raw);
    a.t += raw;
    a.n++;
    if (a.t < 1) return;
    const mean = a.t / a.n;
    a.t = a.n = 0;
    a.slow = mean > 1 / 44 ? a.slow + 1 : 0;
    if (a.slow >= (mean > 1 / 28 ? 2 : 4)) this.setQuality(this.quality === 'high' ? 'medium' : 'low');
  }

  resize() {
    const w = Math.max(1, innerWidth), h = Math.max(1, innerHeight), q = this.quality;
    const dpr = Math.min(devicePixelRatio || 1, q === 'high' ? 2 : q === 'medium' ? 1.4 : 1, q === 'low' ? 800 / Math.min(w, h) : 9);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    const W = Math.round(w * dpr), H = Math.round(h * dpr);
    for (const t of [this.rt, ...this.ao, ...this.bl]) t?.dispose();
    this.rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: q === 'low' ? 2 : 4 });
    this.rt.depthTexture = new THREE.DepthTexture(W, H, THREE.UnsignedIntType);
    const half = (type: THREE.TextureDataType) => new THREE.WebGLRenderTarget(Math.ceil(W / 2), Math.ceil(H / 2), { type, depthBuffer: false });
    this.ao = [half(THREE.UnsignedByteType), half(THREE.UnsignedByteType)];
    this.bl = [half(THREE.HalfFloatType), half(THREE.HalfFloatType)];
    this.place();
  }

  /** Aims the camera so the hoop exactly fills `frame`, whatever shape the screen is. */
  place() {
    const w = innerWidth, h = innerHeight, f = this.frame, c = this.camera, e = (this.elevation * Math.PI) / 180;
    c.aspect = w / h;
    c.clearViewOffset();
    const aim = (dist: number) => {
      c.position.set(this.nudge.x, Math.sin(e) * dist, Math.cos(e) * dist + this.nudge.z);
      c.lookAt(this.nudge.x, 0, this.nudge.z);
      c.updateMatrixWorld();
      c.updateProjectionMatrix();
    };
    const box = () => {
      let l = 9, r = -9, t = -9, b = 9;
      const v = new THREE.Vector3();
      for (let i = 0; i < 48; i++) {
        const p = edge((i / 48) * Math.PI * 2, this.reach);
        v.set(p.x + this.nudge.x, i > 24 ? 0.5 : -0.75, p.z + this.nudge.z).project(c);
        l = Math.min(l, v.x);
        r = Math.max(r, v.x);
        b = Math.min(b, v.y);
        t = Math.max(t, v.y);
      }
      return { l, r, t, b };
    };
    let lo = 12, hi = 200;
    for (let i = 0; i < 22; i++) {
      const d = (lo + hi) / 2;
      aim(d);
      const q = box();
      if (((q.r - q.l) / 2) * w <= f.w && ((q.t - q.b) / 2) * h <= f.h) hi = d;
      else lo = d;
    }
    aim(hi);
    const q = box();
    const cx = ((q.l + q.r) / 4 + 0.5) * w, cy = (0.5 - (q.t + q.b) / 4) * h;
    const dx = f.x + f.w / 2 - cx, dy = f.y + f.h / 2 - cy;
    this.overview = { dist: hi, dx, dy, bottom: (f.y + f.h / 2) / h + (q.t - q.b) / 4 };
    this.focus({ x: 0, z: 0, close: 0 });
  }

  /** Reuse the fitted distance and lens shift. Only layout changes need the fit search. */
  focus({ x, z, close, lift = 0 }: { x: number; z: number; close: number; lift?: number }) {
    const c = this.camera, o = this.overview, w = innerWidth, h = innerHeight;
    const e = (lerp(this.elevation, 47, close) + lift) * Math.PI / 180;
    const span = 7.6 * h / Math.max(1, Math.min(this.frame.w, this.frame.h));
    const near = span / (2 * Math.tan(FOV * Math.PI / 360));
    const dist = o.dist * Math.pow(near / o.dist, close);
    const y = 0.58 * close;
    // Near the rim, look a little inwards: town is better than tablecloth. A narrow screen has less to spare.
    // Side columns occupy the full height in crowded games. Reserve space for
    // both the label and the plot even when the board itself is landscape.
    const width = Math.min(w, this.frame.w);
    const pull = clamp(0.24 * (width / h) - 0.08, 0.05, 0.22);
    x *= 1 - pull * close;
    z *= 1 - 0.12 * close;
    x += this.nudge.x;
    z += this.nudge.z;
    c.position.set(x, y + Math.sin(e) * dist, z + Math.cos(e) * dist);
    c.lookAt(x, y, z);
    c.updateMatrixWorld();
    c.setViewOffset(w, h, -o.dx * (1 - close), -o.dy * (1 - close), w, h);
    // Invert the plane projection so even an off-axis close-up blurs at the real rim.
    const m = this.projection.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse).elements;
    const u = this.mats.final.uniforms;
    u.uHoop.value.set(m[0]*HALF_TOWN, m[8]*HALF_TOWN, m[12], m[1]*HALF_TOWN, m[9]*HALF_TOWN, m[13], m[3]*HALF_TOWN, m[11]*HALF_TOWN, m[15]).invert();
    u.uClose.value = close;
  }

  hoop() { return { y1: this.overview.bottom }; }
  toScreen(p: THREE.Vector3) {
    const v = p.clone().project(this.camera);
    return { x: (v.x * 0.5 + 0.5) * innerWidth, y: (0.5 - v.y * 0.5) * innerHeight };
  }
  /** World point under a screen position, at height `y`. */
  toWorld(x: number, y: number, height = 3) {
    const n = new THREE.Vector3((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2, 0.5).unproject(this.camera), o = this.camera.position;
    const d = n.sub(o).normalize();
    return o.clone().addScaledVector(d, (height - o.y) / d.y);
  }

  private pass(m: THREE.ShaderMaterial, t: THREE.WebGLRenderTarget | null) {
    this.quad.material = m;
    this.renderer.setRenderTarget(t);
    this.renderer.render(this.qs, this.qc);
  }
  render(time: number) {
    const r = this.renderer, low = this.quality === 'low';
    r.info.reset();
    this.frameNo++;
    // Shadows are a second trip through the town. Weak tablets take it every third frame.
    r.shadowMap.autoUpdate = false;
    r.shadowMap.needsUpdate = this.quality === 'high' || this.frameNo % (low ? 3 : 2) === 0;
    r.setRenderTarget(this.rt);
    r.clear();
    r.render(this.scene, this.camera);
    const b = this.mats.blur.uniforms, c = this.camera;
    if (!low) {
      const a = this.mats.ao.uniforms, th = Math.tan((c.fov * Math.PI) / 360);
      a.tDepth.value = this.rt.depthTexture;
      a.uTan.value.set(th * c.aspect, th);
      a.uNF.value.set(c.near, c.far);
      a.uTexel.value.set(1 / this.ao[0].width, 1 / this.ao[0].height);
      this.pass(this.mats.ao, this.ao[0]);
      for (const [from, to, x, y] of [[0, 1, 0.9, 0], [1, 0, 0, 0.9]] as const) {
        b.tColor.value = this.ao[from].texture;
        b.uDir.value.set(x / this.ao[0].width, y / this.ao[0].height);
        this.pass(this.mats.blur, this.ao[to]);
      }
    }
    const spread = clamp(this.bl[0].height / 420, 0.7, 2.4);
    b.tColor.value = this.rt.texture;
    b.uDir.value.set(spread / this.bl[0].width, 0);
    this.pass(this.mats.blur, this.bl[1]);
    b.tColor.value = this.bl[1].texture;
    b.uDir.value.set(0, spread / this.bl[0].height);
    this.pass(this.mats.blur, this.bl[0]);
    const f = this.mats.final.uniforms;
    f.tColor.value = this.rt.texture;
    f.tBlur.value = this.bl[0].texture;
    f.tAO.value = this.ao[0].texture;
    f.uAO.value = low ? 0 : 1;
    f.uTime.value = time;
    this.pass(this.mats.final, null);
  }
}
