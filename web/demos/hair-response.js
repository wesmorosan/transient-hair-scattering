// Light that comes back out of thick hair after a flash: random walk, the paper's series with time added, and
// the resummed form.
import {lineChart, legend, controls, select, seg, say, rich, stats, table, INK, num} from '../kit.js';
import {HAIR, averages, series, aimed} from './lib/hairtime.js';
const GAP_PS = 8.3, SUP = '⁰¹²³⁴⁵⁶', LO = -6;  // an average gap of 2.5 mm between crossings

// Builds the chart that compares the closed forms with the random walk.
export default function(root) {
  let style = 'blond', channel = 0, last = null;
  const worker = new Worker(new URL('./lib/hair.worker.js', import.meta.url), {type: 'module'}), T = 36,
        log = v => Math.log10(Math.max(v, 1e-9));
  const chart = lineChart({
    series: [],
    x: [0, T],
    y: [LO, -1],
    h: 340,
    pad: [16, 20, 44, 60],
    ends: false,
    label: 'Reflected light after a flash, on a logarithmic scale',
    xticks: [0, 6, 12, 18, 24, 30, 36],
    yticks: [-6, -5, -4, -3, -2, -1],
    xfmt: v => num(v * GAP_PS) + ' ps',
    yfmt: v => Number.isInteger(v) ? '10⁻' + SUP[-v] : (10 ** v).toExponential(1)
  });
  const info = stats({paper: 'Error, three reversals', mine: 'Error, all reversals', n: 'Photons traced'}),
        text = say();
  const a = {}, mean = () => a[style] ??= averages(HAIR[style][1]);
  function draw() {
    const m = mean(),
          curve = fn => Array.from({length: 72}, (_, i) => (i + .5) * T / 72).map(t => [t, log(fn(t))]),
          one = t => series(t, m.f[channel], m.b[channel], false), two = t => aimed(t, m, channel, false),
          list = [];
    list.push(
        {
          name: 'Paper’s series, with time',
          color: INK.s2,
          points: curve(one).filter(p => p[1] > LO),
          dots: false
        },
        {name: 'All reversals', color: INK.s1, points: curve(two).filter(p => p[1] > LO), dots: false});
    if (last?.key === style) {
      const h = last.back[channel], pts = [];
      let d = 0, e1 = 0, e2 = 0;
      for (let i = 0; i < h.length; i++) {
        const t = (i + .5) * last.dt;
        d += h[i];
        e1 += Math.abs(one(t) - h[i]);
        e2 += Math.abs(two(t) - h[i]);
        if (h[i] > 10 ** LO) pts.push([t, log(h[i])]);
      }
      list.push({name: 'Random walk', color: INK.text, points: pts, dots: false});
      info.set('paper', num(100 * e1 / d), '%');
      info.set('mine', num(100 * e2 / d), '%');
      info.set('n', num(last.photons));
      rich(
          text, 'The flash is over at once. ', [HAIR[style][0] + ' hair'],
          ` is still at a hundredth of its peak ${num(after(h, last.dt) * GAP_PS)} ps later.`);
    }
    chart.draw(list.filter(s => s.points.length > 1));
  }
  const after = (h, dt) => {
    const top = Math.max(...h);
    let i = h.length - 1;
    while (i > 0 && h[i] < top / 100) i--;
    return (i + 1) * dt;
  };
  const start = () => {
    last = null;
    worker.postMessage({key: style, sigma: HAIR[style][1], batch: 8000, batches: 40, bins: 72, tmax: T});
    draw();
  };
  worker.onmessage = ({data}) => {
    if (data.key === style) {
      last = data;
      draw();
    }
  };
  root.append(
      controls(
          select({
            label: 'Hair',
            value: style,
            options: Object.entries(HAIR).map(([k, v]) => [k, v[0]]),
            on: v => {
              style = v;
              start();
            }
          }),
          seg({
            label: 'Color channel',
            value: 0,
            options: [[0, 'Red'], [1, 'Green'], [2, 'Blue']],
            on: v => {
              channel = v;
              draw();
            }
          })),
      legend([
        ['Random walk (reference)', INK.text, true], ['Paper’s series, with time added', INK.s2, true],
        ['Every reversal, aimed first event', INK.s1, true]
      ]),
      chart, info, text);
  start();
}
