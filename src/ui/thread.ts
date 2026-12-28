/** A line of running stitch round a card, which comes undone as time runs out. */
export function thread() {
  const ns = 'http://www.w3.org/2000/svg', s = document.createElementNS(ns, 'svg'), mk = (cls: string) => { const r = document.createElementNS(ns, 'rect'); r.setAttribute('class', cls); r.setAttribute('rx', '15'); r.setAttribute('pathLength', '1000'); return r; };
  s.setAttribute('class', 'thread');
  const id = 'm' + Math.random().toString(36).slice(2), mask = document.createElementNS(ns, 'mask'), cut = mk('cut');
  mask.id = id;
  mask.append(cut);
  const line = mk('line'), sh = mk('shade');
  line.setAttribute('mask', `url(#${id})`);
  sh.setAttribute('mask', `url(#${id})`);
  s.append(mask, mk('holes'), sh, line);
  return s;
}
export const unpick = (el: HTMLElement, left: number) => {
  const c = el.querySelector<SVGRectElement>('.thread .cut');
  if (c) c.style.strokeDasharray = `${Math.min(1, left) * 1000} 2000`;
  el.classList.toggle('hurry', left < 0.34);
};
