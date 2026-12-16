// Per-theme skies: gradient dome with optional sun disk / aurora, plus big set pieces
// (moon and ringed planet, storm vortex with its eye, a sea of clouds). All un-outlined (LAYER_FX).
import * as THREE from 'three';
import { toon, LAYER_FX } from './render.js';
import { sharedDot, Lumps, seeded } from './world-kit.js';
import { mulberry32 } from './voxels.js';

const skyVert = 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }';
const skyFrag = `uniform vec3 top; uniform vec3 horizon; uniform vec3 sunCol; uniform vec3 sunDir; uniform float sunSize; uniform float sunGlow; uniform float time;
uniform vec3 aur1; uniform vec3 aur2; uniform float aurora; uniform vec3 low; uniform float lowAmt;
uniform float wisps; uniform float galaxy;
varying vec3 vP;
float skHash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float skNoise(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(skHash(i), skHash(i + vec2(1.0, 0.0)), u.x), mix(skHash(i + vec2(0.0, 1.0)), skHash(i + vec2(1.0, 1.0)), u.x), u.y); }
float skFbm(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { s += a * skNoise(p); p = p * 2.07 + 13.7; a *= 0.5; } return s; }
void main(){
  vec3 d = normalize(vP); float h = d.y;
  float t = smoothstep(-0.02, 0.6, h);
  // a day sky has a soft brighter haze over the horizon
  vec3 c = mix(horizon, top, t);
  if (wisps > 0.0) c = mix(c, mix(horizon, vec3(1.0), 0.35), 0.22 * exp(-abs(h) * 14.0));
  c = mix(c, low, lowAmt * (1.0 - smoothstep(-0.25, 0.05, h)));
  // high thin wisps, drawn out in streaks, drifting very slowly; only up from the horizon
  if (wisps > 0.0) {
    vec2 q = d.xz / (h + 0.18);
    q = mat2(0.86, -0.5, 0.5, 0.86) * q;
    float n = skFbm(vec2(q.x * 0.9, q.y * 3.6) + vec2(time * 0.004, 0.0));
    float w = smoothstep(0.52, 0.8, n) * smoothstep(0.06, 0.3, h) * (1.0 - smoothstep(0.55, 0.95, h));
    c = mix(c, mix(c, vec3(1.0), 0.6), w * wisps);
  }
  // a faint band of the galaxy across a night sky, cloudy with stars
  if (galaxy > 0.0) {
    vec3 gn = normalize(vec3(0.35, 0.42, 0.84));
    float g = dot(d, gn), az = atan(d.z, d.x);
    float n = skFbm(vec2(az * 3.0, g * 9.0) + 4.0);
    float band = exp(-g * g * 9.0) * (0.15 + 0.85 * smoothstep(0.38, 0.8, n)) * smoothstep(0.05, 0.4, h);
    c += mix(vec3(0.62, 0.5, 0.95), vec3(1.0, 0.86, 0.95), n) * band * 0.1 * galaxy;
  }
  float sd = dot(d, normalize(sunDir));
  if (sunSize > 0.0) {
    float disk = smoothstep(1.0 - sunSize, 1.0 - sunSize * 0.8, sd);
    // a few horizontal stripes cut through a low sun (retro sunset)
    float stripes = step(0.5, fract((h - normalize(sunDir).y) * 90.0)) * smoothstep(0.0, -0.02, h - normalize(sunDir).y + 0.005);
    disk *= 1.0 - stripes * 0.85;
    c = mix(c, sunCol, disk);
  }
  c += sunCol * pow(max(sd, 0.0), 10.0) * sunGlow + sunCol * pow(max(sd, 0.0), 120.0) * sunGlow;
  if (aurora > 0.0) {
    // two curtains: a sharp lower hem that wanders across the sky, glowing rays fading upwards
    float az = atan(d.z, d.x);
    vec3 ac = vec3(0.0);
    for (int i = 0; i < 2; i++) {
      float fi = float(i);
      float y0 = 0.2 + fi * 0.13 + 0.06 * sin(az * 2.0 + time * 0.07 + fi * 2.1) + 0.025 * sin(az * 5.0 - time * 0.11 + fi);
      float dy = h - y0;
      float hem = smoothstep(-0.012, 0.012, dy) * exp(-max(dy, 0.0) * (6.0 + fi * 3.0));
      float rays = 0.55 + 0.45 * sin(az * 26.0 + 5.0 * sin(az * 3.0 + time * 0.09 + fi) + time * 0.25);
      float fadeAz = 0.35 + 0.65 * smoothstep(-0.4, 0.6, sin(az + fi * 2.5 + time * 0.03));
      vec3 col = mix(aur1, aur2, smoothstep(0.0, 0.16, dy));
      ac += col * hem * rays * fadeAz * (1.0 - fi * 0.35);
    }
    c += ac * aurora * smoothstep(0.04, 0.16, h);
  }
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
  // (a little noise, under one step of the screen's colours, so the long gradients show no bands)
  gl_FragColor.rgb += (skHash(gl_FragCoord.xy * 0.731 + 0.17) - 0.5) / 255.0;
}`;

export function buildSky(T, rng, group, updaters) {
  const S = T.sky || {};
  const sunDir = new THREE.Vector3(...(S.sunDir || T.sunPos)).normalize();
  const uniforms = {
    top: { value: new THREE.Color(T.skyTop) }, horizon: { value: new THREE.Color(T.skyHorizon) },
    sunCol: { value: new THREE.Color(S.sunCol ?? 0xfff4d6) }, sunDir: { value: sunDir },
    sunSize: { value: S.sunSize ?? 0 }, sunGlow: { value: S.sunGlow ?? 0.15 }, time: { value: 0 },
    aur1: { value: new THREE.Color(S.aur1 ?? 0x5cffb0) }, aur2: { value: new THREE.Color(S.aur2 ?? 0xc98bff) }, aurora: { value: S.aurora ?? 0 },
    low: { value: new THREE.Color(S.low ?? T.skyHorizon) }, lowAmt: { value: S.low ? 1 : 0 },
    // wisps of high cloud in a sky with a sun out; a band of the galaxy in a starry one
    wisps: { value: S.wisps ?? (T.stars || S.vortex || S.aurora ? 0 : 0.32) }, galaxy: { value: S.galaxy ?? (T.stars ? 1 : 0) },
  };
  const sky = new THREE.Mesh(new THREE.SphereGeometry(480, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms, vertexShader: skyVert, fragmentShader: skyFrag,
  }));
  sky.layers.set(LAYER_FX);
  sky.renderOrder = -10;
  sky.frustumCulled = false;
  group.add(sky);
  updaters.push((dt, t) => { uniforms.time.value = t; });

  if (T.stars) {
    // each star its own size, colour (from bluish to warm white) and twinkle; where they lie draws from rng as before
    const n = 650, pos = new Float32Array(n * 3), att = new Float32Array(n * 3), col = new Float32Array(n * 3), dr = mulberry32(651), C = new THREE.Color();
    for (let i = 0; i < n; i++) {
      const th = rng() * Math.PI * 2, y = 0.08 + rng() * 0.92;
      const r = Math.sqrt(1 - y * y);
      pos.set([Math.cos(th) * r * 440, y * 440, Math.sin(th) * r * 440], i * 3);
      const big = dr();
      att.set([2.8 + big * big * 3.4, dr() * 6.28, 0.6 + dr() * 1.6], i * 3);
      C.setHSL(dr() < 0.5 ? 0.6 : 0.1, 0.5 * dr(), 0.9);
      col.set([C.r, C.g, C.b], i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aStar', new THREE.BufferAttribute(att, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const su = { time: { value: 0 }, scale: { value: Math.min(2, globalThis.devicePixelRatio || 1) } };
    const stars = new THREE.Points(g, new THREE.ShaderMaterial({
      uniforms: su, transparent: true, depthWrite: false, fog: false, vertexColors: true,
      vertexShader: `attribute vec3 aStar; uniform float time; uniform float scale; varying vec3 vC; varying float vA;
        void main(){ float tw = 0.5 + 0.5 * sin(time * aStar.z + aStar.y); vA = 0.72 + 0.28 * tw; vC = color;
          gl_PointSize = aStar.x * (0.8 + 0.25 * tw) * scale; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `varying vec3 vC; varying float vA;
        void main(){ float r = length(gl_PointCoord - 0.5) * 2.0; float core = 1.0 - smoothstep(0.42, 0.72, r), a = core + 0.3 * (1.0 - smoothstep(0.5, 1.0, r));
          gl_FragColor = vec4(mix(vC, vec3(1.0), 0.6 * core), min(1.0, a) * vA);
          #include <colorspace_fragment>
        }`,
    }));
    stars.layers.set(LAYER_FX);
    stars.renderOrder = -9;
    stars.frustumCulled = false;
    group.add(stars);
    updaters.push((dt, t) => { su.time.value = t; });
  }
  if (S.moon) addMoonAndPlanet(group, updaters);
  if (S.earth) addEarth(group, updaters);
  const vortex = S.vortex ? addVortex(group, updaters, uniforms) : null;
  if (S.cloudSea) addCloudSea(group, updaters, S.cloudSea);
  return { sky, uniforms, vortex };
}

// the moon's face: soft dark seas, then craters of every size, each with a dark floor, a lit rim towards the sun
// and a shadowed one away from it
function craterTexture() {
  const cv = document.createElement('canvas');
  cv.width = 512; cv.height = 256;
  const g = cv.getContext('2d');
  g.fillStyle = '#fff6e6'; g.fillRect(0, 0, 512, 256);
  const r = mulberry32(7);
  for (let i = 0; i < 7; i++) {
    const x = r() * 512, y = 50 + r() * 156, s = 30 + r() * 50, gr = g.createRadialGradient(x, y, 0, x, y, s);
    gr.addColorStop(0, 'rgba(196,182,214,0.55)'); gr.addColorStop(1, 'rgba(196,182,214,0)');
    g.fillStyle = gr; g.beginPath(); g.ellipse(x, y, s * 1.4, s, r() * 3, 0, Math.PI * 2); g.fill();
  }
  for (let i = 0; i < 70; i++) {
    const x = r() * 512, y = 14 + r() * 228, s = 3 + Math.pow(r(), 2.2) * 24;
    g.fillStyle = 'rgba(255,255,255,0.5)';
    g.beginPath(); g.ellipse(x - s * 0.12, y - s * 0.12, s * 1.12, s * 0.98, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = `rgba(150,138,186,${0.3 + r() * 0.25})`;
    g.beginPath(); g.ellipse(x, y, s, s * 0.9, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgba(205,195,225,0.6)';
    g.beginPath(); g.ellipse(x - s * 0.15, y - s * 0.12, s * 0.72, s * 0.62, 0, 0, Math.PI * 2); g.fill();
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function addMoonAndPlanet(group, updaters) {
  const moon = new THREE.Mesh(new THREE.SphereGeometry(52, 32, 20), new THREE.MeshBasicMaterial({ map: craterTexture(), fog: false, color: 0xfff1dc }));
  moon.position.set(-250, 120, -300);
  moon.layers.set(LAYER_FX);
  moon.renderOrder = -8;
  group.add(moon);
  // soft halo behind the moon
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: sharedDot(), color: 0xffe9c8, transparent: true, opacity: 0.35, depthWrite: false, fog: false }));
  halo.scale.setScalar(260);
  halo.position.copy(moon.position).multiplyScalar(1.02);
  halo.layers.set(LAYER_FX);
  halo.renderOrder = -9;
  group.add(halo);

  // the ringed planet: soft bands of pink and lilac round it, wavering a little; its rings one disc of fine bands
  // with a dark gap in them, gold within and pale blue at the rim
  const planet = new THREE.Group();
  const ball = new THREE.Mesh(new THREE.SphereGeometry(30, 40, 26), toon(0xffffff, { fog: false, map: planetBands(), emissive: new THREE.Color(0x5a2d6e) }));
  planet.add(ball);
  const ring = new THREE.Mesh(new THREE.RingGeometry(40, 70, 96, 1), new THREE.MeshBasicMaterial({ map: ringBands(40 / 70), side: THREE.DoubleSide, transparent: true, fog: false, depthWrite: false }));
  ring.rotation.x = Math.PI / 2 - 0.35;
  planet.add(ring);
  planet.rotation.z = 0.35;
  planet.position.set(300, 75, 170);
  planet.traverse(o => { o.layers.set(LAYER_FX); o.renderOrder = -8; });
  group.add(planet);
  updaters.push((dt) => { ball.rotation.y += dt * 0.03; });
}

// the ringed planet's skin: soft bands across it, each wavering a little (a canvas, wrapped round it)
function planetBands() {
  const W = 256, H = 128, cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const g = cv.getContext('2d'), img = g.createImageData(W, H), C = new THREE.Color(), cols = [0xff9ec7, 0xffb8d6, 0xe58cc4, 0xffc9b8, 0xd79be0, 0xff9ec7].map(c => new THREE.Color(c));
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const u = (x / W) * Math.PI * 2, v = y / H;
    const b = v * 9 + 0.18 * Math.sin(u * 3 + v * 20) + 0.08 * Math.sin(u * 7 - v * 40), k = ((b % 5) + 5) % 5, i = Math.floor(k), f = k - i;
    C.copy(cols[i]).lerp(cols[i + 1], f * f * (3 - 2 * f));
    img.data.set([C.r * 255, C.g * 255, C.b * 255, 255], (y * W + x) * 4);
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
// the rings' bands, as a square canvas the ring's flat uv lies across: in from r0 (a share of the outer edge) to 1
function ringBands(r0) {
  const N = 256, cv = document.createElement('canvas');
  cv.width = cv.height = N;
  const g = cv.getContext('2d'), img = g.createImageData(N, N), C = new THREE.Color(), gold = new THREE.Color(0xffe08a), pale = new THREE.Color(0xb8f0ff);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const r = Math.hypot(x / N * 2 - 1, y / N * 2 - 1), t = (r - r0) / (1 - r0);
    if (t < 0 || t > 1) continue;
    const fine = 0.78 + 0.22 * Math.sin(t * 95) * Math.sin(t * 31 + 1);
    const gap = 1 - 0.9 * Math.exp(-(((t - 0.77) / 0.025) ** 2));
    const edge = Math.min(1, t / 0.06, (1 - t) / 0.04);
    C.copy(gold).lerp(pale, Math.min(1, Math.max(0, (t - 0.72) / 0.12)));
    img.data.set([C.r * 255, C.g * 255, C.b * 255, 255 * Math.max(0, edge) * fine * gap * (t > 0.77 ? 0.6 : 0.82)], (y * N + x) * 4);
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// a blue-green planet hanging over the moon
function addEarth(group, updaters) {
  const cv = document.createElement('canvas');
  cv.width = 256; cv.height = 128;
  const g = cv.getContext('2d');
  g.fillStyle = '#3f8ee8'; g.fillRect(0, 0, 256, 128);
  const r = mulberry32(11);
  for (let i = 0; i < 14; i++) {
    const x = r() * 256, y = 20 + r() * 88, s = 10 + r() * 26;
    g.fillStyle = r() < 0.7 ? '#5fc46a' : '#d9c27a';
    g.beginPath(); g.ellipse(x, y, s, s * (0.5 + r() * 0.5), r() * 3, 0, Math.PI * 2); g.fill();
  }
  g.fillStyle = 'rgba(255,255,255,0.75)';
  for (let i = 0; i < 22; i++) { g.beginPath(); g.ellipse(r() * 256, r() * 128, 14 + r() * 30, 3 + r() * 5, 0, 0, Math.PI * 2); g.fill(); }
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, 256, 8); g.fillRect(0, 120, 256, 8);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  const earth = new THREE.Mesh(new THREE.SphereGeometry(46, 32, 20), new THREE.MeshBasicMaterial({ map: t, fog: false }));
  earth.position.set(-220, 140, -290);
  earth.rotation.z = 0.4;
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: sharedDot(), color: 0x8fd0ff, transparent: true, opacity: 0.45, depthWrite: false, fog: false }));
  halo.scale.setScalar(150);
  halo.position.copy(earth.position).multiplyScalar(1.02);
  for (const o of [earth, halo]) { o.layers.set(LAYER_FX); o.renderOrder = -8; group.add(o); }
  halo.renderOrder = -9;
  updaters.push(dt => { earth.rotation.y += dt * 0.02; });
}

const NOISE = `float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y); }
float fbm(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { s += a * vnoise(p); p = p * 2.03 + 17.1; a *= 0.5; } return s; }
`;
const vortexFrag = `uniform float time; uniform float flash; uniform vec3 dark; uniform vec3 light; varying vec2 vUv;
${NOISE}
// seamless around the cylinder: blend two lookups across the wrap
float wrapFbm(float u, float y, float k) { return mix(fbm(vec2(u * k, y)), fbm(vec2((u - 1.0) * k, y)), u); }
void main(){
  float y = vUv.y;
  float u = fract(vUv.x + y * 0.35);
  float s = wrapFbm(u, y * 9.0 - time * 0.05, 14.0);
  float s2 = wrapFbm(fract(u + time * 0.004), y * 22.0, 30.0);
  float streak = smoothstep(0.42, 0.75, s * 0.7 + s2 * 0.45);
  vec3 c = mix(dark, light, streak * 0.6 + y * 0.25);
  c += vec3(0.9, 0.95, 1.0) * flash * (0.25 + streak * 0.4);
  float alpha = smoothstep(0.0, 0.18, y) * (1.0 - smoothstep(0.82, 1.0, y)) * (0.7 + streak * 0.3);
  gl_FragColor = vec4(c, alpha);
  #include <colorspace_fragment>
}`;
const eyeFrag = `uniform float time; uniform float flash; uniform vec3 dark; uniform vec3 light; varying vec2 vUv;
${NOISE}
void main(){
  vec2 p = vUv * 2.0 - 1.0; float r = length(p); float a = atan(p.y, p.x);
  float sw = log(r + 0.02) * 2.6 + time * 0.04;
  vec2 q = mat2(cos(sw), -sin(sw), sin(sw), cos(sw)) * p;
  float n = fbm(q * 4.0 + 3.0);
  float arms = smoothstep(0.2, 0.9, (sin(a * 3.0 + log(r + 0.02) * 6.0 + time * 0.3) * 0.5 + 0.5) * 0.6 + n * 0.6);
  float arms2 = n;
  vec3 c = mix(dark, light, arms * 0.5 + arms2 * 0.25);
  c += vec3(0.9, 0.95, 1.0) * flash * 0.4;
  float alpha = smoothstep(0.16, 0.42, r) * (1.0 - smoothstep(0.85, 1.0, r)) * (0.75 + arms * 0.25);
  gl_FragColor = vec4(c, alpha);
  #include <colorspace_fragment>
}`;
const uvVert = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }';

function addVortex(group, updaters, skyU) {
  const u = { time: { value: 0 }, flash: { value: 0 }, dark: { value: new THREE.Color(0x232a45) }, light: { value: new THREE.Color(0x8a93bf) } };
  const wall = new THREE.Mesh(new THREE.CylinderGeometry(230, 150, 190, 64, 1, true), new THREE.ShaderMaterial({
    uniforms: u, vertexShader: uvVert, fragmentShader: vortexFrag, transparent: true, depthWrite: false, side: THREE.BackSide, fog: false,
  }));
  wall.position.y = 40;
  const eye = new THREE.Mesh(new THREE.CircleGeometry(240, 64), new THREE.ShaderMaterial({
    uniforms: u, vertexShader: uvVert, fragmentShader: eyeFrag, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false,
  }));
  eye.rotation.x = Math.PI / 2;
  eye.position.y = 105;
  for (const m of [wall, eye]) { m.layers.set(LAYER_FX); m.renderOrder = -8; m.frustumCulled = false; group.add(m); }
  updaters.push((dt, t) => {
    u.time.value = t;
    wall.rotation.y -= dt * 0.03;
    eye.rotation.z += dt * 0.02;
    u.flash.value = skyU.flash?.value ?? 0;
  });
  skyU.flash = { value: 0 };
  return [wall, eye];
}

const seaFrag = `uniform float time; uniform vec3 a; uniform vec3 b; varying vec2 vUv;
${NOISE}
void main(){
  vec2 p = (vUv - 0.5) * 1000.0;
  float n = fbm(p * 0.025 + vec2(time * 0.02, time * 0.012));
  float n2 = fbm(p * 0.025 + vec2(time * 0.02, time * 0.012) + vec2(0.35, 0.3));
  float puff = smoothstep(0.38, 0.72, n);
  vec3 c = mix(a, b, puff);
  c += (b - a) * 0.35 * smoothstep(0.0, 0.08, n - n2) * puff;
  float fade = 1.0 - smoothstep(0.3, 0.5, length(vUv - 0.5));
  gl_FragColor = vec4(c, 1.0);
  gl_FragColor.rgb = mix(gl_FragColor.rgb, a, 1.0 - fade);
  #include <colorspace_fragment>
}`;
function addCloudSea(group, updaters, cfg) {
  const u = { time: { value: 0 }, a: { value: new THREE.Color(cfg.a) }, b: { value: new THREE.Color(cfg.b) } };
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(1000, 1000, 1, 1), new THREE.ShaderMaterial({
    uniforms: u, vertexShader: uvVert,
    fragmentShader: seaFrag, fog: false, depthWrite: true,
  }));
  sea.rotation.x = -Math.PI / 2;
  sea.position.y = cfg.y;
  sea.layers.set(LAYER_FX);
  group.add(sea);
  updaters.push((dt, t) => { u.time.value = t; });
}

// ---------- the drifting clouds ----------
// the clouds' light: the toon's three steps with soft edges between them, so a puff shades round with no hard band
let soft = null;
function softSteps() {
  if (soft) return soft;
  const n = 64, data = new Uint8Array(n * 4), ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  for (let i = 0; i < n; i++) {
    const x = i / (n - 1), v = 105 + 73 * ss(0.3, 0.5, x) + 77 * ss(0.62, 0.86, x);
    data.set([v, v, v, 255], i * 4);
  }
  soft = new THREE.DataTexture(data, n, 1, THREE.RGBAFormat);
  soft.minFilter = soft.magFilter = THREE.LinearFilter;
  soft.generateMipmaps = false;
  soft.needsUpdate = true;
  return soft;
}

// A world's clouds in a slowly turning ring round it, all one mesh. Each cloud is one soft shape (Lumps: the puffs'
// skins hidden inside one another left out, a little darker in the folds between them): a broad base, a row of big
// round puffs on it with smaller ones riding on their shoulders and between them, and a puff at each end; flat
// underneath where the base is cut off level, shaded from the world's cloud colour on top down to a duller one below.
// Where the puffs lie draws from `rng` exactly as the plain clouds did (count, order and all); the smaller puffs and
// the turn of each lump draw from a source of their own.
export function addClouds(W, T, rng, group, updaters, quality) {
  const nClouds = W.clouds ?? 14;
  if (!nClouds) return;
  const lo = quality === 'low', hi = lo ? 1 : 2, d = seeded(nClouds * 7 + 3);
  const lit = new THREE.Color(T.clouds ?? 0xffffff), under = lit.clone().multiplyScalar(0.86).offsetHSL(0.02, 0.04, 0);
  const shadow = lit.clone().multiplyScalar(0.8).offsetHSL(0.03, 0.05, 0);
  const pos = [], nor = [], col = [], M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), S = new THREE.Vector3(), C = new THREE.Color();
  for (let i = 0; i < nClouds; i++) {
    const n = 3 + Math.floor(rng() * 3);
    const th = rng() * Math.PI * 2, r = (W.cloudR ?? 70) + rng() * 70;
    const cy = (W.cloudY ?? 16) + rng() * 22;
    const big = W.cloudScale ?? 1;
    // the puffs lie along the ring (so a cloud faces the island broadside)
    const tx = -Math.sin(th), tz = Math.cos(th), ox = Math.cos(th), oz = Math.sin(th);
    const L = new Lumps(0.3);
    const lump = (off, up, out, sx, sy, sz, c, detail) => {
      E.set((d() - 0.5) * 0.3, th + d() * 6.28, (d() - 0.5) * 0.3);
      M.compose(V.set(Math.cos(th) * r + tx * off + ox * out, cy + up, Math.sin(th) * r + tz * off + oz * out), Q.setFromEuler(E), S.set(sx, sy, sz));
      L.add(Math.floor(d() * 4), M, c, detail);
    };
    // a broad base, a row of big puffs on it and smaller ones riding on top and at the ends
    lump(0, -0.9 * big, 0, (n * 1.45 + 1.2) * big, 0.75 * big, 2.3 * big, under, hi);
    const tops = [];
    for (let k = 0; k < n; k++) {
      const s = (2.2 + rng() * 2.2) * big;
      const off = (k - (n - 1) / 2) * 2.6 * big + rng();
      const up = rng() * 1.2 * big;
      lump(off, up, 0, s * 1.2, s * 0.8, s, lit, hi);
      tops.push([off, up, s]);
      if (rng() < 0.75) {
        const t = s * (0.5 + rng() * 0.25);
        lump(off + (rng() - 0.5) * s, s * 0.55 + rng() * 0.4 * big, (rng() - 0.5) * s * 0.7, t * 1.15, t * 0.85, t, lit, hi);
      }
    }
    for (const e of [-1, 1]) { const t = (1.2 + rng() * 0.8) * big; lump(e * (n / 2 * 2.6 + 0.9) * big, -0.25 * big, 0, t * 1.3, t * 0.7, t, under, 1); }
    // smaller puffs on the big ones' shoulders, towards the island and away from it, and between them on top
    if (!lo) for (const [off, up, s] of tops) {
      const t = s * (0.34 + d() * 0.14), side = d() < 0.5 ? -1 : 1;
      lump(off + (d() - 0.5) * s * 0.6, up + s * 0.28, side * s * 0.62, t * 1.1, t * 0.85, t, lit, 1);
    }
    if (!lo) for (let k = 0; k < tops.length - 1; k++) {
      const [o0, u0, s0] = tops[k], [o1, u1, s1] = tops[k + 1], t = Math.min(s0, s1) * (0.42 + d() * 0.12);
      lump((o0 + o1) / 2, (u0 + u1) / 2 + Math.min(s0, s1) * 0.5, (d() - 0.5) * 0.6, t * 1.15, t * 0.85, t, lit, 1);
    }
    const g = L.geometry(0.12), pa = g.attributes.position, na = g.attributes.normal, ca = g.attributes.color;
    // cut off level underneath, and shaded from the top down
    const floor = cy - 1.3 * big, top = cy + 3.4 * big;
    for (let v = 0; v < pa.count; v++) {
      let y = pa.getY(v);
      if (y < floor) {
        pa.setY(v, (y = floor));
        V.fromBufferAttribute(na, v).lerp(S.set(0, -1, 0), 0.85).normalize();
        na.setXYZ(v, V.x, V.y, V.z);
      }
      const h = Math.min(1, Math.max(0, (y - floor) / (top - floor)));
      C.copy(shadow).lerp(lit, Math.min(1, h * 1.8));
      ca.setXYZ(v, ca.getX(v) / Math.max(lit.r, 1e-3) * C.r, ca.getY(v) / Math.max(lit.g, 1e-3) * C.g, ca.getZ(v) / Math.max(lit.b, 1e-3) * C.b);
    }
    pos.push(...pa.array); nor.push(...na.array); col.push(...ca.array);
    g.dispose();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const cm = new THREE.Mesh(geo, toon(0xffffff, { fog: false, vertexColors: true, gradientMap: softSteps() }));
  cm.frustumCulled = false;
  const cloudRing = new THREE.Group();
  cloudRing.add(cm);
  group.add(cloudRing);
  const spin = (W.cloudSpin ?? 0.006) * (rng() < 0.5 ? 1 : -1);
  // cloudFollow: how much of the way the ring's middle follows you across the ground (the archipelago's hub)
  const follow = W.cloudFollow ?? 0;
  updaters.push((dt, t, cam) => {
    cloudRing.rotation.y += spin * dt;
    if (follow && cam) cloudRing.position.set(cam.x * follow, 0, cam.z * follow);
  });
}
