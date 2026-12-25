// Time-resolved dual scattering in hair. No DOM: the page, its worker and the Node tests all import this
// file. Lengths are in mean free paths (l, the average distance between two fibers across the hair) and times
// in l / c.
const PI = Math.PI, ETA = 1.55, DEG = PI / 180;
export const C_MM_PS = .299792458;  // millimetres light covers in a picosecond
// Absorption per fiber radius for the two melanins, from d'Eon et al. 2011 as used in PBRT.
export const pigment =
    (eu, pheo = 0) => [.419 * eu + .187 * pheo, .697 * eu + .4 * pheo, 1.37 * eu + 1.05 * pheo];
export const HAIR = {
  platinum: ['Platinum', pigment(.06, .02)],
  blond: ['Blond', pigment(.25, .1)],
  red: ['Red', pigment(.15, 1.1)],
  brown: ['Brown', pigment(1.3, .2)],
  black: ['Black', pigment(8)]
};
const LOBES = [
  [-2 * 2.5 * DEG, 7 * DEG], [2.5 * DEG, 3.5 * DEG], [7.5 * DEG, 14 * DEG]
];  // shift and width of R, TT, TRT
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

// Reflectance of a smooth surface with the refractive index of hair, for unpolarized light.
function fresnel(cosi) {
  const s = Math.sqrt(Math.max(0, 1 - cosi * cosi)) / ETA, cost = Math.sqrt(Math.max(0, 1 - s * s));
  const a = (cosi - ETA * cost) / (cosi + ETA * cost), b = (ETA * cosi - cost) / (ETA * cosi + cost);
  return (a * a + b * b) / 2;
}
// What a fiber does with a ray at inclination theta that hits it at offset h: three lobes, each with an
// azimuth change and an RGB weight.
export function fiber(theta, h, sigma, out) {
  const ct = Math.cos(theta), st = Math.sin(theta), etap = Math.sqrt(ETA * ETA - st * st) / ct;
  const gi = Math.asin(h), gt = Math.asin(clamp(h / etap, -1, 1)), F = fresnel(ct * Math.cos(gi)),
        path = 2 * Math.cos(gt) / Math.sqrt(1 - (st / ETA) ** 2);
  out.phi[0] = PI - 2 * gi;
  out.phi[1] = 2 * gt - 2 * gi;
  out.phi[2] = PI + 4 * gt - 2 * gi;  // measured from the direction of travel, so TT is close to 0
  for (let c = 0; c < 3; c++) {
    const T = Math.exp(-sigma[c] * path);
    out.w[c] = F;
    out.w[3 + c] = (1 - F) * (1 - F) * T;
    out.w[6 + c] = (1 - F) * (1 - F) * T * T * F / (1 - T * F);  // TRT, with every later bounce added to it
  }
  return out;
}

// Scratch object for fiber(), reused to avoid allocations.
export const lobes = () => ({phi: new Float64Array(3), w: new Float64Array(9)});

// Average forward and backward attenuation (Zinke et al. 2008, equations 6 and 12) and the azimuthal variance
// of the forward lobe.
export function averages(sigma, theta = 0, N = 96) {
  const f = [0, 0, 0], b = [0, 0, 0], f0 = [0, 0, 0], b0 = [0, 0, 0], o = lobes();
  let v = 0, vw = 0;
  for (let i = 0; i < N; i++) {
    fiber(theta, 2 * (i + .5) / N - 1, sigma, o);
    v += o.w[4] * o.phi[1] * o.phi[1];
    vw += o.w[4];
    for (let k = 0; k < 3; k++) {
      const to = Math.cos(o.phi[k]) > 0 ? f0 : b0;
      for (let c = 0; c < 3; c++) to[c] += o.w[3 * k + c] / N;
    }  // a beam that is still aimed
    for (let j = 0; j < N; j++) {
      const phi = PI * ((j + .5) / N - .5);
      for (let k = 0; k < 3; k++) {
        const to = Math.cos(phi + o.phi[k]) > 0 ? f : b;
        for (let c = 0; c < 3; c++) to[c] += o.w[3 * k + c] / (N * N);
      }
    }
  }
  return {f, b, f0, b0, spread: v / vw + LOBES[1][1] ** 2};
}

/* Closed forms --------------------------------------------------------------- */
// Zinke et al. add up paths by how many fibers they cross. Give every crossing an exponential gap and the
// same sums keep their arrival times. Series form: equations 11 and 13, term by term. `own` is false for
// light that enters at a surface instead of at a fiber.
export function series(t, f, b, own = true) {
  const p = f * f, x = p * t / 2, e = Math.exp(-(1 - p) * t / 2) / 2;
  return own ? p * e * (b + b ** 3 * (1 + 2 * x + x * x / 2)) : e * (b + b ** 3 * (x + x * x / 2));
}

// Steady total of the series form.
export const seriesTotal = (f, b) => {
  const p = f * f;
  return b * p / (1 - p) + b ** 3 * p / (1 - p) ** 3;
};
// exp(-x) I1(x) / x, so that it never overflows.
export function bessel(x) {
  if (x < 3.75) {
    const y = (x / 3.75) ** 2;
    return Math.exp(-x) *
        (.5 +
         y *
             (.87890594 +
              y * (.51498869 + y * (.15084934 + y * (.02658733 + y * (.00301532 + y * .00032411))))));
  }
  const y = 3.75 / x;
  return (.39894228 +
          y *
              (-.03988024 +
               y *
                   (-.00362018 +
                    y *
                        (.00163801 +
                         y *
                             (-.01031555 +
                              y * (.02282967 + y * (-.02895312 + y * (.01787654 - y * .00420059)))))))) /
      (x * Math.sqrt(x));
}
// Resummed form: every number of reversals. For light entering at a surface; `own` removes the first-order
// term, which the fiber shader already has.
export const resummed = (t, f, b, own = true) =>
    b * Math.exp(-(1 - f - b) * t) * bessel(b * t) - (own ? b / 2 * Math.exp(-t) : 0);

// Steady total of the resummed form.
export const resummedTotal = (f, b) => ((1 - f) - Math.sqrt(Math.max(0, (1 - f) ** 2 - b * b))) / b;
// Aimed form: the first event sees a beam, not light from every side, and spread-out light needs a path 1 /
// MU as long to cross the same depth. This is its Laplace transform. At s = 0 it is the ordinary, steady
// reflectance. [re, im] pairs keep the complex arithmetic in plain numbers.
const MU = 2 / PI;

// Square root of the complex number x + iy.
const csqrt = (x, y) => {
  const m = Math.hypot(x, y), r = Math.sqrt((m + x) / 2);
  return [r, Math.sign(y || 1) * Math.sqrt(Math.max(0, (m - x) / 2))];
};
function aimedAt(x, y, f, b, f0, b0) {
  const sx = 1 - f + x, p = csqrt(sx - b, y), q = csqrt(sx + b, y), kx = p[0] * q[0] - p[1] * q[1],
        ky = p[0] * q[1] + p[1] * q[0];
  const nx = b0 + f0 * (sx - kx) / b, ny = f0 * (y - ky) / b, dx = 1 + x + kx / MU, dy = y + ky / MU,
        d = dx * dx + dy * dy;
  return [(nx * dx + ny * dy) / d, (ny * dx - nx * dy) / d];
}

// Steady total of the aimed form.
export const aimedTotal = (a, c) => aimedAt(0, 0, a.f[c], a.b[c], a.f0[c], a.b0[c])[0];
// Back to time with Talbot's contour (Abate and Valko 2004). `own` leaves out light that met a single fiber.
export function aimed(t, a, c, own = true, M = 18) {
  const f = a.f[c], b = a.b[c], f0 = a.f0[c], b0 = a.b0[c], r = 2 * M / (5 * t);
  let sum = .5 * Math.exp(r * t) * aimedAt(r, 0, f, b, f0, b0)[0];
  for (let k = 1; k < M; k++) {
    const h = k * PI / M, cot = 1 / Math.tan(h), x = r * h * cot, y = r * h, w = h + (h * cot - 1) * cot,
          F = aimedAt(x, y, f, b, f0, b0), e = Math.exp(t * x), cs = Math.cos(t * y), sn = Math.sin(t * y);
    const re = F[0] - F[1] * w, im = F[1] + F[0] * w;
    sum += e * (re * cs - im * sn);
  }
  return r / M * sum - (own ? b0 / (1 + 1 / MU) * Math.exp(-t) : 0);
}
// Mean extra path of forward-scattered light after n fibers. Starts as v n^2 / 4 (small angles) and ends at
// the slope of an isotropic forward half-circle.
export function delay(n, v) {
  const m = PI / 2 - 1, k = v / (PI - 2);
  return m * (n - (1 - Math.exp(-k * n)) / k);
}
// Absorption removes the longest detours first. Weighting the gamma distribution by exp(-(1 - f) t) only
// changes its mean.
export const delayAbsorbed = (n, v, f) => {
  const d = delay(n, v);
  return d / (1 + (1 - f) * d / 1.5);
};
const GAMMA15 = .886226925;

// Gamma distribution with shape 1.5 and the given mean, for the arrival delay of forward-scattered light.
export const lateness = (t, mean) => {
  if (t <= 0) return 0;
  const s = mean / 1.5, x = t / s;
  return Math.sqrt(x) * Math.exp(-x) / (GAMMA15 * s);
};

/* Reference ------------------------------------------------------------------ */
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
// Random walk through parallel fibers filling z > 0, with real fiber optics and no dual scattering
// assumptions. Returns the light that comes back out over time, and when light first reaches each depth in
// `planes`.
export function walk(
    {sigma, photons = 1e5, seed = 1, bins = 120, tmax = 60, planes = [], theta = 0, random = rng(seed)}) {
  const back = [0, 1, 2].map(() => new Float64Array(bins)), sq = new Float64Array(bins), total = [0, 0, 0],
        o = lobes();
  const through = planes.map(
      depth => ({depth, total: [0, 0, 0], late: [0, 0, 0], late2: 0, hist: new Float64Array(bins)}));
  const gauss = () => Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * PI * random());
  for (let i = 0; i < photons; i++) {
    let z = 0, t = 0, th = theta, phi = 0, next = 0, w = [1, 1, 1];
    for (let bounce = 0; bounce < 4000; bounce++) {
      const ct = Math.cos(th), d = -Math.log(1 - random()) / ct, vz = ct * Math.cos(phi), z1 = z + vz * d;
      while (next < planes.length && z1 >= planes[next]) {
        const late = t + (planes[next] - z) / vz - planes[next] / Math.cos(theta), q = through[next++];
        for (let c = 0; c < 3; c++) {
          q.total[c] += w[c];
          q.late[c] += w[c] * late;
        }
        q.late2 += w[1] * late * late;
        const k = Math.floor(late / tmax * bins);
        if (k < bins) q.hist[Math.max(0, k)] += w[1];
      }
      if (z1 < 0) {
        const k = Math.floor((t - z / vz) / tmax * bins);
        for (let c = 0; c < 3; c++) {
          total[c] += w[c];
          if (k < bins) back[c][k] += w[c];
        }
        if (k < bins) sq[k] += w[1] * w[1];
        break;
      }
      z = z1;
      t += d;
      if (t > tmax * 4) break;
      fiber(th, 2 * random() - 1, sigma, o);
      const g = [0, 1, 2].map(k => o.w[3 * k] + o.w[3 * k + 1] + o.w[3 * k + 2] + 1e-12),
            sum = g[0] + g[1] + g[2];
      let u = random() * sum, k = 0;
      while (k < 2 && u >= g[k]) u -= g[k++];
      w = w.map((v, c) => v * o.w[3 * k + c] * sum / g[k]);
      const m = Math.max(w[0], w[1], w[2]);
      if (m < .05) {
        if (random() > m / .05) break;
        w = w.map(v => v * .05 / m);
      }
      phi += o.phi[k];
      th = clamp(-th + LOBES[k][0] + LOBES[k][1] * gauss(), -1.45, 1.45);
    }
  }
  const dt = tmax / bins, scale = 1 / (photons * dt);
  return {
    dt,
    total: total.map(v => v / photons),
    back: back.map(h => h.map(v => v * scale)),
    error: sq.map(v => Math.sqrt(v) * scale),
    through: through.map(q => ({
                           depth: q.depth,
                           total: q.total.map(v => v / photons),
                           late: q.late.map((v, c) => v / q.total[c]),
                           dev: Math.sqrt(q.late2 / q.total[1] - (q.late[1] / q.total[1]) ** 2),
                           hist: q.hist.map(v => v / q.total[1] / dt)
                         }))
  };
}
