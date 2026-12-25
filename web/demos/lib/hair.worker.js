// Runs the random walk in small batches so the reference curve settles while you watch.
import {walk} from './hairtime.js';
let job = 0;
onmessage = async ({data}) => {
  const mine = ++job;
  let n = 0, sum = null;
  for (let batch = 0; batch < data.batches && mine === job; batch++) {
    const r = walk({...data, photons: data.batch, seed: 77 + batch * 1013});
    sum = sum ? sum.map((h, c) => h.map((v, i) => v + r.back[c][i])) : r.back;
    n++;
    postMessage({
      key: data.key,
      photons: n * data.batch,
      dt: r.dt,
      back: sum.map(h => h.map(v => v / n)),
      done: batch === data.batches - 1
    });
    await new Promise(ok => setTimeout(ok));
  }
};
