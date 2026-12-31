/* Night sky: ray-marched volumetric clouds, moon and stars, and the floating island under the cathedral */
(function () {
  'use strict';

  const MOON = new THREE.Vector3(-0.8, 0.44, -1).normalize();
  // Clouds are lit a little more from the side than the moon really sits, so their shapes read
  const CLOUD_LIGHT = new THREE.Vector3(-0.8, 0.62, -0.3).normalize();
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Small seeded random so the island looks the same on every visit
  function seeded(seed) {
    let s = seed;
    return () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  // ---------- noise shared by the island and rocks ----------
  function hash3(x, y, z) {
    const n = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
    return n - Math.floor(n);
  }
  function noise3(x, y, z) {
    const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
    const s = (t) => t * t * (3 - 2 * t);
    const fx = s(x - ix), fy = s(y - iy), fz = s(z - iz);
    const l = (a, b, t) => a + (b - a) * t;
    const plane = (k) => l(
      l(hash3(ix, iy, k), hash3(ix + 1, iy, k), fx),
      l(hash3(ix, iy + 1, k), hash3(ix + 1, iy + 1, k), fx), fy
    );
    return l(plane(iz), plane(iz + 1), fz);
  }
  function ridged(x, y, z, octaves) {
    let sum = 0, amp = 0.5;
    for (let i = 0; i < octaves; i++) {
      sum += amp * (1 - Math.abs(noise3(x, y, z) * 2 - 1));
      x = x * 2.03 + 11.3; y = y * 2.03 + 5.1; z = z * 2.03 + 7.7;
      amp *= 0.5;
    }
    return sum;
  }

  // ---------- clouds ----------
  // 2D texture laid out so one bilinear tap reads two slices of 3D noise
  function makeNoiseTexture() {
    const S = 256, rnd = seeded(77);
    const base = new Uint8Array(S * S);
    for (let i = 0; i < base.length; i++) base[i] = rnd() * 256;
    const data = new Uint8Array(S * S * 4);
    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        const i = (y * S + x) * 4;
        data[i] = base[y * S + x];
        data[i + 1] = base[((y - 239 + S) % S) * S + ((x - 37 + S) % S)];
        data[i + 3] = 255;
      }
    }
    const t = new THREE.DataTexture(data, S, S, THREE.RGBAFormat);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.minFilter = t.magFilter = THREE.LinearFilter;
    t.needsUpdate = true;
    return t;
  }

  const QUAD_VERT = `
    varying vec2 vUv; varying vec3 vRay;
    uniform mat4 camWorld, projInv;
    void main() {
      vUv = uv;
      vec4 v = projInv * vec4(position.xy, 1.0, 1.0);
      vRay = (camWorld * vec4(v.xyz / v.w, 0.0)).xyz;
      gl_Position = vec4(position.xy, 1.0, 1.0);
    }`;

  const CLOUD_FRAG = `
    precision highp float;
    varying vec2 vUv; varying vec3 vRay;
    uniform sampler2D noiseTex; uniform vec3 camPos, moon, light; uniform float time;

    float n3(vec3 x) {
      x = x.xzy;
      vec3 p = floor(x), f = fract(x);
      f = f * f * (3.0 - 2.0 * f);
      vec2 rg = texture2D(noiseTex, (p.xy + vec2(37.0, 239.0) * p.z + f.xy + 0.5) / 256.0).yx;
      return mix(rg.x, rg.y, f.z);
    }

    // A sea of cloud below, rising into cumulus towers away from the cathedral
    float density(vec3 p, int detail) {
      float r = length(p.xz);
      float mass = n3(vec3(p.x * 0.021 + 3.7 + time * 0.0016, 2.5, p.z * 0.021));
      float top = -6.5 + 34.0 * smoothstep(0.40, 0.78, mass) * smoothstep(20.0, 62.0, r);
      float rise = (top - p.y) * 0.075;
      if (rise < -0.5) return 0.0;
      vec3 q = p * vec3(0.105, 0.135, 0.105) + vec3(time * 0.016, -time * 0.004, time * 0.007);
      // Rounded billows (inverted ridges) over a soft base give the cauliflower look
      float n = n3(q) * 0.50 + (1.0 - abs(n3(q * 2.13 + 4.1) * 2.0 - 1.0)) * 0.24;
      if (detail > 0) n += (1.0 - abs(n3(q * 4.7 - 1.7) * 2.0 - 1.0)) * 0.15 + n3(q * 10.3 + 8.0) * 0.10;
      else n += 0.14;
      return clamp((n - 0.60 + clamp(rise, -0.5, 0.26)) * 3.0, 0.0, 1.0);
    }

    void main() {
      vec3 rd = normalize(vRay), ro = camPos;
      float lo = (-24.0 - ro.y) / rd.y, hi = (30.0 - ro.y) / rd.y;
      float tEnd = min(210.0, max(lo, hi));
      float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
      float t = 9.0 + jitter * 1.4;
      float mu = dot(rd, moon);
      float phase = 0.55 + 1.5 * pow(max(mu * 0.5 + 0.5, 0.0), 7.0);
      vec3 col = vec3(0.0); float through = 1.0;
      for (int i = 0; i < STEPS; i++) {
        if (t > tEnd || through < 0.02) break;
        vec3 p = ro + rd * t;
        float stepLen = 0.5 + t * 0.029;
        float d = density(p, 1);
        if (d > 0.004) {
          float shade = density(p + light * 2.4, 0) * 1.1 + density(p + light * 6.5, 0) * 1.2;
          float lit = exp(-shade * 1.55);
          float powder = 1.0 - exp(-d * 5.0);
          float sky = 0.35 + 0.65 * smoothstep(-20.0, 6.0, p.y);
          vec3 c = vec3(0.085, 0.095, 0.120) * sky + vec3(0.86, 0.90, 1.0) * lit * phase * mix(0.5, 1.0, powder) * 1.05;
          c = mix(vec3(0.075, 0.083, 0.10), c, exp(-t * 0.0065));
          float a = 1.0 - exp(-d * stepLen * 0.62);
          col += through * a * c;
          through *= 1.0 - a;
        }
        t += stepLen;
      }
      gl_FragColor = vec4(col, 1.0 - through);
    }`;

  const SKY_FRAG = `
    precision highp float;
    varying vec2 vUv; varying vec3 vRay;
    uniform sampler2D clouds; uniform vec3 moon; uniform float time; uniform mat4 camWorld; uniform vec2 texel;
    float hash(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
    float vnoise(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
                 mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z); }
    void main() {
      vec3 rd = normalize(vRay);
      float up = clamp(rd.y, -0.2, 1.0);
      vec3 sky = mix(vec3(0.085, 0.095, 0.115), vec3(0.008, 0.010, 0.016), smoothstep(-0.05, 0.6, up));

      vec3 cell = rd * 170.0, id = floor(cell);
      float pick = hash(id);
      float star = step(0.9945, pick) * smoothstep(0.42, 0.0, length(fract(cell) - 0.5));
      star *= 0.35 + 0.65 * hash(id + 7.0);
      star *= 0.75 + 0.25 * sin(time * (1.0 + pick * 60.0 - 59.0) * 2.0 + pick * 900.0);
      sky += star * 0.9 * smoothstep(0.0, 0.25, up);

      float ang = acos(clamp(dot(rd, moon), -1.0, 1.0));
      // Measured on the picture plane, so the wide lens can't stretch the moon into an egg
      vec3 fwd = -normalize(camWorld[2].xyz);
      float facing = dot(moon, fwd);
      float across = facing > 0.1 ? length(vRay / dot(vRay, fwd) - moon / facing) : 9.0;
      float disc = smoothstep(0.094, 0.090, across);
      float craters = vnoise(rd * 42.0) * 0.6 + vnoise(rd * 95.0) * 0.4;
      vec3 face = vec3(0.92, 0.94, 1.0) * mix(0.62, 1.0, smoothstep(0.3, 0.68, craters));
      sky = mix(sky, face, disc);
      sky += vec3(0.62, 0.68, 0.82) * (exp(-ang * 9.0) * 0.34 + exp(-ang * 2.6) * 0.09);

      // 3x3 average exactly cancels the march's dither pattern
      vec4 c = vec4(0.0);
      for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) c += texture2D(clouds, vUv + vec2(float(x), float(y)) * texel);
      c /= 9.0;
      vec3 o = sky * (1.0 - c.a) + c.rgb;
      o = pow(o, vec3(0.80));
      o += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 200.0;
      gl_FragColor = vec4(o, 1.0);
    }`;

  // ---------- floating island ----------
  // Tileable cracked-rock detail: normal in RG, height in B
  function rockDetail() {
    const S = 512, rnd = seeded(9), h = new Float32Array(S * S);
    // Fractured blocks at two sizes (distance to the nearest cell wall)
    [[9, 0.62], [23, 0.34]].forEach(([n, amount]) => {
      const px = new Float32Array(n * n), py = new Float32Array(n * n), tone = new Float32Array(n * n);
      for (let i = 0; i < n * n; i++) { px[i] = rnd(); py[i] = rnd(); tone[i] = rnd(); }
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
        const u = (x / S) * n, v = (y / S) * n, iu = Math.floor(u), iv = Math.floor(v);
        let a = 9, b = 9, t = 0;
        for (let q = -1; q < 2; q++) for (let p = -1; p < 2; p++) {
          const c = ((iv + q + n) % n) * n + ((iu + p + n) % n);
          const dx = iu + p + px[c] - u, dy = iv + q + py[c] - v, d = dx * dx + dy * dy;
          if (d < a) { b = a; a = d; t = tone[c]; } else if (d < b) b = d;
        }
        const wall = Math.min(1, (Math.sqrt(b) - Math.sqrt(a)) * 4.5);
        h[y * S + x] += amount * (wall * 0.62 + t * 0.38);
      }
    });
    // Grit over the top
    for (let n = 32, amp = 0.2; n <= 256; n *= 2, amp *= 0.62) {
      const grid = new Float32Array(n * n);
      for (let i = 0; i < grid.length; i++) grid[i] = rnd() - 0.5;
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
        const u = (x / S) * n, v = (y / S) * n, iu = Math.floor(u), iv = Math.floor(v), fu = u - iu, fv = v - iv;
        const g = (p, q) => grid[((iv + q) % n) * n + ((iu + p) % n)];
        h[y * S + x] += amp * ((g(0, 0) * (1 - fu) + g(1, 0) * fu) * (1 - fv) + (g(0, 1) * (1 - fu) + g(1, 1) * fu) * fv);
      }
    }
    const data = new Uint8Array(S * S * 4);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const i = y * S + x, at = (p, q) => h[((y + q + S) % S) * S + ((x + p + S) % S)];
      const nx = (at(-1, 0) - at(1, 0)) * 3.2, ny = (at(0, -1) - at(0, 1)) * 3.2, l = Math.hypot(nx, ny, 1);
      data.set([(nx / l) * 127 + 128, (ny / l) * 127 + 128, Math.max(0, Math.min(255, h[i] * 235)), 255], i * 4);
    }
    const t = new THREE.DataTexture(data, S, S, THREE.RGBAFormat);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = 8;
    t.needsUpdate = true;
    return t;
  }

  // Projects the detail from three sides, so cliffs and flats are equally sharp with no stretching
  function rockMaterial() {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.96, metalness: 0 });
    const detail = { value: rockDetail() };
    m.onBeforeCompile = (sh) => {
      sh.uniforms.rockTex = detail;
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vRock; varying vec3 vRockN;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRock = position * length(modelMatrix[0].xyz); vRockN = normal;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>
          varying vec3 vRock; varying vec3 vRockN; uniform sampler2D rockTex; uniform mat3 normalMatrix;
          vec3 rockBump; float rockHigh;
          void rockAt(vec3 p, vec3 w, float weight) {
            vec3 x = texture2D(rockTex, p.zy).rgb, y = texture2D(rockTex, p.xz).rgb, z = texture2D(rockTex, p.xy).rgb;
            vec2 a = x.xy * 2.0 - 1.0, b = y.xy * 2.0 - 1.0, c = z.xy * 2.0 - 1.0;
            rockBump += weight * (vec3(0.0, a.y, a.x) * w.x + vec3(b.x, 0.0, b.y) * w.y + vec3(c.x, c.y, 0.0) * w.z);
            rockHigh += weight * dot(vec3(x.z, y.z, z.z), w);
          }`)
        .replace('#include <map_fragment>', `
          vec3 rockW = pow(abs(normalize(vRockN)), vec3(5.0)); rockW /= rockW.x + rockW.y + rockW.z;
          rockBump = vec3(0.0); rockHigh = 0.0;
          rockAt(vRock * 0.23, rockW, 0.62);
          rockAt(vRock * 0.83 + 0.37, rockW, 0.38);
          diffuseColor.rgb *= mix(0.22, 1.75, smoothstep(0.18, 0.85, rockHigh));`)
        .replace('#include <normal_fragment_maps>', 'normal = normalize(normalMatrix * (normalize(vRockN) + rockBump * 1.5));');
    };
    return m;
  }

  // Shapes an icosphere with `shape(dir) -> Vector3`, then darkens crevices through vertex colours
  function sculpt(detail, shape) {
    const geo = new THREE.IcosahedronGeometry(1, detail);
    const p = geo.attributes.position;
    const n = p.count;
    const uv = new Float32Array(n * 2), col = new Float32Array(n * 3), nor = new Float32Array(n * 3);
    const d = new THREE.Vector3();
    // The icosphere has no shared vertices: gather normals by position for a smooth surface
    const sums = new Map(), keys = new Array(n), made = new Map();
    for (let i = 0; i < n; i++) {
      d.fromBufferAttribute(p, i).normalize();
      keys[i] = `${d.x.toFixed(4)},${d.y.toFixed(4)},${d.z.toFixed(4)}`;
      // Six triangles share each point: shape it once
      let s = made.get(keys[i]);
      if (!s) {
        const r = shape(d);
        s = { v: r.v.clone(), c: r.c };
        made.set(keys[i], s);
      }
      p.setXYZ(i, s.v.x, s.v.y, s.v.z);
      col.fill(s.c, i * 3, i * 3 + 3);
      uv[i * 2] = (s.v.x + s.v.z * 0.7) * 0.55;
      uv[i * 2 + 1] = (s.v.y + s.v.z * 0.4) * 0.55;
    }
    const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
    for (let i = 0; i < n; i += 3) {
      a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2);
      const f = b.sub(a).cross(c.sub(a));
      for (let k = 0; k < 3; k++) {
        const s = sums.get(keys[i + k]);
        if (s) s.add(f); else sums.set(keys[i + k], f.clone());
      }
    }
    for (let i = 0; i < n; i++) {
      const s = d.copy(sums.get(keys[i])).normalize();
      nor.set([s.x, s.y, s.z], i * 3);
    }
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    return geo;
  }

  // Nearest-cell noise: a random level per block, and how close we are to the crack between blocks
  function blocks(x, y, z) {
    const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
    let a = 9, b = 9, level = 0;
    for (let k = -1; k < 2; k++) for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) {
      const cx = ix + i, cy = iy + j, cz = iz + k;
      const r = hash3(cx, cy, cz), s = hash3(cx + 31, cy + 7, cz + 3), t = hash3(cx + 5, cy + 53, cz + 17);
      const d = (cx + r - x) ** 2 + (cy + s - y) ** 2 + (cz + t - z) ** 2;
      if (d < a) { b = a; a = d; level = (r + s + t) % 1; } else if (d < b) b = d;
    }
    return { level, crack: Math.max(0, 1 - (Math.sqrt(b) - Math.sqrt(a)) * 5) };
  }

  const ISLAND = { w: 8.6, d: 5.7 };
  function islandGeometry() {
    const v = new THREE.Vector3();
    return sculpt(104, (d) => {
      const flat = Math.hypot(d.x, d.z) || 1e-6, ux = d.x / flat, uz = d.z / flat;
      const rim = 1 + (noise3(ux * 2.3 + 9, 3, uz * 2.3) - 0.5) * 0.24 + (noise3(ux * 7, 1, uz * 7 + 4) - 0.5) * 0.12;
      if (d.y >= 0) {
        const r = Math.min(1, flat * 1.08), x = ux * r * ISLAND.w * rim, z = uz * r * ISLAND.d * rim;
        const b = blocks(x * 0.95, 0.5, z * 0.95), grit = ridged(x * 1.4, 2, z * 1.4, 4);
        // Level where the cathedral stands and the doors sweep; broken shelves toward the rim
        const wild = Math.max(0, Math.min(1, (r - 0.58) / 0.4));
        const y = -0.11 - Math.pow(r, 7) * 0.4 + (grit - 0.62) * (0.07 + wild * 0.3) + (b.level - 0.6) * 0.42 * wild - b.crack * 0.11 * (0.35 + wild);
        v.set(x, y, z);
        return { v, c: 0.05 + Math.pow(grit, 3) * 0.17 - b.crack * 0.03 };
      }
      const down = -d.y;
      const spike = Math.pow(ridged(d.x * 2.6 + 3, 4, d.z * 2.6 + 8, 4), 2.4);
      const depth = down * (2.4 + spike * 8.5) + down * down * 1.8;
      const x0 = ux * ISLAND.w * rim, z0 = uz * ISLAND.d * rim;
      // Stacked beds of rock: each steps in or out, split into blocks with dark joints
      const bed = depth * 1.15 + noise3(x0 * 0.4, 9, z0 * 0.4) * 1.6, step = Math.floor(bed), part = bed - step;
      const b = blocks(x0 * 0.62, bed * 0.7, z0 * 0.62);
      const ledge = (hash3(step, 4, 2) - 0.5) * 0.09 + Math.pow(part, 6) * 0.05;
      const rock = ridged(x0 * 0.5 + 20, depth * 0.6, z0 * 0.5, 5);
      const k = Math.max(0.02, Math.pow(flat, 0.72) * (1 - down * 0.14) + ledge + (b.level - 0.5) * 0.13 * flat - b.crack * 0.055 + (rock - 0.6) * 0.16);
      v.set(x0 * k, -0.5 - depth, z0 * k);
      return { v, c: Math.max(0.012, 0.03 + Math.pow(rock, 3) * 0.2 + (b.level - 0.5) * 0.035 - b.crack * 0.05) };
    });
  }

  // Everything that sits on top: path, graves, dead grass, scree, and roots hanging from the rim
  function dressIsland(scene, island, rock) {
    const rnd = seeded(88), o = new THREE.Object3D();
    // Coarse height map of the top, so things rest on the ground
    const G = 90, high = new Float32Array(G * G).fill(-9), p = island.geometry.attributes.position;
    const cell = (x, z) => {
      const i = Math.round(((x / 10) + 0.5) * (G - 1)), j = Math.round(((z / 10 / 0.8) + 0.5) * (G - 1));
      return i < 0 || j < 0 || i >= G || j >= G ? -1 : j * G + i;
    };
    const wide = 2; // map spans 20 x 16
    for (let i = 0; i < p.count; i++) {
      if (p.getY(i) < -1.4) continue;
      const c = cell(p.getX(i) / wide, p.getZ(i) / wide);
      if (c >= 0) high[c] = Math.max(high[c], p.getY(i));
    }
    const ground = (x, z) => { const c = cell(x / wide, z / wide); return c < 0 ? -9 : high[c]; };
    const add = (m) => { m.castShadow = m.receiveShadow = true; scene.add(m); return m; };

    // Broken flagstones leading up to the doors
    const slab = (seed) => sculpt(7, (d) => {
      const e = 1 + (noise3(d.x * 1.6 + seed, seed, d.z * 1.6) - 0.5) * 0.55;
      const sq = 1 / Math.pow(Math.pow(Math.abs(d.x), 6) + Math.pow(Math.abs(d.z), 6) + 0.01, 1 / 6), r = Math.min(1.25, sq) * e;
      return { v: new THREE.Vector3(d.x * r, Math.max(-0.12, Math.min(0.05, d.y * 0.3)), d.z * r), c: 0.13 + hash3(seed, 1, d.y > 0 ? 1 : 0) * 0.07 };
    });
    const slabs = [slab(2), slab(5), slab(11), slab(17)];
    for (let row = 0; row < 6; row++) for (let col = 0; col < 5; col++) {
      if (rnd() < 0.1 + row * 0.03) continue;
      const x = -0.2 + (col - 2) * 0.82 + (row % 2 ? 0.2 : -0.2) + (rnd() - 0.5) * 0.12, z = 2.5 + row * 0.5 + (rnd() - 0.5) * 0.08, y = ground(x, z);
      if (y < -0.5) continue;
      const m = add(new THREE.Mesh(slabs[(row * 5 + col) % 4], rock));
      m.position.set(x, Math.min(y, -0.07) + 0.03, z);
      m.scale.set(0.36, 1, 0.225);
      m.rotation.set((rnd() - 0.5) * 0.05, (rnd() - 0.5) * 0.16, (rnd() - 0.5) * 0.05);
    }

    // Leaning gravestones either side, clear of the doors' swing
    const stone = new THREE.MeshStandardMaterial({ color: 0x34322e, roughness: 0.95 });
    const bevel = { depth: 0.11, bevelEnabled: true, bevelThickness: 0.018, bevelSize: 0.018, bevelSegments: 2, curveSegments: 10 };
    const grave = () => {
      const s = new THREE.Shape(), cut = new THREE.Path();
      s.moveTo(-0.24, -0.3); s.lineTo(-0.24, 0.5);
      s.quadraticCurveTo(-0.24, 0.74, 0, 0.92); s.quadraticCurveTo(0.24, 0.74, 0.24, 0.5);
      s.lineTo(0.24, -0.3); s.closePath();
      cut.absarc(0, 0.58, 0.075, 0, Math.PI * 2, true);
      s.holes.push(cut);
      return new THREE.ExtrudeGeometry(s, bevel);
    };
    const cross = () => {
      const a = 0.062, s = new THREE.Shape();
      [[-a * 1.4, -0.3], [-a, 0.56], [-0.27, 0.53], [-0.27, 0.71], [-a, 0.68], [-a * 1.3, 1.0], [a * 1.3, 1.0], [a, 0.68], [0.27, 0.71], [0.27, 0.53], [a, 0.56], [a * 1.4, -0.3]]
        .forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)));
      return new THREE.ExtrudeGeometry(s, bevel);
    };
    const kinds = [grave(), cross()], ring = new THREE.TorusGeometry(0.155, 0.026, 6, 24);
    [[-4.7, 4.0, 0, 0.8], [-5.9, 3.0, 1, 1], [-6.6, 1.9, 0, 0.95], [-7.3, 0.9, 0, 0.7], [4.7, 4.1, 1, 0.85], [5.7, 3.1, 0, 1], [6.5, 2.2, 0, 0.75], [7.1, 1.0, 1, 1]].forEach(([x, z, kind, size]) => {
      const y = ground(x, z);
      if (y < -0.9) return;
      const m = add(new THREE.Mesh(kinds[kind], stone));
      if (kind) { const r = new THREE.Mesh(ring, stone); r.position.set(0, 0.62, 0.055); m.add(r); }
      m.position.set(x, y - 0.02, z);
      m.scale.setScalar(size * 1.5);
      m.rotation.set((rnd() - 0.6) * 0.22, (rnd() - 0.5) * 0.7, (rnd() - 0.5) * 0.36);
    });

    // Scree
    const scree = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), stone, 340);
    let count = 0;
    for (let i = 0; i < 900 && count < 340; i++) {
      const a = rnd() * 6.283, r = 0.35 + Math.sqrt(rnd()) * 0.72, x = Math.cos(a) * r * ISLAND.w, z = Math.sin(a) * r * ISLAND.d, y = ground(x, z);
      if (y < -0.9 || z < 0.5) continue;
      const big = Math.abs(x + 0.2) < 3.5 ? 0.022 : 0.03 + Math.pow(rnd(), 3) * 0.13;
      o.position.set(x, y + big * 0.3, z);
      o.rotation.set(rnd() * 6, rnd() * 6, rnd() * 6);
      o.scale.set(big, big * (0.6 + rnd() * 0.4), big * (0.7 + rnd() * 0.5));
      o.updateMatrix();
      scree.setMatrixAt(count++, o.matrix);
    }
    scree.count = count;
    scree.receiveShadow = true;
    scene.add(scree);

    // Tufts of dead grass: curved tapering blades
    const blade = new THREE.BufferGeometry();
    const pos = [], nor = [];
    for (let s = 0; s < 3; s++) {
      const at = (t) => [0.02 * (1 - t), t, t * t * 0.42];
      const [w0, y0, z0] = at(s / 3), [w1, y1, z1] = at((s + 1) / 3);
      pos.push(-w0, y0, z0, w0, y0, z0, w1, y1, z1, -w0, y0, z0, w1, y1, z1, -w1, y1, z1);
      for (let k = 0; k < 6; k++) nor.push(0, 0.8, 0.6);
    }
    blade.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    blade.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    const grass = new THREE.InstancedMesh(blade, new THREE.MeshStandardMaterial({ color: 0x1f1c15, roughness: 1, side: THREE.DoubleSide }), 2600);
    count = 0;
    for (let i = 0; i < 700 && count < 2580; i++) {
      const a = rnd() * 6.283, r = 0.45 + Math.sqrt(rnd()) * 0.58, x = Math.cos(a) * r * ISLAND.w, z = Math.sin(a) * r * ISLAND.d;
      if (z < 0.8 || (Math.abs(x + 0.2) < 3.5 && z < 5) || noise3(x * 1.1, 6, z * 1.1) < 0.42) continue;
      const n = 6 + Math.floor(rnd() * 9);
      for (let k = 0; k < n && count < 2600; k++) {
        const bx = x + (rnd() - 0.5) * 0.24, bz = z + (rnd() - 0.5) * 0.24, y = ground(bx, bz);
        if (y < -0.9) continue;
        o.position.set(bx, y - 0.03, bz);
        o.rotation.set((rnd() - 0.5) * 0.5, rnd() * 6.283, 0);
        o.scale.set(0.7 + rnd() * 0.6, 0.14 + rnd() * 0.27, 0.3);
        o.updateMatrix();
        grass.setMatrixAt(count++, o.matrix);
      }
    }
    grass.count = count;
    scene.add(grass);

    // Roots trailing over the edge
    const bark = new THREE.MeshStandardMaterial({ color: 0x2b2620, roughness: 1 });
    for (let i = 0; i < 26; i++) {
      const a = 0.12 + (i / 25) * (Math.PI - 0.24) + (rnd() - 0.5) * 0.1, long = 0.7 + Math.pow(rnd(), 1.5) * 2.4;
      const rim = 1 + (noise3(Math.cos(a) * 2.3 + 9, 3, Math.sin(a) * 2.3) - 0.5) * 0.24 + (noise3(Math.cos(a) * 7, 1, Math.sin(a) * 7 + 4) - 0.5) * 0.12;
      const pts = [];
      for (let k = 0; k <= 7; k++) {
        const t = k / 7, r = rim * (0.93 + Math.min(1, t * 4) * 0.075);
        pts.push(new THREE.Vector3(
          Math.cos(a) * r * ISLAND.w + Math.sin(t * 7 + i) * 0.11 * t, -0.22 - Math.pow(t, 1.2) * long, Math.sin(a) * r * ISLAND.d + Math.cos(t * 6 + i * 2) * 0.09 * t
        ));
      }
      const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 26, 0.034, 5, false), q = g.attributes.position;
      // Taper to a thread
      const centre = new THREE.Vector3(), curve = new THREE.CatmullRomCurve3(pts);
      for (let k = 0; k < q.count; k++) {
        const t = Math.floor(k / 6) / 26;
        curve.getPointAt(Math.min(1, t), centre);
        const w = 1 - t * 0.85;
        q.setXYZ(k, centre.x + (q.getX(k) - centre.x) * w, centre.y + (q.getY(k) - centre.y) * w, centre.z + (q.getZ(k) - centre.z) * w);
      }
      scene.add(new THREE.Mesh(g, bark));
    }
  }

  function boulderGeometry(seed) {
    const v = new THREE.Vector3();
    return sculpt(15, (d) => {
      // Flat facets where the block sheared off, roughened by fine cracks
      let cut = 1;
      for (let k = 0; k < 11; k++) {
        const a = hash3(k, seed, 1) * 6.28, y = hash3(k, seed, 2) * 2 - 1, q = Math.sqrt(1 - y * y);
        const facing = d.x * Math.cos(a) * q + d.y * y + d.z * Math.sin(a) * q;
        if (facing > 0.2) cut = Math.min(cut, (0.55 + hash3(k, seed, 3) * 0.3) / facing);
      }
      const crack = ridged(d.x * 3 + seed, d.y * 3, d.z * 3, 5);
      const chip = cut + (crack - 0.6) * 0.2;
      v.set(d.x * chip, d.y * chip * 0.8, d.z * chip);
      return { v, c: 0.02 + Math.pow(crack, 3) * 0.3 };
    });
  }

  function puffTexture() {
    const S = 256, c = document.createElement('canvas');
    c.width = c.height = S;
    const g = c.getContext('2d'), rnd = seeded(31);
    for (let i = 0; i < 70; i++) {
      const a = rnd() * Math.PI * 2, far = Math.pow(rnd(), 0.7) * 74;
      const x = S / 2 + Math.cos(a) * far, y = S / 2 + Math.sin(a) * far * 0.5, r = 16 + rnd() * 34;
      const h = g.createRadialGradient(x, y, 0, x, y, r);
      const v = Math.round(150 + (1 - y / S) * 105);
      h.addColorStop(0, `rgba(${v},${v},${v},0.13)`);
      h.addColorStop(1, `rgba(${v},${v},${v},0)`);
      g.fillStyle = h;
      g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    return new THREE.CanvasTexture(c);
  }

  window.createSky = function ({ scene, camera, renderer }) {
    // --- cloud pass at reduced size, sky + moon at full size behind everything ---
    const target = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false });
    const texel = new THREE.Vector2();
    const shared = {
      camWorld: { value: camera.matrixWorld },
      projInv: { value: camera.projectionMatrixInverse },
      moon: { value: MOON },
      time: { value: 0 }
    };
    const cloudMat = new THREE.ShaderMaterial({
      defines: { STEPS: 88 },
      uniforms: { ...shared, light: { value: CLOUD_LIGHT }, noiseTex: { value: makeNoiseTexture() }, camPos: { value: camera.position } },
      vertexShader: QUAD_VERT, fragmentShader: CLOUD_FRAG, depthTest: false, depthWrite: false
    });
    const quad = new THREE.PlaneGeometry(2, 2);
    const cloudScene = new THREE.Scene();
    const cloudQuad = new THREE.Mesh(quad, cloudMat);
    cloudQuad.frustumCulled = false;
    cloudScene.add(cloudQuad);

    const backdrop = new THREE.Mesh(quad, new THREE.ShaderMaterial({
      uniforms: { ...shared, clouds: { value: target.texture }, texel: { value: texel } },
      vertexShader: QUAD_VERT, fragmentShader: SKY_FRAG, depthTest: false, depthWrite: false
    }));
    backdrop.frustumCulled = false;
    backdrop.renderOrder = -100;
    scene.add(backdrop);

    // Cold rim light from the same moon you can see
    const rim = new THREE.DirectionalLight(0xc4d0e8, 1.1);
    rim.position.copy(MOON).multiplyScalar(30);
    scene.add(rim);

    // --- island and drifting rubble ---
    const rock = rockMaterial();
    const island = new THREE.Mesh(islandGeometry(), rock);
    island.receiveShadow = true;
    scene.add(island);

    const rnd = seeded(5);
    const floaters = [];
    const float = (mesh, lift, tilt) => {
      floaters.push({ mesh, y: mesh.position.y, phase: rnd() * 6.28, speed: 0.35 + rnd() * 0.4, lift, tilt, rx: mesh.rotation.x, rz: mesh.rotation.z });
      scene.add(mesh);
    };
    const boulders = [boulderGeometry(2), boulderGeometry(6), boulderGeometry(13)];
    dressIsland(scene, island, rock);
    for (let i = 0; i < 34; i++) {
      const m = new THREE.Mesh(boulders[i % 3], rock);
      const a = rnd() * Math.PI * 2, r = 8.2 + Math.pow(rnd(), 1.6) * 11;
      const y = -5.5 + rnd() * 9.5;
      // Keep the camera's way to the gate clear
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (z > 3 && Math.abs(x) < 5.5) continue;
      m.position.set(x, y, z);
      m.scale.setScalar(0.12 + Math.pow(rnd(), 2.4) * 1.0);
      m.rotation.set(rnd() * 6, rnd() * 6, rnd() * 6);
      float(m, 0.22, 0.12);
    }

    // --- near wisps curling round the base, for depth in front of the island ---
    const puff = puffTexture();
    const wisps = [];
    for (let i = 0; i < 15; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({
        map: puff, color: 0xaab0bd, transparent: true, opacity: 0.42 + rnd() * 0.3, depthWrite: false, rotation: (rnd() - 0.5) * 0.7
      }));
      const w = 7 + rnd() * 8;
      s.scale.set(w, w * 0.55, 1);
      s.position.set((rnd() - 0.5) * 34, -2.6 - rnd() * 3.6, i % 3 ? -9 + rnd() * 8 : 5.6 + rnd() * 1.5);
      wisps.push({ s, speed: 0.12 + rnd() * 0.2 });
      scene.add(s);
    }

    // --- quality: start decent, step down only if this machine cannot keep up ---
    let quality = 0.62, slow = 0;
    const size = new THREE.Vector2();
    function resize() {
      renderer.getSize(size);
      // Same cloud cost on every screen: never march more than ~320k pixels
      const k = Math.min(quality, quality * Math.sqrt(832000 / (size.x * size.y)));
      target.setSize(Math.max(2, Math.round(size.x * k)), Math.max(2, Math.round(size.y * k)));
      texel.set(1 / target.width, 1 / target.height);
    }
    resize();

    return {
      resize,
      rockMaterial: rock,
      boulders,
      update(dt) {
        if (!reduceMotion) {
          shared.time.value += dt;
          const t = shared.time.value;
          floaters.forEach((f) => {
            const k = t * f.speed + f.phase;
            f.mesh.position.y = f.y + Math.sin(k) * f.lift;
            f.mesh.rotation.x = f.rx + Math.sin(k * 0.7) * f.tilt;
            f.mesh.rotation.z = f.rz + Math.cos(k * 0.6) * f.tilt;
          });
          wisps.forEach((w) => {
            w.s.position.x += w.speed * dt;
            if (w.s.position.x > 17) w.s.position.x = -17;
          });
        }

        // 24-45 ms frames mean a struggling GPU; far longer ones mean a hidden tab, so ignore those
        if (dt > 0.024 && dt < 0.12) slow++; else if (slow > 0) slow -= 0.5;
        if (slow > 45 && quality > 0.22) {
          quality *= 0.72;
          slow = 0;
          resize();
        }

        // Drawn every frame: skipping some would make long and short frames alternate
        camera.updateMatrixWorld();
        renderer.setRenderTarget(target);
        renderer.render(cloudScene, camera);
        renderer.setRenderTarget(null);
      }
    };
  };
})();
