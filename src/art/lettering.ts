import * as THREE from 'three';

export const FONT = '"Fredoka Variable", system-ui, sans-serif';
export const loadFonts = () => Promise.all([400, 500, 600, 700].map((w) => document.fonts.load(`${w} 40px "Fredoka Variable"`, 'Aa0')));

/**
 * Turns flat ink into satin stitch: each shape swells in the middle, and threads run
 * across it at a slant. Returns colour (with alpha) and a normal map.
 */
export function embroider(src: HTMLCanvasElement, slant = 0.9, thread = 5.2, puff = 7) {
  const w = src.width, h = src.height, cx = src.getContext('2d')!;
  const soft = document.createElement('canvas');
  soft.width = w;
  soft.height = h;
  const sc = soft.getContext('2d', { willReadFrequently: true })!;
  sc.filter = `blur(${puff}px)`;
  sc.drawImage(src, 0, 0);
  const a = cx.getImageData(0, 0, w, h), b = sc.getImageData(0, 0, w, h).data, d = a.data, H = new Float32Array(w * h);
  const cs = Math.cos(slant), sn = Math.sin(slant);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, al = d[i * 4 + 3] / 255;
    if (al <= 0.02) continue;
    const across = (x * cs + y * sn) / thread, f = across - Math.floor(across), line = Math.sin(f * Math.PI);
    const dome = Math.min(1, Math.max(0, (b[i * 4 + 3] / 255 - 0.35) * 1.7));
    H[i] = al * (dome * 4.2 + line * 0.75);
    const n = Math.sin(Math.floor(across) * 127.1) * 0.05, k = 0.8 + line * 0.26 + n;
    for (let c = 0; c < 3; c++) d[i * 4 + c] = Math.min(255, d[i * 4 + c] * k);
  }
  const nor = new ImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, l = H[x ? i - 1 : i], r = H[x < w - 1 ? i + 1 : i], u = H[y ? i - w : i], dn = H[y < h - 1 ? i + w : i];
    const nx = (l - r) * 0.55, ny = (dn - u) * 0.55, inv = 1 / Math.hypot(nx, ny, 1);
    nor.data[i * 4] = (nx * inv * 0.5 + 0.5) * 255;
    nor.data[i * 4 + 1] = (ny * inv * 0.5 + 0.5) * 255;
    nor.data[i * 4 + 2] = (inv * 0.5 + 0.5) * 255;
    nor.data[i * 4 + 3] = 255;
  }
  const out = document.createElement('canvas'), nc = document.createElement('canvas');
  out.width = nc.width = w;
  out.height = nc.height = h;
  out.getContext('2d')!.putImageData(a, 0, 0);
  nc.getContext('2d')!.putImageData(nor, 0, 0);
  return { color: out, normal: nc };
}

/** Lays words out in one texture, so every embroidered label on the board is a single draw call. */
export class LabelAtlas {
  private canvas = document.createElement('canvas');
  private cells: { u: number; v: number }[] = [];
  readonly cw = 512;
  readonly ch = 272;
  private cols = 4;
  private rows: number;
  constructor(labels: { text: string; small?: string; color: string; draw?: (c: CanvasRenderingContext2D, w: number, h: number) => void }[]) {
    this.rows = Math.ceil(labels.length / this.cols);
    this.canvas.width = this.cw * this.cols;
    this.canvas.height = this.ch * this.rows;
    const c = this.canvas.getContext('2d', { willReadFrequently: true })!;
    labels.forEach((l, i) => {
      const x = (i % this.cols) * this.cw, y = Math.floor(i / this.cols) * this.ch;
      this.cells.push({ u: x / this.canvas.width, v: 1 - (y + this.ch) / this.canvas.height });
      c.save();
      c.translate(x, y);
      if (l.draw) l.draw(c, this.cw, this.ch);
      else {
        let size = 172;
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        do c.font = `700 ${(size -= 4)}px ${FONT}`;
        while (c.measureText(l.text).width > this.cw - 36);
        c.fillStyle = l.color;
        c.fillText(l.text, this.cw / 2, this.ch - 96);
        if (l.small) {
          size = 78;
          do c.font = `600 ${(size -= 2)}px ${FONT}`;
          while (c.measureText(l.small).width > this.cw - 44);
          c.fillText(l.small, this.cw / 2, 48);
        }
      }
      c.restore();
    });
  }
  /** A flat quad for one label, `w` world units wide, lying on the XZ plane. */
  quad(i: number, w: number, m: THREE.Matrix4) {
    const g = new THREE.PlaneGeometry(w, (w * this.ch) / this.cw).rotateX(-Math.PI / 2), uv = g.attributes.uv as THREE.BufferAttribute, c = this.cells[i];
    for (let k = 0; k < uv.count; k++) uv.setXY(k, c.u + uv.getX(k) / this.cols, c.v + uv.getY(k) / this.rows);
    return g.toNonIndexed().applyMatrix4(m);
  }
  material() {
    const { color, normal } = embroider(this.canvas);
    const t = (cv: HTMLCanvasElement, srgb: boolean) => {
      const x = new THREE.CanvasTexture(cv);
      x.anisotropy = 8;
      if (srgb) x.colorSpace = THREE.SRGBColorSpace;
      return x;
    };
    return new THREE.MeshPhysicalMaterial({ map: t(color, true), normalMap: t(normal, false), transparent: true, roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  }
}
