// Shared parts for the interactive figures: controls, canvases, wipes, loops and small charts.
export const base = new URL('.', import.meta.url);

// Addresses of files next to the page.
export const media = name => new URL('media/' + name, base).href;
export const data = name => new URL('data/' + name, base).href;
export const INK = {
  text: '#f4efe9',
  soft: '#d8d1d9',
  muted: '#b7afba',
  line: '#3a353c',
  panel: '#201d22',
  bg: '#18161a',
  stage: '#100e11',
  peach: '#ffad8b',
  s1: '#3987e5',
  s2: '#d95926',
  s3: '#199e70',
  s4: '#c98500',
  good: '#5cc79a',
  bad: '#f08a86'
};
export const SERIES = [INK.s1, INK.s2, INK.s3, INK.s4];
export const calm =
    globalThis.matchMedia?.('(prefers-reduced-motion:reduce)').matches ?? false;  // also imported by workers
export const narrow = (globalThis.innerWidth ?? 1200) <
    640;  // charts are drawn in fewer units on phones so their text stays readable

// Small number helpers. num() formats for display.
export const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
export const lerp = (a, b, t) => a + (b - a) * t;
export const num = (v, d = 0) =>
    Number(v).toLocaleString('en-US', {minimumFractionDigits: d, maximumFractionDigits: d});

// Creates an HTML element with properties, listeners and children.
export function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === false) continue;
    if (k === 'class')
      node.className = v;
    else if (k === 'html')
      node.innerHTML = v;  // only ever used with fixed strings written in the demos
    else if (k.startsWith('on'))
      node.addEventListener(k.slice(2), v);
    else if (k === 'style' && typeof v === 'object')
      for (const [a, b] of Object.entries(v)) node.style.setProperty(a, b);
    else
      node.setAttribute(k, v === true ? '' : v);
  }
  node.append(...children.flat().filter(c => c !== undefined && c !== null));
  return node;
}
const NS = 'http://www.w3.org/2000/svg';

// Creates an SVG element.
export function svg(tag, props = {}, ...children) {
  const node = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(props))
    if (v !== undefined) k.startsWith('on') ? node.addEventListener(k.slice(2), v) : node.setAttribute(k, v);
  node.append(...children.flat().filter(c => c !== undefined && c !== null));
  return node;
}

/* Layout ---------------------------------------------------------------- */
export const stage = (cls = '', ...kids) => el('div', {class: 'stage ' + cls}, kids);

// Layout helpers.
export const controls = (...kids) => el('div', {class: 'controls'}, kids);
export const stack = (...kids) => el('div', {class: 'controls stack'}, kids);
export const split = (a, b) => el('div', {class: 'split'}, a, b);
export const cell = (title, ...kids) =>
    el('div', {class: 'cell'}, title ? el('p', {class: 'cell-title'}, title) : null, kids);
export const say = (text = '') => el('p', {class: 'say', 'aria-live': 'polite'}, text);

// Replaces the content of a node with text and highlighted parts.
export function rich(node, ...parts) {
  node.replaceChildren(...parts.map(p => Array.isArray(p) ? el('b', {class: p[1]}, p[0]) : p));
  return node;
}
export const legend = items =>
    el('div', {class: 'legend'},
       items.map(
           ([name, color, line]) =>
               el('span', {}, el('i', {class: line ? 'line' : undefined, style: {'--c': color}}), name)));

/* Controls -------------------------------------------------------------- */
export function slider({label, min = 0, max = 1, step = .01, value, fmt = v => String(v), on}) {
  const out = el('output', {}, fmt(value));
  const input = el('input', {type: 'range', min, max, step, value, 'aria-label': label});
  const paint = () => {
    input.style.setProperty('--fill', (100 * (input.value - min) / (max - min)) + '%');
    out.textContent = fmt(+input.value);
    input.setAttribute('aria-valuetext', fmt(+input.value));
  };
  input.addEventListener('input', () => {
    paint();
    on?.(+input.value);
  });
  paint();
  const node = el('label', {class: 'ctl range'}, el('span', {}, label, out), input);
  node.get = () => +input.value;
  node.set = (v, fire) => {
    input.value = v;
    paint();
    if (fire) on?.(+input.value);
  };
  node.input = input;
  return node;
}

// A row of buttons, one of which is active.
export function seg({label, options, value, on}) {
  const buttons = options.map(
      ([v, name]) =>
          el('button',
             {type: 'button', 'aria-pressed': String(v === value), onclick: () => node.set(v, true)}, name));
  const node = el(
      'fieldset', {class: 'ctl'}, label ? el('legend', {}, label) : null, el('div', {class: 'seg'}, buttons));
  node.value = value;
  node.get = () => node.value;
  node.set = (v, fire) => {
    node.value = v;
    options.forEach(([o], i) => buttons[i].setAttribute('aria-pressed', String(o === v)));
    if (fire) on?.(v);
  };
  return node;
}

// A checkbox with a label.
export function toggle({label, value = false, on}) {
  const input = el('input', {type: 'checkbox'});
  input.checked = value;
  input.addEventListener('change', () => on?.(input.checked));
  const node = el('label', {class: 'check'}, input, label);
  node.get = () => input.checked;
  node.set = v => {
    input.checked = v;
  };
  return node;
}
export const button = (label, on, primary) =>
    el('button', {type: 'button', class: 'btn' + (primary ? ' primary' : ''), onclick: on}, label);

// A drop-down list.
export function select({label, options, value, on}) {
  const input = el('select', {class: 'select', 'aria-label': label}, options.map(([v, name]) => {
    const o = el('option', {value: v}, name);
    o.selected = v === value;
    return o;
  }));
  input.addEventListener('change', () => on?.(input.value));
  const node = el('label', {class: 'ctl'}, el('span', {}, label), input);
  node.get = () => input.value;
  node.set = v => {
    input.value = v;
  };
  return node;
}

// A row of labeled numbers that can be updated.
export function stats(names) {
  const slots = {};
  const node = el(
      'div', {class: 'stats'},
      Object.entries(names).map(
          ([k, name]) => el('div', {class: 'stat'}, el('span', {}, name), slots[k] = el('strong', {}, '–'))));
  node.set = (k, v, unit, cls) => {
    slots[k].replaceChildren(String(v), ...(unit ? [el('small', {}, unit)] : []));
    slots[k].className = cls || '';
  };
  return node;
}

/* Canvases and loops ---------------------------------------------------- */
// Fixed drawing size in CSS-like units; the backing store follows the display density.
export function canvas(w, h, label, {pixel = false, alpha = true} = {}) {
  const c = el('canvas', {role: 'img', 'aria-label': label});
  const k = pixel ? 1 : Math.min(2, Math.max(1, devicePixelRatio || 1));
  c.width = Math.round(w * k);
  c.height = Math.round(h * k);
  c.style.aspectRatio = w + '/' + h;
  if (pixel) c.classList.add('pixels');
  const g = c.getContext('2d', {alpha});
  g.scale(k, k);
  c.w = w;
  c.h = h;
  c.g = g;
  c.k = k;
  return c;
}
// Pointer position in the canvas's own units.
export function at(e, c) {
  const r = c.getBoundingClientRect();
  return [
    (e.clientX - r.left) * (c.w ?? c.width) / r.width, (e.clientY - r.top) * (c.h ?? c.height) / r.height
  ];
}

// Pointer dragging on a canvas, for mouse and touch.
export function drag(c, {down, move, up}) {
  let id = null;
  c.addEventListener('pointerdown', e => {
    if (e.button) return;
    const p = at(e, c);
    if (down?.(...p, e) === false) return;
    id = e.pointerId;
    c.setPointerCapture(id);
    e.preventDefault();
  });
  c.addEventListener('pointermove', e => {
    if (e.pointerId === id) move?.(...at(e, c), e);
  });
  const end = e => {
    if (e.pointerId === id) {
      id = null;
      up?.();
    }
  };
  c.addEventListener('pointerup', end);
  c.addEventListener('pointercancel', end);
}
// Let a canvas object be moved from the keyboard as well.
export function arrows(c, move) {
  c.tabIndex = 0;
  c.setAttribute('role', 'application');
  c.addEventListener('keydown', e => {
    const d = {ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1]}[e.key];
    if (d) {
      e.preventDefault();
      move(d[0] * (e.shiftKey ? 4 : 1), d[1] * (e.shiftKey ? 4 : 1));
    }
  });
}
// Runs only while the figure is on screen and the tab is visible.
export function loop(node, step) {
  let seen = false, want = true, id = 0, last = 0;
  const tick = t => {
    id = 0;
    if (!seen || !want || document.hidden) return;
    const dt = Math.min(.05, Math.max(0, t - last) / 1000 || .016);
    last = t;
    if (step(dt, t / 1000) !== false)
      id = requestAnimationFrame(tick);
    else
      want = false;
  };
  const kick = () => {
    if (!id && seen && want && !document.hidden) {
      last = performance.now();
      id = requestAnimationFrame(tick);
    }
  };
  new IntersectionObserver(l => {
    seen = l[l.length - 1].isIntersecting;
    kick();
  }, {rootMargin: '80px'}).observe(node);
  document.addEventListener('visibilitychange', kick);
  return {
    start() {
      want = true;
      kick();
    },
    stop() { want = false; },
    get running() { return want; }
  };
}

// A button that starts and stops an animation.
export function playPause(run, {value = !calm, labels = ['Pause', 'Play']} = {}) {
  const b = button(value ? labels[0] : labels[1], () => {
    value = !value;
    b.textContent = value ? labels[0] : labels[1];
    value ? run.start() : run.stop();
  });
  if (!value) run.stop();
  b.set = v => {
    if (v !== value) b.click();
  };
  return b;
}

// Loads an image.
export function image(src) {
  return new Promise((ok, no) => {
    const i = new Image();
    i.onload = () => ok(i);
    i.onerror = () => no(Error('Could not load ' + src));
    i.src = src;
  });
}

// Loads an image and returns its pixels at the given size.
export async function pixels(src, w, h, fit = 'cover') {
  const im = typeof src === 'string' ? await image(src) : src;
  const c = document.createElement('canvas');
  const iw = im.naturalWidth || im.width, ih = im.naturalHeight || im.height;
  if (!h) h = Math.round(w * ih / iw);
  c.width = w;
  c.height = h;
  const g = c.getContext('2d', {willReadFrequently: true});
  const s = Math.max(w / iw, h / ih);
  g.imageSmoothingQuality = 'high';
  g.drawImage(im, (w - iw * s) / 2, (h - ih * s) / 2, iw * s, ih * s);
  return g.getImageData(0, 0, w, h);
}
export function put(c, rgba, w, h) {
  if (c.width !== w || c.height !== h) {
    c.width = w;
    c.height = h;
  }
  c.getContext('2d').putImageData(rgba instanceof ImageData ? rgba : new ImageData(rgba, w, h), 0, 0);
}

// Fetches a gzip file and unpacks it.
export async function gunzip(url) {
  const r = await fetch(url);
  if (!r.ok) throw Error(`${url}: ${r.status}`);
  const raw = new Uint8Array(await r.arrayBuffer());
  if (raw[0] !== 31 || raw[1] !== 139) return raw.buffer;  // the server already unpacked it
  return new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}
export const json = async name => (await fetch(data(name))).json();

// Seeded random numbers, so that figures look the same on every visit.
export function random(seed) {
  let a = seed >>> 0;
  return () => {
    a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

// Halton sequence.
export const halton = (i, b) => {
  let f = 1, r = 0;
  while (i > 0) {
    f /= b;
    r += f * (i % b);
    i = Math.floor(i / b);
  }
  return r;
};

/* Wipe comparison ------------------------------------------------------- */
export function bindWipe(node, on) {
  const input = node.querySelector('input'), left = node.querySelector('.left'),
        right = node.querySelector('.right');
  let id = null;
  const paint = () => {
    const x = +input.value;
    node.style.setProperty('--x', x + '%');
    if (left) left.style.opacity = x < 12 ? 0 : 1;
    if (right) right.style.opacity = x > 88 ? 0 : 1;
    input.setAttribute('aria-valuetext', `${Math.round(x)}% ${left?.textContent ?? ''}`);
    on?.(x / 100);
  };
  const go = e => {
    const r = node.getBoundingClientRect();
    input.value = 100 * (e.clientX - r.left) / r.width;
    paint();
  };
  // The divider follows the pointer from the first touch, so it can be grabbed anywhere.
  node.addEventListener('pointerdown', e => {
    if (e.button) return;
    id = e.pointerId;
    node.setPointerCapture(id);
    go(e);
    input.focus({preventScroll: true});
    e.preventDefault();
  });
  node.addEventListener('pointermove', e => {
    if (e.pointerId === id) go(e);
  });
  const end = e => {
    if (e.pointerId === id) id = null;
  };
  node.addEventListener('pointerup', end);
  node.addEventListener('pointercancel', end);
  input.addEventListener('input', paint);
  paint();
  return {
    set: x => {
      input.value = x * 100;
      paint();
    },
    get: () => input.value / 100
  };
}

// Two layers with a divider that can be dragged.
export function wipe(under, over, [a, b], value = .5) {
  over.classList.add('top');
  const la = el('span', {class: 'wipe-label left'}, a), lb = el('span', {class: 'wipe-label right'}, b);
  const input = el('input', {
    type: 'range',
    min: 0,
    max: 100,
    step: .5,
    value: value * 100,
    'aria-label': `Divider between ${a} and ${b}`
  });
  const node =
      el('div', {class: 'wipe'}, under, over, la, lb,
         el('span', {class: 'wipe-line', 'aria-hidden': 'true'}, el('i')), input);
  node.ctl = bindWipe(node);
  node.labels = (x, y) => {
    la.textContent = x;
    lb.textContent = y;
  };
  return node;
}

/* Charts ---------------------------------------------------------------- */
export function tip(host) {
  const node = el('div', {class: 'tip'});
  host.append(node);
  return {
    show(x, y, title, rows = []) {
      node.replaceChildren(
          title ? el('div', {}, el('b', {}, title)) : '',
          ...rows.map(
              ([name, value, color]) =>
                  el('div', {}, color ? el('i', {style: {background: color}}) : null, el('b', {}, value),
                     ' ' + name)));
      const w = host.clientWidth, half = node.offsetWidth / 2;
      node.style.left = clamp(x, half + 2, w - half - 2) - half + 'px';
      node.style.top = Math.max(0, y - node.offsetHeight - 12) + 'px';
      node.classList.add('on');
    },
    hide() { node.classList.remove('on'); },
  };
}

// A table that is folded away until the reader opens it.
export function table(head, rows, summary = 'Show the numbers') {
  return el(
      'details', {class: 'data'}, el('summary', {}, summary),
      el('div', {class: 'table-wrap', tabindex: 0},
         el('table', {},
            el('thead', {},
               el('tr', {}, head.map((h, i) => el('th', {scope: 'col', class: i ? 'num' : undefined}, h)))),
            el('tbody', {},
               rows.map(
                   r => el(
                       'tr', {}, r.map((c, i) => el('td', {class: i ? 'num' : undefined}, String(c)))))))));
}
// Line chart with a crosshair that reads every series. series: [{name,color,points:[[x,y],...]}]
export function lineChart({
  series,
  x,
  y,
  w = 720,
  h = 300,
  label,
  xfmt = v => v,
  yfmt = v => v,
  xticks,
  yticks,
  log,
  ref,
  ends = true,
  pad = [16, 118, 44, 54]
}) {
  if (narrow) {
    w = 400;
    h = Math.min(h, 270);
    pad = [pad[0], Math.min(pad[1], 88), pad[2], Math.min(pad[3], 48)];
  }
  const [t, r, b, l] = pad,
                  X = v => l +
      (w - l - r) * (log ? Math.log(v / x[0]) / Math.log(x[1] / x[0]) : (v - x[0]) / (x[1] - x[0])),
                  Y = v => h - b - (h - t - b) * (v - y[0]) / (y[1] - y[0]);
  const host = el('div', {class: 'plot'}),
        root = svg('svg', {viewBox: `0 0 ${w} ${h}`, role: 'img', 'aria-label': label});
  host.X = X;
  host.Y = Y;
  host.svg = root;
  for (const v of yticks)
    root.append(
        svg('line', {class: 'grid', x1: l, x2: w - r, y1: Y(v), y2: Y(v)}),
        svg('text', {x: l - 10, y: Y(v) + 4, 'text-anchor': 'end'}, String(yfmt(v))));
  let free = -99;
  for (const v of xticks)
    if (X(v) - free > String(xfmt(v)).length * 7 + 12) {
      free = X(v);
      root.append(svg('text', {x: X(v), y: h - b + 20, 'text-anchor': 'middle'}, String(xfmt(v))));
    }
  root.append(svg('line', {class: 'axis', x1: l, x2: w - r, y1: Y(y[0]), y2: Y(y[0])}));
  if (ref)
    root.append(
        svg('line', {
          x1: l,
          x2: w - r,
          y1: Y(ref.value),
          y2: Y(ref.value),
          stroke: INK.muted,
          'stroke-width': 1.5,
          'stroke-dasharray': '6 4'
        }),
        svg('text', {x: w - r + 8, y: Y(ref.value) + 4}, ref.name));
  const live = svg('g');
  root.append(live);
  const cross = svg('line', {stroke: INK.muted, 'stroke-width': 1, y1: t, y2: h - b, visibility: 'hidden'});
  root.append(cross);
  host.append(root);
  const bubble = tip(host);
  host.draw = next => {
    series = next ?? series;
    // End labels keep the order of their lines and never sit closer than a line of text.
    const spot = new Map(),
          named = ends ? series.filter(s => s.end !== false)
                             .map(s => ({s, at: Y(clamp(s.points[s.points.length - 1][1], y[0], y[1])) + 4}))
                             .sort((a, c) => a.at - c.at)
                       : [];
    for (let i = 1; i < named.length; i++) named[i].at = Math.max(named[i].at, named[i - 1].at + 17);
    for (const n of named) spot.set(n.s, n.at);
    live.replaceChildren(...series.flatMap(s => {
      const last = s.points[s.points.length - 1];
      return [
        svg('path', {
          d: s.points
                 .map(
                     (p, i) =>
                         (i ? 'L' : 'M') + X(p[0]).toFixed(1) + ' ' + Y(clamp(p[1], y[0], y[1])).toFixed(1))
                 .join(''),
          fill: 'none',
          stroke: s.color,
          'stroke-width': 2,
          'stroke-linejoin': 'round',
          'stroke-linecap': 'round'
        }),
        ...(s.dots === false ? [] : s.points.map(p => svg('circle', {
                                                   cx: X(p[0]),
                                                   cy: Y(p[1]),
                                                   r: 4.5,
                                                   fill: s.color,
                                                   stroke: INK.panel,
                                                   'stroke-width': 2
                                                 }))),
        ends && s.end !== false ? svg('text', {class: 'strong', x: X(last[0]) + 10, y: spot.get(s)}, s.name)
                                : null
      ].filter(Boolean);
    }));
  };
  host.draw();
  const xs = () => [...new Set(series.flatMap(s => s.points.map(p => p[0])))].sort((a, c) => a - c);
  root.addEventListener('pointermove', e => {
    const box = root.getBoundingClientRect(), px = (e.clientX - box.left) * w / box.width, list = xs();
    const near = list.reduce((a, c) => Math.abs(X(c) - px) < Math.abs(X(a) - px) ? c : a, list[0]);
    cross.setAttribute('x1', X(near));
    cross.setAttribute('x2', X(near));
    cross.setAttribute('visibility', 'visible');
    bubble.show(
        X(near) * box.width / w, (e.clientY - box.top) - 4, String(xfmt(near)),
        series
            .map(s => {
              const p = s.points.find(q => q[0] === near);
              return p && [s.name, String(yfmt(p[1])), s.color];
            })
            .filter(Boolean));
  });
  root.addEventListener('pointerleave', () => {
    cross.setAttribute('visibility', 'hidden');
    bubble.hide();
  });
  return host;
}
// Horizontal bars. rows: [{name, value, color, note}]; optional second value draws a comparison bar.
export function barChart({rows, max, fmt = v => v, w = 720, label, left = 170, right = 90, groups}) {
  if (narrow) {
    w = 400;
    left = Math.min(left, 104);
    right = Math.min(right, 74);
  }
  const list = groups ? groups.flatMap(g => [{head: g.name}, ...g.rows]) : rows;
  let y = 4;
  const root = svg('svg', {role: 'img', 'aria-label': label}), host = el('div', {class: 'plot'}), marks = [];
  for (const r of list) {
    if (r.head) {
      y += 12;
      root.append(svg('text', {class: 'strong', x: 0, y: y + 13}, r.head));
      y += 24;
      continue;
    }
    const len = Math.max(2, (w - left - right) * r.value / max);
    const bar = svg('path', {
      d: `M${left} ${y}h${Math.max(0, len - 4)}a4 4 0 0 1 4 4v10a4 4 0 0 1 -4 4H${left}z`,
      fill: r.color || INK.s1
    });
    const hit = svg('rect', {
      x: 0,
      y: y - 3,
      width: w,
      height: 24,
      fill: 'transparent',
      tabindex: 0,
      'aria-label': `${r.name}: ${fmt(r.value)}`
    });
    root.append(
        svg('text', {x: left - 10, y: y + 13.5, 'text-anchor': 'end'}, r.name), bar,
        svg('text', {class: 'strong', x: left + len + 8, y: y + 13.5}, String(fmt(r.value))), hit);
    root.insertBefore(
        svg('line', {class: 'axis', x1: left, x2: left, y1: y - 3, y2: y + 23}), root.firstChild);
    marks.push([hit, bar, r, y, len]);
    y += 26;
  }
  root.setAttribute('viewBox', `0 0 ${w} ${y}`);
  host.append(root);
  const bubble = tip(host);
  for (const [hit, bar, r, top, len] of marks) {
    const on = () => {
      const k = root.clientWidth / w;
      bar.setAttribute('opacity', .8);
      bubble.show(
          (left + len / 2) * k, top * k, r.name, [[r.note || '', String(fmt(r.value)), r.color || INK.s1]]);
    };
    const off = () => {
      bar.removeAttribute('opacity');
      bubble.hide();
    };
    hit.addEventListener('pointerenter', on);
    hit.addEventListener('pointerleave', off);
    hit.addEventListener('focus', on);
    hit.addEventListener('blur', off);
  }
  return host;
}
// Perceptually even, single-hue ramps for field views (dark to light).
export function ramp(stops) {
  const lut = new Uint8Array(256 * 3);
  for (let i = 0; i < 256; i++) {
    const p = i / 255 * (stops.length - 1), k = Math.min(stops.length - 2, Math.floor(p)), f = p - k;
    for (let c = 0; c < 3; c++) lut[i * 3 + c] = Math.round(lerp(stops[k][c], stops[k + 1][c], f));
  }
  return lut;
}
export const HEAT = ramp([[16, 14, 17], [74, 38, 44], [160, 72, 48], [240, 140, 84], [255, 224, 190]]);
export const COOL = ramp([[16, 14, 17], [22, 52, 92], [44, 104, 176], [104, 168, 232], [214, 234, 252]]);
export const DIVERGE = ramp([[92, 168, 240], [40, 84, 140], [42, 38, 45], [150, 66, 34], [255, 160, 112]]);
