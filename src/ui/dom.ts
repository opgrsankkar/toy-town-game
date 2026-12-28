const files = import.meta.glob<string>('../sprites/*.webp', { eager: true, query: '?url', import: 'default' });
/** The address of a photographed model or a felt letter. */
export const pic = (name: string) => files[`../sprites/${name}.webp`];

type Kid = Node | string | number | null | undefined | false;
type Props = { class?: string; craft?: string; style?: string; onclick?: (e: MouseEvent) => void } & Record<string, unknown>;
/** Makes an element. Text always goes in as text, so nothing a player types can become markup. */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Props = {}, ...kids: (Kid | Kid[])[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === false || v === null) continue;
    if (k === 'class') e.className = v as string;
    else if (k === 'craft') e.dataset.craft = v as string;
    else if (k === 'style') e.style.cssText = v as string;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v as EventListener);
    else if (k in e && typeof v !== 'string') (e as Record<string, unknown>)[k] = v;
    else e.setAttribute(k, String(v));
  }
  e.append(...kids.flat().filter((x): x is Node | string | number => x !== null && x !== undefined && x !== false).map((x) => (x instanceof Node ? x : String(x))));
  return e;
}
export const img = (name: string, cls = '', alt = '') => h('img', { src: pic(name), class: cls, alt, draggable: 'false', decoding: 'async' });
export const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Splits money into tens, fives and ones, the way it would be counted out on a table. */
export function change(n: number) {
  const out: (10 | 5 | 1)[] = [];
  for (const c of [10, 5, 1] as const) while (n >= c) { out.push(c); n -= c; }
  return out;
}
/** Keeps the screen awake while a game is on. */
export function stayAwake() {
  let lock: { release(): Promise<void> } | null = null;
  const ask = async () => {
    if (document.visibilityState !== 'visible') return;
    try { lock = await (navigator as unknown as { wakeLock?: { request(t: 'screen'): Promise<{ release(): Promise<void> }> } }).wakeLock?.request('screen') ?? null; } catch { lock = null; }
  };
  document.addEventListener('visibilitychange', ask);
  addEventListener('pointerdown', () => { if (!lock) void ask(); });
  void ask();
}
export const store = {
  get<T>(k: string): T | null { try { return JSON.parse(localStorage.getItem('tuppenny.' + k) ?? 'null') as T | null; } catch { return null; } },
  set(k: string, v: unknown) { try { if (v === null) localStorage.removeItem('tuppenny.' + k); else localStorage.setItem('tuppenny.' + k, JSON.stringify(v)); } catch { /* private window */ } },
};
