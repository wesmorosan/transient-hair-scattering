// Every number in the write-up. `node experiment.mjs` runs all hair colors side by side; `node experiment.mjs
// blond` runs one.
import {writeFileSync, readFileSync, mkdirSync} from 'node:fs';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import * as H from './model.mjs';
const here = fileURLToPath(import.meta.url), dir = new URL('./results/', import.meta.url),
      name = process.argv[2], PHOTONS = 1e6;
mkdirSync(dir, {recursive: true});
if (!name) {
  await Promise.all(
      Object.keys(H.HAIR).map(k => new Promise((ok, no) => spawn(process.execPath, [here, k], {
                                                             stdio: 'inherit'
                                                           }).on('exit', c => c ? no(Error(k)) : ok()))));
  const all = Object.keys(H.HAIR).map(k => JSON.parse(readFileSync(new URL(k + '.json', dir)))),
        pc = v => (100 * v).toFixed(0) + '%';
  console.log('error of the time curve, average of R, G, B\nhair       series  resummed  aimed');
  for (const r of all)
    console.log(
        r.name.padEnd(10), pc(r.error.series).padStart(6), pc(r.error.resummed).padStart(9),
        pc(r.error.aimed).padStart(6));
  console.log('\nsteady reflectance, green\nhair       walk    paper   aimed');
  for (const r of all)
    console.log(
        r.name.padEnd(10), ...[r.steady.walk, r.steady.paper, r.steady.aimed].map(v => v.toFixed(4)),
        ' 1% of peak after', r.fade, 'gaps');
  console.log('\nmean delay of scattered light in gaps, green (walk / model)');
  for (const r of all)
    console.log(
        r.name.padEnd(10),
        r.late.map(q => `${q.depth}: ${q.walk.toFixed(2)} / ${q.model.toFixed(2)}`).join('   '));
} else {
  const s = H.HAIR[name][1], a = H.averages(s),
        r = H.walk({sigma: s, photons: PHOTONS, seed: 5, bins: 80, tmax: 80, planes: [1, 2, 4, 8]}),
        mean = f => (f(0) + f(1) + f(2)) / 3;
  const err = fn => mean(c => {
    let n = 0, d = 0;
    r.back[c].forEach((v, i) => {
      let m = 0;
      for (let k = 0; k < 8; k++) m += fn((i + (k + .5) / 8) * r.dt, c) / 8;
      n += Math.abs(m - v);
      d += v;
    });
    return n / d;
  });
  const fine = H.walk({sigma: s, photons: 2e5, seed: 9, bins: 160, tmax: 40}).back[1],
        top = Math.max(...fine);
  let i = fine.length - 1;
  while (fine[i] < top / 100) i--;
  writeFileSync(
      new URL(name + '.json', dir),
      JSON.stringify(
          {
            name,
            photons: PHOTONS,
            averages: a,
            fade: (i + 1) / 4,
            error: {
              series: err((t, c) => H.series(t, a.f[c], a.b[c], false)),
              resummed: err((t, c) => H.resummed(t, a.f[c], a.b[c], false)),
              aimed: err((t, c) => H.aimed(t, a, c, false))
            },
            steady:
                {walk: r.total[1], paper: a.b[1] + H.seriesTotal(a.f[1], a.b[1]), aimed: H.aimedTotal(a, 1)},
            late: r.through.map(q => ({
                                  depth: q.depth,
                                  walk: q.late[1] / (1 - Math.exp(-q.depth) / q.total[1]),
                                  model: H.delayAbsorbed(q.depth, a.spread, a.f[1])
                                }))
          },
          null, 1));
}
