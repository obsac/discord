/* Gothic double door: oak planks, wrought-iron hinges, and carved blind arcading with light behind it */
(function () {
  'use strict';

  // One leaf, hinge at x = 0, meeting edge at x = W
  const W = 1.64, SIDE = 4.75, PEAK = 6.35;
  const OPEN = 1.68; // stops just short of the facade's column bases

  function seeded(seed) {
    let s = seed;
    return () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  // Height of the pointed arch above x (same curve the chapel's archway was fitted to)
  function archY(x) {
    let lo = 0, hi = 1;
    for (let i = 0; i < 22; i++) {
      const t = (lo + hi) / 2, u = 1 - t;
      if (3 * u * u * t * W * 0.35 + 3 * u * t * t * W * 0.62 + t * t * t * W < x) lo = t; else hi = t;
    }
    const t = lo, u = 1 - t;
    return u * u * u * SIDE + 3 * u * u * t * (SIDE + 0.65) + 3 * u * t * t * (PEAK - 0.55) + t * t * t * PEAK;
  }

  // Outline from x0 to x1, standing on y0, following the arch `drop` below it
  function archShape(x0, x1, y0, drop, steps) {
    const pts = [new THREE.Vector2(x0, y0), new THREE.Vector2(x1, y0)];
    for (let i = 0; i <= steps; i++) {
      const x = x1 + (x0 - x1) * (i / steps);
      pts.push(new THREE.Vector2(x, archY(Math.max(0, Math.min(W, x))) - drop));
    }
    return pts;
  }

  // ---------- textures ----------
  function woodTextures() {
    const w = 512, h = 1024, rnd = seeded(21);
    const make = () => {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      return c;
    };
    const colour = make(), height = make();
    const c = colour.getContext('2d'), b = height.getContext('2d');
    c.fillStyle = '#6b5a48';
    c.fillRect(0, 0, w, h);
    b.fillStyle = '#909090';
    b.fillRect(0, 0, w, h);

    const knots = [];
    for (let i = 0; i < 7; i++) knots.push([rnd() * w, rnd() * h, 9 + rnd() * 15]);
    // Grain lines that bend around the knots
    for (let i = 0; i < 420; i++) {
      const x0 = rnd() * w, dark = rnd() < 0.62, wob = rnd() * 6.28, width = 0.6 + rnd() * 2;
      const alpha = 0.1 + rnd() * 0.3;
      [c, b].forEach((g) => {
        g.beginPath();
        for (let y = 0; y <= h; y += 16) {
          let x = x0 + Math.sin((y / h) * 6.283 + wob) * 7;
          knots.forEach(([kx, ky, kr]) => {
            const dx = x - kx, dy = (y - ky) * 0.42;
            x += Math.sign(dx || 1) * kr * 1.25 * Math.exp(-(dx * dx + dy * dy) / (kr * kr * 2.4));
          });
          if (y) g.lineTo(x, y); else g.moveTo(x, y);
        }
        g.lineWidth = width;
        g.strokeStyle = dark ? `rgba(22,15,10,${alpha})` : `rgba(196,176,150,${alpha * 0.55})`;
        g.stroke();
      });
    }
    knots.forEach(([x, y, r]) => {
      [c, b].forEach((g) => {
        for (let k = 4; k > 0; k--) {
          g.beginPath();
          g.ellipse(x, y, (r * k) / 5, (r * k) / 3, 0, 0, 6.3);
          g.fillStyle = `rgba(20,13,8,${0.2 + (4 - k) * 0.1})`;
          g.fill();
        }
      });
    });
    // Splits
    for (let i = 0; i < 16; i++) {
      const x = rnd() * w, y = rnd() * h, l = 60 + rnd() * 240;
      [c, b].forEach((g) => {
        g.beginPath();
        g.moveTo(x, y);
        g.quadraticCurveTo(x + (rnd() - 0.5) * 8, y + l / 2, x + (rnd() - 0.5) * 6, y + l);
        g.lineWidth = 1.6;
        g.strokeStyle = 'rgba(5,3,2,0.85)';
        g.stroke();
      });
    }
    return [colour, height].map((canvas, i) => {
      const t = new THREE.CanvasTexture(canvas);
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = 8;
      if (!i) t.encoding = THREE.sRGBEncoding;
      return t;
    });
  }

  function ironTexture() {
    const S = 256, c = document.createElement('canvas'), rnd = seeded(4);
    c.width = c.height = S;
    const g = c.getContext('2d');
    g.fillStyle = '#8c8c8c';
    g.fillRect(0, 0, S, S);
    // Hammer marks and pitting
    for (let i = 0; i < 520; i++) {
      const x = rnd() * S, y = rnd() * S, r = 3 + rnd() * 11;
      const h = g.createRadialGradient(x, y, 0, x, y, r), v = rnd() < 0.5 ? 60 : 190;
      h.addColorStop(0, `rgba(${v},${v},${v},0.28)`);
      h.addColorStop(1, `rgba(${v},${v},${v},0)`);
      g.fillStyle = h;
      g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  }

  function glowTexture() {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d'), h = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    h.addColorStop(0, 'rgba(255,255,255,1)');
    h.addColorStop(0.25, 'rgba(255,255,255,0.45)');
    h.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = h;
    g.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  }

  // ---------- geometry ----------
  // Collects parts and merges them, so a whole leaf draws in a handful of calls
  function bucket() {
    const pos = [], nor = [], uv = [];
    return {
      add(geo, matrix) {
        const g = geo.index ? geo.toNonIndexed() : geo;
        if (matrix) g.applyMatrix4(matrix);
        const p = g.attributes.position.array, n = g.attributes.normal.array, u = g.attributes.uv.array;
        for (let i = 0; i < p.length; i++) { pos.push(p[i]); nor.push(n[i]); }
        for (let i = 0; i < u.length; i++) uv.push(u[i]);
      },
      mesh(mat) {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
        g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
        const m = new THREE.Mesh(g, mat);
        m.castShadow = m.receiveShadow = true;
        return m;
      }
    };
  }
  const at = (x, y, z, rz = 0) => new THREE.Matrix4().makeRotationZ(rz).setPosition(x, y, z);

  function extrude(points, depth, bevel, holes) {
    const s = new THREE.Shape(points);
    if (holes) holes.forEach((h) => s.holes.push(new THREE.Path(h)));
    return new THREE.ExtrudeGeometry(s, {
      depth, curveSegments: 10, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 2
    });
  }
  const tube = (pts, r, seg) => new THREE.TubeGeometry(
    new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => new THREE.Vector3(x, y, z || 0))), seg || pts.length * 5, r, 7, false
  );
  function scroll(x, y, r, dir, turns) {
    const pts = [], n = 20;
    for (let i = 0; i <= n; i++) {
      const t = i / n, a = t * turns * Math.PI * 2, k = r * (1 - t * 0.82);
      pts.push([x + Math.sin(a) * k + (r - k) * 0.25, y + dir * (r - Math.cos(a) * k)]);
    }
    return pts;
  }

  function buildLeaf(mats, rnd) {
    const leaf = new THREE.Group();
    const wood = bucket(), iron = bucket(), trim = bucket();

    // Planks: each its own board, cut to the arch, with its own piece of grain
    const count = 7, x0 = 0.03, pw = (W - 0.05) / count;
    for (let i = 0; i < count; i++) {
      const a = x0 + i * pw + 0.007, b = x0 + (i + 1) * pw - 0.007;
      const g = extrude(archShape(a, b, 0.02, 0.06, 5), 0.1 + rnd() * 0.02, 0.012);
      const p = g.attributes.position, u = g.attributes.uv, du = rnd(), dv = rnd();
      for (let k = 0; k < p.count; k++) u.setXY(k, ((p.getX(k) - a + p.getZ(k)) / pw) * 0.36 + du, p.getY(k) / 3.4 + dv);
      wood.add(g, at(0, 0, -0.06));
    }

    // Heavy timber surround, both faces, moulded in two steps
    [[0.15, 0.2], [0.085, 0.25]].forEach(([inset, depth]) => {
      const outer = archShape(0, W, 0, 0, 20);
      const inner = archShape(inset, W - inset * 0.72, inset * 1.5, inset * 1.5, 20).reverse();
      const g = extrude(outer, depth, 0.014, [inner]);
      const p = g.attributes.position, u = g.attributes.uv;
      // Adding depth to u wraps the grain round the edges instead of smearing it
      for (let k = 0; k < p.count; k++) u.setXY(k, (p.getX(k) + p.getZ(k)) * 0.9, p.getY(k) / 3.4);
      wood.add(g, at(0, 0, -depth / 2));
    });

    // Back: ledges and a brace, which show once the leaf swings outward
    [[0.85], [2.5]].forEach(([y]) => wood.add(new THREE.BoxGeometry(W - 0.3, 0.26, 0.07), at(W / 2, y, -0.1)));
    wood.add(new THREE.BoxGeometry(0.2, 1.95, 0.06), at(W / 2, 1.68, -0.1, -0.62));

    // Strap hinges with a spear tip and curling side shoots
    [0.62, 1.5, 2.72].forEach((y, row) => {
      const L = row === 1 ? 1.12 : 1.36, z = 0.075;
      const strap = [
        [0, -0.085], [0.35, -0.07], [L - 0.34, -0.042], [L - 0.24, -0.085], [L - 0.13, -0.05], [L, 0],
        [L - 0.13, 0.05], [L - 0.24, 0.085], [L - 0.34, 0.042], [0.35, 0.07], [0, 0.085]
      ].map(([x, yy]) => new THREE.Vector2(x, yy));
      iron.add(extrude(strap, 0.07, 0.009), at(0.02, y, z)); // thick enough to clear the surround
      iron.add(new THREE.CylinderGeometry(0.06, 0.06, 0.26, 12), at(0, y, 0.09));
      [1, -1].forEach((dir) => {
        iron.add(tube(scroll(0.42, y + dir * 0.05, 0.15, dir, 1.35), 0.017, 40), at(0, 0, z + 0.02));
        if (L > 1.2) iron.add(tube(scroll(0.74, y + dir * 0.035, 0.105, dir, 1.35), 0.014, 36), at(0, 0, z + 0.02));
      });
      for (let x = 0.12; x < L - 0.3; x += 0.2) {
        iron.add(new THREE.SphereGeometry(0.026, 8, 6), at(x, y, z + 0.08));
      }
    });

    // Rows of pyramid nails
    [1.06, 2.12].forEach((y) => {
      for (let i = 0; i < count; i++) {
        const x = x0 + (i + 0.5) * pw;
        if (x < 0.2 || x > W - 0.16) continue;
        const nail = new THREE.ConeGeometry(0.043, 0.05, 4);
        nail.rotateX(Math.PI / 2);
        iron.add(nail, at(x, y, 0.09, Math.PI / 4));
      }
    });

    // Riveted kick plate
    iron.add(new THREE.BoxGeometry(W - 0.32, 0.2, 0.025), at(W / 2 + 0.01, 0.33, 0.08));
    for (let x = 0.26; x < W - 0.2; x += 0.19) iron.add(new THREE.SphereGeometry(0.022, 8, 6), at(x, 0.33, 0.095));

    // Carved arcading: a frieze of quatrefoils, then narrow pointed arches that climb with the door
    const n = 4, ax0 = 0.2, aw = (W - 0.13 - ax0) / n, foot = 3.46;
    const lancet = (l, r, b, sp, pk) => {
      const m = (l + r) / 2, q = (r - l) / 2, pts = [[l, b]];
      const bez = (a, b1, c1, d) => {
        for (let i = 0; i <= 8; i++) {
          const t = i / 8, u = 1 - t;
          pts.push([0, 1].map((k) => u * u * u * a[k] + 3 * u * u * t * b1[k] + 3 * u * t * t * c1[k] + t * t * t * d[k]));
        }
      };
      bez([l, sp], [l, sp + (pk - sp) * 0.5], [m - q * 0.4, pk - (pk - sp) * 0.25], [m, pk]);
      bez([m, pk], [m + q * 0.4, pk - (pk - sp) * 0.25], [r, sp + (pk - sp) * 0.5], [r, sp]);
      pts.push([r, b]);
      return pts;
    };
    const run = (pts, r, z, seg = 3) => {
      const path = new THREE.CurvePath();
      for (let i = 1; i < pts.length; i++) {
        if (Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]) < 1e-4) continue;
        path.add(new THREE.LineCurve3(new THREE.Vector3(...pts[i - 1], 0), new THREE.Vector3(...pts[i], 0)));
      }
      trim.add(new THREE.TubeGeometry(path, pts.length * seg, r, 6, false), at(0, 0, z));
    };
    const shapeOf = (pts) => new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
    const recess = bucket();
    const slits = bucket();
    [1, -1].forEach((face) => {
      const z = 0.092 * face, turn = face > 0 ? null : new THREE.Matrix4().makeRotationY(Math.PI);
      const flat = (geo, depth) => {
        // Turn flat pieces to face outward on the back of the door too
        if (turn) geo.applyMatrix4(new THREE.Matrix4().makeScale(-1, 1, 1)).applyMatrix4(turn);
        return geo.translate(0, 0, depth * face);
      };

      // Frieze between two mouldings
      [3.1, 3.38].forEach((y) => trim.add(new THREE.BoxGeometry(W - 0.3, 0.035, 0.06), at(W / 2 + 0.02, y, z)));
      recess.add(flat(new THREE.PlaneGeometry(W - 0.3, 0.25).translate(W / 2 + 0.02, 3.24, 0), 0.078));
      for (let i = 0; i < 6; i++) {
        const x = 0.29 + i * 0.216, y = 3.24;
        trim.add(new THREE.TorusGeometry(0.094, 0.012, 6, 22), at(x, y, z));
        for (let k = 0; k < 4; k++) {
          const a = (k * Math.PI) / 2;
          trim.add(new THREE.TorusGeometry(0.036, 0.01, 5, 14), at(x + Math.cos(a) * 0.042, y + Math.sin(a) * 0.042, z));
        }
        trim.add(new THREE.OctahedronGeometry(0.02), at(x, y, z));
      }

      for (let i = 0; i < n; i++) {
        const l = ax0 + i * aw, r = l + aw, m = (l + r) / 2, q = aw / 2;
        const pk = Math.min(archY(l), archY(r)) - 0.36, sp = pk - 0.46;
        const inner = lancet(l + 0.045, r - 0.045, foot, sp, pk - 0.08);
        recess.add(flat(new THREE.ShapeGeometry(shapeOf(inner)), 0.078));
        run(lancet(l + 0.012, r - 0.012, foot, sp, pk), 0.022, z);
        run(inner, 0.011, z);

        // Two lesser arches beneath a trefoil
        const low = sp - 0.05;
        run(lancet(l + 0.055, m, foot, low - 0.12, low + 0.12), 0.011, z, 2);
        run(lancet(m, r - 0.055, foot, low - 0.12, low + 0.12), 0.011, z, 2);
        for (let k = 0; k < 3; k++) {
          const a = Math.PI / 2 + (k * Math.PI * 2) / 3;
          trim.add(new THREE.TorusGeometry(0.038, 0.009, 5, 14), at(m + Math.cos(a) * 0.04, sp + 0.17 + Math.sin(a) * 0.04, z));
        }

        // Slits where the light inside shows through
        [m - q * 0.42, m + q * 0.42].forEach((x) => {
          slits.add(flat(new THREE.ShapeGeometry(shapeOf(lancet(x - 0.015, x + 0.015, foot + 0.12, low - 0.2, low - 0.07))), 0.081));
        });

        // Crockets up the arch and a finial at its tip
        const crown = lancet(l + 0.012, r - 0.012, foot, sp, pk);
        [4, 6, 8, 12, 14, 16].forEach((k) => {
          const [x, y] = crown[k], side = x < m ? 1 : -1;
          trim.add(new THREE.ConeGeometry(0.018, 0.06, 5), at(x - side * 0.016, y + 0.024, z + 0.012 * face, side * 0.75));
        });
        trim.add(new THREE.ConeGeometry(0.02, 0.15, 6), at(m, pk + 0.08, z));
        trim.add(new THREE.SphereGeometry(0.024, 8, 6), at(m, pk + 0.03, z));
        [-1, 1].forEach((d) => trim.add(new THREE.SphereGeometry(0.017, 7, 5), at(m + d * 0.032, pk + 0.055, z)));

        // Colonnettes with a base and a capital
        [l, r].forEach((x, k) => {
          if (k && i < n - 1) return;
          const tall = sp - foot;
          trim.add(new THREE.CylinderGeometry(0.02, 0.022, tall, 8), at(x, foot + tall / 2, z + 0.012 * face));
          trim.add(new THREE.CylinderGeometry(0.034, 0.042, 0.06, 8), at(x, foot + 0.03, z + 0.012 * face));
          trim.add(new THREE.CylinderGeometry(0.042, 0.022, 0.07, 8), at(x, sp, z + 0.012 * face));
        });
      }
    });
    const slitMesh = slits.mesh(mats.glass);
    slitMesh.castShadow = false;
    leaf.add(recess.mesh(mats.recess), slitMesh);

    // Studded iron strip closing the seam
    [0.135, -0.135].forEach((z) => {
      iron.add(new THREE.BoxGeometry(0.07, PEAK - 0.5, 0.03), at(W - 0.045, (PEAK - 0.5) / 2 + 0.05, z));
      for (let y = 0.25; y < PEAK - 0.6; y += 0.24) iron.add(new THREE.SphereGeometry(0.02, 8, 6), at(W - 0.045, y, z * 1.13));
    });

    // Ring handle on a rosette; the ring is separate so it can knock
    const hx = W - 0.36, hy = 1.86;
    const plate = new THREE.CylinderGeometry(0.13, 0.15, 0.04, 8);
    plate.rotateX(Math.PI / 2);
    iron.add(plate, at(hx, hy, 0.085));
    iron.add(new THREE.SphereGeometry(0.055, 12, 10), at(hx, hy, 0.12));
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.022, 10, 32).translate(0, -0.15, 0), mats.iron);
    ring.position.set(hx, hy, 0.16);
    ring.castShadow = true;
    leaf.add(ring);

    leaf.add(wood.mesh(mats.wood), iron.mesh(mats.iron), trim.mesh(mats.trim));
    leaf.userData.ring = ring;
    return leaf;
  }

  // ---------- rubble in the doorway ----------
  // The chapel model has rubble fused across the threshold. Drop the part the doors swing through
  // (in world space, only up to knee height) so nothing pokes through the wood.
  function clearSweep(root, config) {
    const s = config.s, reach = W * s + 0.2, front = config.z - 0.75;
    const hinges = [config.x - 1.65 * s, config.x + 1.65 * s];
    const v = new THREE.Vector3(), box = new THREE.Box3();
    root.updateMatrixWorld(true);
    root.traverse((o) => {
      if (!o.isMesh || !o.geometry.index) return;
      box.setFromObject(o);
      if (box.max.z < front || box.min.y > 1.7) return;
      const pos = o.geometry.attributes.position, index = o.geometry.index, n = pos.count;
      const inside = new Uint8Array(n);
      for (let i = 0; i < n; i++) {
        v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld);
        if (v.y < 0.03 || v.y > 1.7 || v.z < front) continue;
        // Everything loose well in front of the facade goes, so no block is left sliced in half
        if (v.z > config.z + 1 && v.y < 1.3 && Math.abs(v.x - config.x) < 3.7) { inside[i] = 1; continue; }
        if (v.x < hinges[0] + 0.12 || v.x > hinges[1] - 0.12) continue;
        const dz = Math.max(0, v.z - config.z);
        if (Math.hypot(v.x - hinges[0], dz) < reach || Math.hypot(v.x - hinges[1], dz) < reach) inside[i] = 1;
      }
      const a = index.array;
      for (let i = 0; i < a.length; i += 3) {
        if (inside[a[i]] || inside[a[i + 1]] || inside[a[i + 2]]) a[i + 1] = a[i + 2] = a[i];
      }
      index.needsUpdate = true;
    });
  }

  // ---------- public ----------
  window.createGate = function (config) {
    const [woodMap, woodBump] = woodTextures();
    const mats = {
      wood: new THREE.MeshStandardMaterial({ map: woodMap, bumpMap: woodBump, bumpScale: 0.03, roughness: 0.86, metalness: 0.02 }),
      iron: new THREE.MeshStandardMaterial({ color: 0x34353a, bumpMap: ironTexture(), bumpScale: 0.012, roughness: 0.46, metalness: 0.55 }),
      trim: new THREE.MeshStandardMaterial({ color: 0x2c251d, roughness: 0.82, metalness: 0.02 }),
      recess: new THREE.MeshStandardMaterial({ color: 0x0d0b09, roughness: 1, side: THREE.DoubleSide }),
      glass: new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide })
    };
    const REST = 0.12;
    mats.glass.color.setScalar(REST);

    const group = new THREE.Group();
    group.position.set(config.x, config.y, config.z);
    group.scale.setScalar(config.s);

    const left = new THREE.Group(), right = new THREE.Group();
    left.position.x = -1.65;
    right.position.x = 1.65;
    const a = buildLeaf(mats, seeded(1)), b = buildLeaf(mats, seeded(2));
    b.scale.x = -1;
    left.add(a);
    right.add(b);
    group.add(left, right);

    // Light waiting behind the doors
    const beam = new THREE.PointLight(0xf4f1ea, 0, 16, 1.6);
    beam.position.set(0, 2.3, -0.7);
    group.add(beam);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTexture(), blending: THREE.AdditiveBlending, transparent: true, opacity: 0, depthWrite: false
    }));
    glow.position.set(0, 2.6, -0.6);
    glow.scale.set(5, 8, 1);
    group.add(glow);

    const rings = [a.userData.ring, b.userData.ring];
    let run = null;
    let hover = null;

    // Loose rocks before the doors. Each sits at (radius, angle) from its hinge; a leaf that reaches
    // it carries it round, and it stays where it was left.
    const rocks = [];
    function addRocks(geos, material, scene) {
      const rnd = seeded(44), s = config.s;
      const spot = (side, r, ang) => [
        config.x + side * (1.65 * s - Math.cos(ang) * r), config.z + Math.sin(ang) * r
      ];
      const make = (size, i) => {
        const m = new THREE.Mesh(geos[i % geos.length], material);
        m.scale.set(size, size * 0.8, size);
        m.rotation.set((rnd() - 0.5) * 0.5, rnd() * 6, (rnd() - 0.5) * 0.5);
        m.castShadow = m.receiveShadow = true;
        scene.add(m);
        return m;
      };
      [-1, 1].forEach((side) => {
        for (let i = 0; i < 8; i++) {
          const size = 0.13 + rnd() * 0.24, r = 0.75 + (i / 7) * 1.75;
          rocks.push({ m: make(size, i), side, r, size, ang: 0.32 + rnd() * 0.75, roll: 0 });
        }
      });
      rocks.forEach((k) => { k.place = () => { const [x, z] = spot(k.side, k.r, k.ang); k.m.position.set(x, k.size * 0.42, z); }; k.place(); });
      // A low row behind the threshold hides where the fused rubble was cut
      for (let i = 0; i < 15; i++) {
        const size = 0.26 + rnd() * 0.22;
        make(size, i).position.set(config.x - 2.75 + (i / 14) * 5.5, size * 0.3, config.z - 0.62 - rnd() * 0.4);
      }
    }
    // The whole doorway is pressable
    const hitbox = new THREE.Mesh(new THREE.PlaneGeometry(3.4, PEAK), new THREE.MeshBasicMaterial({ visible: false }));
    hitbox.position.set(0, PEAK / 2, 0.3);
    group.add(hitbox);
    return {
      group,
      hitbox,
      addRocks,
      clearSweep: (root) => clearSweep(root, config),
      update() {
        rocks.forEach((k) => {
          const leaf = Math.abs((k.side < 0 ? left : right).rotation.y);
          const pushed = leaf + Math.asin(Math.min(0.9, (k.size * 0.8 + 0.27) / k.r));
          if (leaf < 0.02 || pushed <= k.ang) return;
          k.m.rotation.y += (pushed - k.ang) * k.side * 1.6;
          k.m.rotation.x += (pushed - k.ang) * 0.9;
          k.ang = pushed;
          k.place();
        });
      },
      // Under the cursor the slits of light warm up and the rings lift a little
      setHover(on) {
        if (hover) hover.kill();
        const v = on ? 0.55 : REST;
        hover = gsap.timeline()
          .to(mats.glass.color, { r: v, g: v, b: v, duration: 0.4 }, 0)
          .to(rings.map((r) => r.rotation), { x: on ? -0.3 : 0, duration: 0.35, ease: 'power2.out' }, 0);
      },
      // Seconds during which shadows need refreshing
      swing: 4.2,
      setOpen(open, delay = 0) {
        if (run) run.kill();
        if (hover) hover.kill();
        run = gsap.timeline({ delay });
        if (!open) {
          run.to(left.rotation, { y: 0, duration: 2, ease: 'power2.inOut' }, 0)
            .to(right.rotation, { y: 0, duration: 2, ease: 'power2.inOut' }, 0)
            .to(beam, { intensity: 0, duration: 1.4 }, 0)
            .to(glow.material, { opacity: 0, duration: 1 }, 0)
            .to(mats.glass.color, { r: REST, g: REST, b: REST, duration: 1.2 }, 0.8);
          return;
        }
        // Rings lift and knock, the light flares, the doors give a little, then swing wide
        run.to(rings.map((r) => r.rotation), { x: -0.75, duration: 0.24, ease: 'power2.out' }, 0)
          .to(rings.map((r) => r.rotation), { x: 0, duration: 0.42, ease: 'bounce.out' }, 0.24)
          .to(mats.glass.color, { r: 1.5, g: 1.5, b: 1.5, duration: 0.7, ease: 'power2.in' }, 0.15)
          .to(beam, { intensity: 2.6, duration: 0.9, ease: 'power2.in' }, 0.35)
          .to(glow.material, { opacity: 0.6, duration: 0.8, ease: 'power2.in' }, 0.5)
          .to(left.rotation, { y: -0.07, duration: 0.3, ease: 'power3.out' }, 0.5)
          .to(right.rotation, { y: 0.07, duration: 0.3, ease: 'power3.out' }, 0.5)
          .to(left.rotation, { y: -OPEN, duration: 2.5, ease: 'power2.inOut' }, 0.85)
          .to(right.rotation, { y: OPEN, duration: 2.6, ease: 'power2.inOut' }, 0.9)
          .to(glow.material, { opacity: 0, duration: 1.3 }, 1.7)
          .to(beam, { intensity: 0.5, duration: 1.8 }, 2);
      }
    };
  };
})();
