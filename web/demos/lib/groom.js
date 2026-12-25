// A procedural hairstyle and the forward scattering map that lights it. Centimetres throughout. No DOM.
import {rng} from './hairtime.js';
export const HEAD = [7.4, 10, 9];                 // half axes of the head
const HAIRS = 100000, WIDTH = .008, LENGTH = 34;  // a full head of human hair
const norm = v => {
  const l = Math.hypot(...v) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};

// Grows strands from the scalp and returns their points.
export function groom(strands, points = 26, seed = 4) {
  const random = rng(seed), pos = new Float32Array(strands * points * 3), step = LENGTH / (points - 1);
  for (let s = 0; s < strands; s++) {
    let n;
    do {  // roots: the scalp, without face and neck
      const y = random() * 1.35 - .35, a = random() * 2 * Math.PI, r = Math.sqrt(1 - y * y);
      n = [r * Math.sin(a), y, r * Math.cos(a)];
    } while (n[2] > .30 + .55 * n[1] - .35 * Math.abs(n[0]) && n[1] < .86 || n[2] > .1 && n[1] < .15 ||
             n[1] < -.05 && Math.abs(n[0]) > .8);
    const side = n[0] + .16 > 0 ? 1 : -1, layer = .35 + 2.3 * Math.pow(random(), .8),
          len = (23 + 10 * n[1] + 8 * Math.max(0, n[1]) ** 2) / LENGTH * (1 - .2 * random() * random()),
          lock = Math.floor(Math.atan2(n[0], n[2]) * 6) + 40 * Math.floor(n[1] * 4);
    const own = rng(lock * 7919 + 13), phase = own() * 6.28 + (random() - .5) * 1.1, wave = .35 + .5 * own(),
          frizz = .1 + .22 * random(), fp = random() * 6.28;
    let p = n.map((v, i) => v * HEAD[i]), d = norm([n[0] / HEAD[0], n[1] / HEAD[1] + .02, n[2] / HEAD[2]]);
    for (let k = 0; k < points; k++) {
      const u = k / (points - 1), grow = Math.min(1, u * 1.8), o = (s * points + k) * 3,
            bend = u * 9.5 + phase;
      const out = norm([p[0], 0, p[2] + .01]),
            a = wave * grow * Math.sin(bend) + frizz * u * Math.sin(u * 31 + fp),
            b = wave * .6 * grow * Math.cos(bend) + frizz * u * Math.cos(u * 27 + fp);
      pos[o] = p[0] + out[2] * a + out[0] * b;
      pos[o + 1] = p[1];
      pos[o + 2] = p[2] - out[0] * a + out[2] * b;
      const pull =
                [
                  side * (n[1] > .55 ? .55 : .06) * (1 - u) + p[0] * .004, -1,
                  -.32 * (1 - u) * (p[2] > -6 ? 1 : 0)
                ],
            g = .2 + .3 * u;
      d = norm(d.map((v, i) => v * (1 - g) + pull[i] * g));
      p = p.map((v, i) => v + d[i] * step * len);
      const grown = HEAD.map(v => v + layer * Math.min(1, .25 + 2.4 * u)),
            q = Math.hypot(p[0] / grown[0], p[1] / grown[1], p[2] / grown[2]);
      if (q < 1 && p[1] > -9) {
        const f = p[1] > -2 ? 1 / q : 1 / Math.max(q, .82);
        p = p[1] > -2 ? p.map(v => v * f) : [p[0] * f, p[1], p[2] * f];
      }
    }
  }
  return {pos, strands, points};
}

// Fiber crossings between every voxel and the light, following the forward scattering maps of Zinke et al.,
// with half-centimetre voxels.
export function lightMap(g, light, cell = .5) {
  const {pos, points} = g, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (let i = 0; i < pos.length; i++) {
    const a = i % 3;
    if (pos[i] < lo[a]) lo[a] = pos[i];
    if (pos[i] > hi[a]) hi[a] = pos[i];
  }
  for (let a = 0; a < 3; a++) {
    lo[a] -= cell;
    hi[a] += cell;
  }
  const size = lo.map((v, a) => Math.ceil((hi[a] - v) / cell) + 1), [X, Y] = size, N = X * Y * size[2],
        ext = new Float32Array(N), weight = HAIRS / g.strands * WIDTH / cell ** 3;
  for (let i = 0; i < pos.length / 3 - 1; i++) {
    if ((i + 1) % points === 0) continue;
    const o = i * 3, x = pos[o + 3] - pos[o], y = pos[o + 4] - pos[o + 1], z = pos[o + 5] - pos[o + 2],
          l = Math.hypot(x, y, z), c = (x * light[0] + y * light[1] + z * light[2]) / l;
    const area = weight * l * Math.sqrt(Math.max(0, 1 - c * c));  // width the hair shows to the light
    const fx = (pos[o] + x / 2 - lo[0]) / cell, fy = (pos[o + 1] + y / 2 - lo[1]) / cell,
          fz = (pos[o + 2] + z / 2 - lo[2]) / cell, I = fx | 0, J = fy | 0, K = fz | 0, a = fx - I,
          b = fy - J, d = fz - K, v = I + X * (J + Y * K), q = v + X * Y, near = area * (1 - d),
          far = area * d;
    ext[v] += (1 - a) * (1 - b) * near;
    ext[v + 1] += a * (1 - b) * near;
    ext[v + X] += (1 - a) * b * near;
    ext[v + X + 1] += a * b * near;
    ext[q] += (1 - a) * (1 - b) * far;
    ext[q + 1] += a * (1 - b) * far;
    ext[q + X] += (1 - a) * b * far;
    ext[q + X + 1] += a * b * far;
  }
  const cross = new Float32Array(N), gap = new Float32Array(N), open = new Float32Array(N), XY = X * Y,
        near8 = new Uint8Array(N);
  const read = (f, x, y, z) => {
    const fx = (x - lo[0]) / cell, fy = (y - lo[1]) / cell, fz = (z - lo[2]) / cell, i = fx | 0, j = fy | 0,
          k = fz | 0;
    if (fx < 0 || fy < 0 || fz < 0 || i >= X - 1 || j >= Y - 1 || k >= size[2] - 1) return -1;
    const a = fx - i, b = fy - j, c = fz - k, o = i + X * (j + Y * k), q = o + XY;
    return ((f[o] * (1 - a) + f[o + 1] * a) * (1 - b) + (f[o + X] * (1 - a) + f[o + X + 1] * a) * b) *
        (1 - c) +
        ((f[q] * (1 - a) + f[q + 1] * a) * (1 - b) + (f[q + X] * (1 - a) + f[q + X + 1] * a) * b) * c;
  };
  for (let v = 0; v < N; v++)
    if (ext[v] > 0)
      for (const o of [0, 1, -1, X, -X, XY, -XY, X + 1, -X - 1, XY + 1, -XY - 1, XY + X, -XY - X])
        if (v + o >= 0 && v + o < N) near8[v + o] = 1;
  const u = light[0] / HEAD[0], t = light[1] / HEAD[1], w = light[2] / HEAD[2], A = u * u + t * t + w * w;
  for (let k = 0, v = 0; k < size[2]; k++)
    for (let j = 0; j < Y; j++)
      for (let i = 0; i < X; i++, v++) {
        if (!near8[v]) continue;  // only voxels that hair touches are ever read
        let n = 0, inside = 0, x = lo[0] + i * cell, y = lo[1] + j * cell, z = lo[2] + k * cell;
        const a = x / HEAD[0], b = y / HEAD[1], c = z / HEAD[2], B = a * u + b * t + c * w,
              C = a * a + b * b + c * c;
        const closest = B < 0 ? C - B * B / A : C;
        open[v] = Math.min(1, Math.max(0, (closest - .82) / .2));  // soft edge of the head's shadow
        for (;;) {
          x += light[0] * cell;
          y += light[1] * cell;
          z += light[2] * cell;
          const e = read(ext, x, y, z);
          if (e < 0) break;
          n += e * cell;
          if (e > .02) inside += cell;
        }
        cross[v] = n;
        gap[v] = n > .01 ? inside / n : 5;
      }
  const M = pos.length / 3,
        out = new Float32Array(
            M * 4);  // crossings, mean gap along the way, local gap, share not hidden by the head
  for (let i = 0; i < M; i++) {
    const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2];
    out[i * 4] = Math.max(0, read(cross, x, y, z));
    out[i * 4 + 1] = Math.min(5, read(gap, x, y, z));
    out[i * 4 + 2] = Math.min(5, 1 / Math.max(.05, read(ext, x, y, z)));
    out[i * 4 + 3] = read(open, x, y, z);
  }
  return out;
}
