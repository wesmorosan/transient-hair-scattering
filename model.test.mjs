import test from 'node:test';
import assert from 'node:assert/strict';
import * as H from './model.mjs';
const near = (a, b, rel, what) =>
    assert.ok(Math.abs(a - b) <= rel * Math.abs(b), `${what}: ${a} against ${b}`);
const integrate = (fn, to, n = 40000) => {
  let s = 0;
  for (let i = 0; i < n; i++) s += fn((i + .5) * to / n);
  return s * to / n;
};

test('series: adding up all times gives equation 14 of the paper', () => {
  for (const [f, b] of [[.75, .2], [.5, .1], [.1, .04]])
    near(integrate(t => H.series(t, f, b), 400), H.seriesTotal(f, b), 1e-4, `f ${f}`);
});
test('series: closed forms equal the sums of equations 11 and 13 written out', () => {
  const f = .6, b = .15;
  let one = 0, three = 0;
  for (let i = 1; i < 200; i++) {
    one += f ** (2 * i);
    for (let j = 0; j < i; j++)
      for (let k = j + 1; k < 200; k++) three += f ** (2 * (i - j - 1 + k));
  }
  near(b * one + b ** 3 * three, H.seriesTotal(f, b), 1e-9, 'sum');
});
test('series: each term is a chain of exponential gaps', () => {
  const f = .6, b = .15, p = f * f, t = 3.7;
  let sum = 0, fact = 1;
  for (let m = 1; m < 60; m++) {
    if (m > 1) fact *= m - 1;
    sum += (b + b ** 3 * m * (m + 1) / 2) * p ** m * (t / 2) ** (m - 1) / fact * Math.exp(-t / 2) / 2;
  }
  near(H.series(t, f, b), sum, 1e-9, 'density');
});
test('resummed: adding up all times gives the two-stream reflectance', () => {
  for (const [f, b] of [[.75, .2], [.5, .1]])
    near(integrate(t => H.resummed(t, f, b, false), 600, 60000), H.resummedTotal(f, b), 2e-4, `f ${f}`);
});
test('bessel: matches its power series', () => {
  for (const x of [.1, 1, 3, 5, 9]) {
    let s = 0, c = .5;
    for (let k = 0; k < 60; k++) {
      s += c;
      c *= x * x / 4 / ((k + 1) * (k + 2));
    }
    near(H.bessel(x), s * Math.exp(-x), 1e-5, `x ${x}`);
  }
});
for (const name of Object.keys(H.HAIR)) {
  const a = H.averages(H.HAIR[name][1]);
  test(
      `${name}: aimed form adds up to its own steady value`,
      () => near(integrate(t => H.aimed(t, a, 1, false), 120, 4000), H.aimedTotal(a, 1), 5e-3, name));
  test(`${name}: a fiber never returns more light than it receives`, () => {
    for (const set of [[a.f, a.b], [a.f0, a.b0]])
      for (let c = 0; c < 3; c++) assert.ok(set[0][c] + set[1][c] <= 1);
  });
}
test('a clear fiber conserves energy', () => {
  const a = H.averages([0, 0, 0]);
  near(a.f[0] + a.b[0], 1, 1e-9, 'albedo');
});
test('lateness is a density with the requested mean', () => {
  near(integrate(t => H.lateness(t, 2), 80), 1, 2e-3, 'area');
  near(integrate(t => t * H.lateness(t, 2), 80), 2, 2e-3, 'mean');
});
test('delay starts as a parabola and never beats the isotropic slope', () => {
  near(H.delay(.01, .3), .3 * .01 ** 2 / 4, .01, 'start');
  assert.ok(H.delay(50, .3) < 50 * (Math.PI / 2 - 1));
});
test('random walk: unscattered light through one gap is exp(-1)', () => {
  const r = H.walk({sigma: [1e3, 1e3, 1e3], photons: 40000, planes: [1]});
  assert.ok(Math.abs(r.through[0].total[0] - Math.exp(-1)) < .015);
});
test('random walk: aimed form beats the paper’s series on every color', () => {
  for (const name of ['blond', 'brown', 'black']) {
    const s = H.HAIR[name][1], a = H.averages(s), r = H.walk({sigma: s, photons: 40000, bins: 40, tmax: 40});
    let e1 = 0, e2 = 0;
    r.back[1].forEach((v, i) => {
      const t = (i + .5) * r.dt;
      e1 += Math.abs(H.series(t, a.f[1], a.b[1], false) - v);
      e2 += Math.abs(H.aimed(t, a, 1, false) - v);
    });
    assert.ok(e2 < e1 / 3, `${name}: ${e2} against ${e1}`);
  }
});
