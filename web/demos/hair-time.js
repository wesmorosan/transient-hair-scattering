// A light pulse crossing a head of hair. Geometry and crossing counts are made once per light direction; the
// time response is evaluated in the shader.
import {el, stage, controls, slider, seg, select, stats, say, legend, playPause, loop, calm, narrow, clamp, num, INK} from '../kit.js';
import {HAIR, averages, aimed, aimedTotal, resummed, resummedTotal, fiber, lobes, delay} from './lib/hairtime.js';
import {HEAD} from './lib/groom.js';

const PS_CM = 33.3564, PULSE = 14, KN = 512,
      KMAX = 80;  // picoseconds per centimetre, pulse width, response table
const VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 a; layout(location=1) in vec3 b; layout(location=2) in vec4 la; layout(location=3) in vec4 lb; layout(location=4) in vec3 pre; layout(location=5) in vec3 post;
uniform mat4 vp; uniform vec3 eye; uniform vec2 res; uniform float width; uniform int per;
out vec3 P,T; out vec4 L; out float side;
void main(){
  if(gl_InstanceID%per>per-4){gl_Position=vec4(2.,2.,2.,1.);return;}   // the jump from one strand to the next
  bool end=gl_VertexID>1; float s=float(gl_VertexID%2)*2.-1.; side=s;
  P=end?b:a; L=end?lb:la;
  T=end?post-a:b-pre;
  vec4 A=vp*vec4(a,1.),B=vp*vec4(b,1.),C=end?B:A; vec2 d=(B.xy/B.w-A.xy/A.w)*res; d=length(d)>1e-4?normalize(d):vec2(0,1);
  float px=max(1.15,width*res.y/C.w); C.xy+=vec2(-d.y,d.x)*s*px/res*C.w; gl_Position=C;
}`;
const FS = `#version 300 es
precision highp float; precision highp sampler2D;
in vec3 P,T; in vec4 L; in float side; out vec4 color;
uniform vec3 eye,light,aR,aTT,aTRT,f,sumD,sumS; uniform float time,mode,gain,spread,scat; uniform sampler2D table;
const float PI=3.14159265;
float g(float x,float v){return exp(-x*x/(2.*v))/sqrt(2.*PI*v);}
vec3 K(float row,float t){ if(t<=0.)return vec3(0); float x=sqrt(min(t/${KMAX}.,1.))*${
    KN - 1}.; int i=int(x); return mix(texelFetch(table,ivec2(i,row),0).rgb,texelFetch(table,ivec2(min(i+1,${
    KN - 1}),row),0).rgb,fract(x)); }
float extra(float n){float m=PI/2.-1.,k=spread/(PI-2.);return m*(n-(1.-exp(-k*n))/k);}
void main(){
  vec3 t=normalize(T),v=normalize(eye-P); float si=dot(t,light),so=dot(t,v),ti=asin(clamp(si,-1.,1.)),to=asin(clamp(so,-1.,1.)),ci=sqrt(max(0.,1.-si*si));
  vec3 li=light-si*t,vo=v-so*t; float cp=dot(li,vo)/max(1e-4,length(li)*length(vo)),h=ti+to,cd=max(.25,cos((ti-to)*.5));
  float n=L.x,gap=L.y*${PS_CM},near=L.z*${PS_CM},open=L.w,sf=min(n*.0037,.6);
  float NR=.25*sqrt(max(0.,.5+.5*cp)),NTT=.9*exp(-(1.+cp)*4.),NTRT=.16*(.6+.8*max(0.,cp));
  #define FIB(e) (aR*g(h+.087,.0149+e)*NR+aTT*g(h-.044,.0037+e)*NTT+aTRT*g(h-.131,.0597+e)*NTRT)/(cd*cd)
  vec3 fd=FIB(0.),fs=FIB(sf); float back=(.22+.78*smoothstep(-.6,.8,cp))*g(h,.09+sf)/(PI*cd*cd)*2.;
  float direct=exp(-n); vec3 fwd=(exp(-n*(1.-f))-direct)*.7*scat; vec3 c;
  if(mode<.5) c=direct*(fd+scat*sumD*back)+fwd*(fs+sumS*back*PI*.35);
  else {
    float t0=time+dot(P,light)*${PS_CM},w=${PULSE}.,energy=w*2.5066;
    float d=extra(n)/(1.+(1.-f.g)*extra(n)/1.5)*gap,t1=t0-d,w1=sqrt(w*w+d*d*.66);
    float p0=exp(-t0*t0/(2.*w*w)),p1=exp(-t1*t1/(2.*w1*w1))*w/w1;
    vec3 k0=K(0.,max(t0,.35*w)/near)*energy/near*smoothstep(-w*1.5,w*1.5,t0),k1=K(1.,max(t1,.35*w)/near)*energy/near*smoothstep(-w1*1.5,w1*1.5,t1);
    c=direct*(fd*p0+scat*k0*back)+fwd*(fs*p1+k1*back*PI*.35);
  }
  c*=ci*open*gain; c+=vec3(.0055,.005,.007)*(mode<.5?0.:1.)*(1.-.5*abs(side));
  c=1.-exp(-c); color=vec4(pow(c,vec3(.4545)),1.);
}`;
const HVS = `#version 300 es
layout(location=0) in vec3 p; layout(location=1) in vec3 q; uniform mat4 vp; out vec3 P,N; void main(){P=p;N=q;gl_Position=vp*vec4(p,1.);}`;
const HFS = `#version 300 es
precision highp float; in vec3 P,N; uniform vec3 light,eye; uniform float time,mode; out vec4 color;
void main(){ vec3 n=normalize(N); float d=max(0.,dot(n,light)),t=time+dot(P,light)*${
    PS_CM},p=mode<.5?1.:exp(-t*t/(2.*${PULSE * PULSE}.));
  vec3 v=normalize(eye-P); float rim=pow(1.-max(0.,dot(n,v)),3.); vec3 c=vec3(.10,.085,.09)*d*p*1.4+vec3(.012,.011,.014)*(1.+rim*2.); color=vec4(pow(c,vec3(.4545)),1.); }`;

// Compiles and links a shader program.
function program(gl, vs, fs) {
  const p = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s));
    gl.attachShader(p, s);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p));
  const at = {};
  return {p, u: name => at[name] ??= gl.getUniformLocation(p, name)};
}
// Head, neck and shoulders as a surface of revolution with an elliptic section.
function bust() {
  const rows = [], prof = [];
  for (let i = 0; i <= 24; i++) {
    const a = Math.PI * i / 24;
    prof.push([Math.sin(a), Math.cos(a) * HEAD[1], 0]);
  }
  const cut = prof.filter(p => p[1] > -8.2), all = [
    ...cut.map(p => [p[0] * HEAD[0], p[1], p[0] * HEAD[2], 0]), [4.6, -9.5, 4.9, -1], [4.5, -13, 4.8, -1.4],
    [4.4, -16, 4.6, -1.6], [3, -22, 3, -1.6], [2.6, -60, 2.6, -1.6]
  ];
  const S = 40, tri = [];
  for (const [rx, y, rz, z] of all)
    rows.push(Array.from({length: S + 1}, (_, k) => {
      const a = 2 * Math.PI * k / S;
      return [rx * Math.sin(a), y, rz * Math.cos(a) + z];
    }));
  const normal = (i, k) => {
    const a = rows[Math.max(0, i - 1)][k], b = rows[Math.min(rows.length - 1, i + 1)][k],
          c = rows[Math.max(1, i)][(k + S - 1) % S], d = rows[Math.max(1, i)][(k + 1) % S],
          u = b.map((v, j) => v - a[j]), w = d.map((v, j) => v - c[j]);
    return [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]].map(v => v);
  };
  for (let i = 0; i + 1 < rows.length; i++)
    for (let k = 0; k < S; k++)
      for (const [a, b] of [[i, k], [i + 1, k], [i + 1, k + 1], [i, k], [i + 1, k + 1], [i, k + 1]])
        tri.push(...rows[a][b], ...normal(a, b % S));
  return new Float32Array(tri);
}

// View-projection matrix for an orbit around the head.
function camera(yaw, pitch, dist, aspect) {
  const c = [0, -8.5, -.5], e = [
    c[0] + dist * Math.cos(pitch) * Math.sin(yaw), c[1] + dist * Math.sin(pitch),
    c[2] + dist * Math.cos(pitch) * Math.cos(yaw)
  ];
  const z = e.map((v, i) => (v - c[i]) / dist), l = Math.hypot(z[0], z[2]), x = [z[2] / l, 0, -z[0] / l],
        y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]];
  const F = 3.3, n = 10, f = 200, A = (f + n) / (n - f), B = 2 * f * n / (n - f),
        d = v => -(v[0] * e[0] + v[1] * e[1] + v[2] * e[2]);
  return {
    eye: e,
    m: [
      F / aspect * x[0], F * y[0], A * z[0], -z[0], F / aspect * x[1], F * y[1], A * z[1], -z[1],
      F / aspect * x[2], F * y[2], A * z[2], -z[2], F / aspect * d(x), F * d(y), A * d(z) + B, -d(z)
    ]
  };
}

// Builds the interactive renderer inside the given element.
export default async function(root, options) {
  const canvas = el('canvas', {
    role: 'img',
    'aria-label': 'A head of hair seen from behind the shoulder while a pulse of light crosses it.'
  });
  const gl = canvas.getContext('webgl2', {antialias: true, alpha: false, preserveDrawingBuffer: true});
  if (!gl) throw Error('WebGL 2 is not available');
  const compact = !!options.compact, strands = +(options.strands || (narrow ? 5000 : 11000)),
        hair = program(gl, VS, FS), skin = program(gl, HVS, HFS);
  const worker = new Worker(new URL('./lib/groom.worker.js', import.meta.url), {type: 'module'});
  let style = options.hair || 'blond', mode = 1, scat = 1, time = +(options.time ?? 60),
      yaw = +(options.yaw ?? -2.72), pitch = .06, from = +(options.light ?? 205), dirty = true;
  const aim = () => {
    const a = from * Math.PI / 180, l = Math.hypot(.93, .36);
    return [Math.sin(a) * .93 / l, .36 / l, Math.cos(a) * .93 / l];
  };
  worker.postMessage({strands, light: aim()});
  const g = await new Promise((ok, no) => {
    worker.onmessage = e => ok(e.data);
    worker.onerror = e => no(Error(e.message));
  });
  let busy = true, stale = false;  // one light map at a time; the newest direction wins
  const P = g.points, stride = 12, quad = gl.createVertexArray(), vb = gl.createBuffer(),
        lb = gl.createBuffer(), ib = gl.createBuffer(), bb = gl.createBuffer(), bv = gl.createVertexArray();
  // Segments are instances. Padding each strand with one copy of its ends lets four attributes read one
  // buffer at different offsets.
  const Q = P + 2, pad = (src, k) => {
    const out = new Float32Array(strands * Q * k);
    for (let s = 0; s < strands; s++)
      for (let i = 0; i < Q; i++) {
        const from = (s * P + clamp(i - 1, 0, P - 1)) * k;
        for (let c = 0; c < k; c++) out[(s * Q + i) * k + c] = src[from + c];
      }
    return out;
  };
  gl.bindVertexArray(quad);
  gl.bindBuffer(gl.ARRAY_BUFFER, vb);
  gl.bufferData(gl.ARRAY_BUFFER, pad(g.pos, 3), gl.STATIC_DRAW);
  for (const [loc, k] of [[4, 0], [0, 1], [1, 2], [5, 3]]) {
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 3, gl.FLOAT, false, stride, k * stride);
    gl.vertexAttribDivisor(loc, 1);
  }
  gl.bindBuffer(gl.ARRAY_BUFFER, lb);
  for (const [loc, k] of [[2, 1], [3, 2]]) {
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 4, gl.FLOAT, false, 16, k * 16);
    gl.vertexAttribDivisor(loc, 1);
  }
  const mesh = bust();
  gl.bindVertexArray(bv);
  gl.bindBuffer(gl.ARRAY_BUFFER, bb);
  gl.bufferData(gl.ARRAY_BUFFER, mesh, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);
  const tex = gl.createTexture();
  let mat, light, span;

  function material() {
    const sigma = HAIR[style][1], a = averages(sigma, 0, 64), o = lobes(), w = new Float64Array(9),
          data = new Float32Array(KN * 2 * 4);
    for (let i = 0; i < 64; i++) {
      fiber(0, 2 * (i + .5) / 64 - 1, sigma, o);
      for (let k = 0; k < 9; k++) w[k] += o.w[k] / 64;
    }
    for (let i = 0; i < KN; i++)
      for (let c = 0; c < 3; c++) {
        const t = KMAX * Math.max(i, .5) ** 2 / (KN - 1) ** 2;
        data[i * 4 + c] = Math.max(0, aimed(Math.max(t, .02), a, c));
        data[(KN + i) * 4 + c] = Math.max(0, resummed(t, a.f[c], a.b[c]));
      }
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, KN, 2, 0, gl.RGBA, gl.FLOAT, data);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    mat = {
      a,
      R: [...w.slice(0, 3)],
      TT: [...w.slice(3, 6)],
      TRT: [...w.slice(6, 9)],
      D: [0, 1, 2].map(c => aimedTotal(a, c) - a.b0[c] / (1 + Math.PI / 2)),
      S: [0, 1, 2].map(c => resummedTotal(a.f[c], a.b[c]) - a.b[c] / 2)
    };
    dirty = true;
  }
  const relight = () => {
    if (busy) {
      stale = true;
      return;
    }
    busy = true;
    stale = false;
    worker.postMessage({light: aim()});
  };
  function lit(data) {
    light = data.light;
    gl.bindBuffer(gl.ARRAY_BUFFER, lb);
    gl.bufferData(gl.ARRAY_BUFFER, pad(data.map, 4), gl.DYNAMIC_DRAW);
    let lo = 1e9, hi = -1e9;
    for (let i = 0; i < g.pos.length; i += 33) {
      const d = -(g.pos[i] * light[0] + g.pos[i + 1] * light[1] + g.pos[i + 2] * light[2]) * PS_CM;
      lo = Math.min(lo, d);
      hi = Math.max(hi, d);
    }
    span = [lo - 40, hi + 160];
    dirty = true;
    busy = false;
    if (stale) relight();
  }
  function draw() {
    if (!dirty || !light || !mat) return;
    dirty = false;
    const r = canvas.getBoundingClientRect(), k = Math.min(2, devicePixelRatio || 1),
          W = Math.max(2, Math.round((r.width || 960) * k)),
          H = Math.max(2, Math.round((r.height || 540) * k));
    if (canvas.width !== W || canvas.height !== H) {
      canvas.width = W;
      canvas.height = H;
    }
    const cam = camera(yaw, pitch, W < H ? 104 : 84, W / H), now = span[0] + time / 100 * (span[1] - span[0]);
    gl.viewport(0, 0, W, H);
    gl.enable(gl.DEPTH_TEST);
    gl.clearColor(.035, .031, .04, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.useProgram(skin.p);
    gl.uniformMatrix4fv(skin.u('vp'), false, cam.m);
    gl.uniform3fv(skin.u('eye'), cam.eye);
    gl.uniform3fv(skin.u('light'), light);
    gl.uniform1f(skin.u('time'), now);
    gl.uniform1f(skin.u('mode'), mode);
    gl.bindVertexArray(bv);
    gl.drawArrays(gl.TRIANGLES, 0, mesh.length / 6);
    const u = hair.u;
    gl.useProgram(hair.p);
    gl.uniformMatrix4fv(u('vp'), false, cam.m);
    gl.uniform3fv(u('eye'), cam.eye);
    gl.uniform3fv(u('light'), light);
    gl.uniform2f(u('res'), W, H);
    gl.uniform1i(u('per'), Q);
    gl.uniform1f(u('width'), .026 * Math.sqrt(11000 / strands));
    gl.uniform1f(u('time'), now);
    gl.uniform1f(u('mode'), mode);
    gl.uniform1f(u('scat'), scat);
    gl.uniform1f(u('gain'), mode ? 11 : 4.2);
    gl.uniform1f(u('spread'), mat.a.spread);
    for (const [name, v] of [
             ['aR', mat.R], ['aTT', mat.TT], ['aTRT', mat.TRT], ['f', mat.a.f], ['sumD', mat.D],
             ['sumS', mat.S]])
      gl.uniform3fv(u(name), v);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.bindVertexArray(quad);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, strands * Q - 3);
    if (info)
      info.set('t', num(now - span[0]), 'ps'), info.set('d', num((now - span[0]) * .0299792, 1), 'cm');
  }
  const box = stage('light-stage grab', canvas),
        info = compact ? null : stats({t: 'Time since the pulse entered', d: 'Distance light has covered'});
  const clock = slider({
    label: 'Time',
    min: 0,
    max: 100,
    step: .1,
    value: time,
    fmt: v => span ? num(v / 100 * (span[1] - span[0])) + ' ps' : '',
    on: v => {
      time = v;
      play.set(false);
      dirty = true;
      draw();
    }
  });
  const run = loop(box, dt => {
    if (mode) {
      time += dt * 11;
      if (time > 62) time = 0;
      clock.set(time);
      dirty = true;
    }
    draw();
  });
  const play = playPause(run, {value: !calm && options.play !== 'no'});
  const colors = select({
    label: 'Hair',
    value: style,
    options: Object.entries(HAIR).map(([k, v]) => [k, v[0]]),
    on: v => {
      style = v;
      material();
      draw();
    }
  });
  const lamp = slider({
    label: 'Light direction',
    min: 0,
    max: 360,
    step: 5,
    value: from,
    fmt: v => v + '°',
    on: v => {
      from = v;
      relight();
    }
  });
  const what = seg({
    label: 'Light',
    value: 1,
    options: [[1, 'Pulse'], [0, 'Steady']],
    on: v => {
      mode = v;
      dirty = true;
      draw();
    }
  });
  const kind = seg({
    label: 'Scattering',
    value: 1,
    options: [[1, 'Multiple'], [0, 'Single only']],
    on: v => {
      scat = v;
      dirty = true;
      draw();
    }
  });
  root.append(box, controls(play, clock, colors, ...(compact ? [] : [lamp, what, kind])));
  if (info) root.append(info);
  let id = null, px = 0;
  canvas.addEventListener('pointerdown', e => {
    id = e.pointerId;
    px = e.clientX;
    canvas.setPointerCapture(id);
  });
  canvas.addEventListener('pointermove', e => {
    if (e.pointerId !== id) return;
    yaw -= (e.clientX - px) * .008;
    px = e.clientX;
    dirty = true;
    draw();
  });
  for (const n of ['pointerup', 'pointercancel'])
    canvas.addEventListener(n, () => {
      id = null;
    });
  canvas.tabIndex = 0;
  canvas.addEventListener('keydown', e => {
    const d = {ArrowLeft: -1, ArrowRight: 1}[e.key];
    if (d) {
      e.preventDefault();
      yaw += d * .1;
      dirty = true;
      draw();
    }
  });
  new ResizeObserver(() => {
    dirty = true;
    draw();
  }).observe(canvas);
  canvas.addEventListener('webglcontextlost', e => {
    e.preventDefault();
    run.stop();
  });
  await new Promise(ok => {
    worker.onmessage = e => {
      lit(e.data);
      draw();
      ok();
    };
  });
  material();
  clock.set(time);
  draw();
}
