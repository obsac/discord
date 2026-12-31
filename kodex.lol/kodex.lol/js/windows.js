/* Rebuilds the chapel's back wall: the one big window becomes two, copied from the window on the right.
   All in memory, after the model has been scaled and placed; the model file itself is untouched. */
(function () {
  'use strict';

  const SILL = 3.27;              // everything below (the ledge) stays
  const THIN = 0.8, SHORT = 0.9;  // the copies are a little smaller than the original
  const MID = -0.12, APART = 1.85;
  const FRONT = -3.85, BACK = -4.55; // faces of the back wall

  // Pointed arch as a convex, counter-clockwise outline
  function arch(cx, half, y0, spring, apex) {
    const rise = apex - spring, R = (rise * rise + half * half) / (2 * half), c = R - half, N = 12;
    const pts = [[cx - half, y0], [cx + half, y0]];
    for (let i = 0; i <= N; i++) {
      const y = (rise * i) / N;
      pts.push([cx + Math.max(0, Math.sqrt(R * R - y * y) - c), spring + y]);
    }
    for (let i = N - 1; i >= 0; i--) {
      const y = (rise * i) / N;
      pts.push([cx - Math.sqrt(R * R - y * y) + c, spring + y]);
    }
    return pts;
  }
  const OLD = arch(MID, 2.6, SILL, 6.5, 10.38);
  const SRC_MID = -0.53;
  const SOURCE = arch(SRC_MID, 2.12, SILL, 6.4, 9.8); // in (z, y) on the right wall
  const lift = (y) => SILL + (y - SILL) * SHORT;
  const sides = [-1, 1].map((s) => ({ s, x: MID + s * APART }));
  const NEW = sides.map(({ x }) => arch(x, 2.12 * THIN * 0.99, SILL, lift(6.4), lift(9.77)));

  // Cuts a polygon in two along the line a-b. Vertices are flat arrays, interpolated whole
  function split(poly, a, b, u) {
    const inside = [], outside = [], ex = b[0] - a[0], ey = b[1] - a[1];
    const side = poly.map((v) => ex * (v[1] - a[1]) - ey * (v[u] - a[0]));
    for (let i = 0; i < poly.length; i++) {
      const j = (i + 1) % poly.length, p = poly[i], q = poly[j], d = side[i], e = side[j];
      (d >= 0 ? inside : outside).push(p);
      if ((d >= 0) !== (e >= 0)) {
        const t = d / (d - e), m = p.map((v, k) => v + (q[k] - v) * t);
        inside.push(m);
        outside.push(m);
      }
    }
    return [inside.length > 2 ? inside : null, outside.length > 2 ? outside : null];
  }
  // The part of a polygon inside a convex outline, and the pieces left over
  function carve(poly, outline, u = 0) {
    const rest = [];
    let cur = poly;
    for (let i = 0; i < outline.length && cur; i++) {
      const [inside, outside] = split(cur, outline[i], outline[(i + 1) % outline.length], u);
      if (outside) rest.push(outside);
      cur = inside;
    }
    return { inside: cur, rest };
  }
  const without = (polys, outline) => {
    const out = [];
    polys.forEach((p) => { const c = carve(p, outline); if (c.inside) out.push(...c.rest); else out.push(p); });
    return out;
  };

  // Vertices: position 3, normal 3, uv 2, tangent 4
  function toGeometry(polys, tangents) {
    const p = [], n = [], u = [], t = [];
    polys.forEach((poly) => {
      for (let i = 1; i < poly.length - 1; i++) {
        [poly[0], poly[i], poly[i + 1]].forEach((v) => {
          p.push(v[0], v[1], v[2]);
          n.push(v[3], v[4], v[5]);
          u.push(v[6], v[7]);
          if (tangents) t.push(v[8], v[9], v[10], Math.sign(v[11]) || 1);
        });
      }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2));
    if (tangents) g.setAttribute('tangent', new THREE.Float32BufferAttribute(t, 4));
    return g;
  }

  // Reads a mesh's vertices in world space (the model stores them as packed integers)
  function reader(o) {
    const { position, normal, uv, tangent } = o.geometry.attributes, v = new THREE.Vector3();
    const turn = new THREE.Matrix3().getNormalMatrix(o.matrixWorld);
    const scale = (a) => {
      if (!a || !a.normalized) return 1;
      const A = (a.array || a.data.array).constructor;
      return { Int8Array: 1 / 127, Uint8Array: 1 / 255, Int16Array: 1 / 32767, Uint16Array: 1 / 65535 }[A.name] || 1;
    };
    const kp = scale(position), kn = scale(normal), ku = scale(uv), kt = scale(tangent);
    return (i) => {
      const out = [];
      v.set(position.getX(i) * kp, position.getY(i) * kp, position.getZ(i) * kp).applyMatrix4(o.matrixWorld);
      out.push(v.x, v.y, v.z);
      v.set(normal.getX(i) * kn, normal.getY(i) * kn, normal.getZ(i) * kn).applyMatrix3(turn).normalize();
      out.push(v.x, v.y, v.z, uv.getX(i) * ku, uv.getY(i) * ku);
      if (tangent) {
        v.set(tangent.getX(i) * kt, tangent.getY(i) * kt, tangent.getZ(i) * kt).transformDirection(o.matrixWorld);
        out.push(v.x, v.y, v.z, tangent.getW(i) * kt);
      } else out.push(1, 0, 0, 1);
      return out;
    };
  }

  // Photographs a plain stretch of the right wall, to face the gap with the same stone
  const PLAIN = { z0: -3.5, z1: -2.75, y0: 3.32, y1: 7.8 };
  function plainStone(meshes, renderer) {
    const target = new THREE.WebGLRenderTarget(256, 1024, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    target.texture.encoding = THREE.sRGBEncoding;
    target.texture.wrapS = target.texture.wrapT = THREE.MirroredRepeatWrapping;
    const scene = new THREE.Scene(), made = [];
    meshes.forEach((o) => {
      const mat = new THREE.MeshBasicMaterial({ map: o.material.map, color: o.material.color, side: THREE.DoubleSide, toneMapped: false });
      const m = new THREE.Mesh(o.geometry, mat);
      m.matrixAutoUpdate = false;
      m.matrix.copy(o.matrixWorld);
      made.push(mat);
      scene.add(m);
    });
    const w = (PLAIN.z1 - PLAIN.z0) / 2, h = (PLAIN.y1 - PLAIN.y0) / 2;
    const cam = new THREE.OrthographicCamera(-w, w, h, -h, 0, 1);
    cam.position.set(3.5, PLAIN.y0 + h, PLAIN.z0 + w);
    cam.lookAt(5, PLAIN.y0 + h, PLAIN.z0 + w);
    renderer.setRenderTarget(target);
    renderer.render(scene, cam);
    renderer.setRenderTarget(null);
    made.forEach((m) => m.dispose());
    return target.texture;
  }

  // Returns the new meshes, already in world space
  window.splitBackWindow = function (root, renderer) {
    root.updateMatrixWorld(true);
    const box = new THREE.Box3(), back = [], right = [];
    root.traverse((o) => {
      if (!o.isMesh || !o.geometry.index) return;
      box.setFromObject(o);
      if (box.min.z < -3.5 && box.max.y > SILL) back.push(o);
      if (box.max.x > 3.5 && box.max.y > SILL) right.push(o);
    });
    if (!back.length || !right.length) return [];
    const stone = plainStone(right, renderer);
    const polys = [], solid = right[0].material;

    // The two copies: the right-hand window, turned to face the room; the second one mirrored
    right.forEach((o) => {
      const read = reader(o), a = o.geometry.index.array;
      for (let i = 0; i < a.length; i += 3) {
        const tri = [read(a[i]), read(a[i + 1]), read(a[i + 2])];
        if (tri.some((v) => v[0] < 3.5) || tri.every((v) => v[1] < SILL)) continue;
        const { inside } = carve(tri, SOURCE, 2);
        if (!inside) continue;
        sides.forEach(({ s, x }) => {
          const m = -s, copy = inside.map((v) => {
            const n = new THREE.Vector3((m * v[5]) / THIN, v[4] / SHORT, -v[3]).normalize();
            const t = new THREE.Vector3(m * v[10] * THIN, v[9] * SHORT, -v[8]).normalize();
            return [x + m * (v[2] - SRC_MID) * THIN, lift(v[1]), -v[0], n.x, n.y, n.z, v[6], v[7], t.x, t.y, t.z, v[11] * m];
          });
          polys.push(m < 0 ? copy.reverse() : copy);
        });
      }
    });

    // Cut the old window out, and the openings for the new ones
    const bounds = { x0: MID - APART - 1.8, x1: MID + APART + 1.8 };
    back.forEach((o) => {
      const read = reader(o), index = o.geometry.index, a = index.array;
      let changed = false;
      for (let i = 0; i < a.length; i += 3) {
        const tri = [read(a[i]), read(a[i + 1]), read(a[i + 2])];
        if (tri.some((v) => v[2] > -3.5) || tri.every((v) => v[1] < SILL)) continue;
        if (tri.every((v) => v[0] < bounds.x0) || tri.every((v) => v[0] > bounds.x1)) continue;
        let left = [tri], hit = false;
        [OLD, ...NEW].forEach((outline) => {
          const before = left;
          left = without(left, outline);
          if (left.length !== before.length || left.some((p, k) => p !== before[k])) hit = true;
        });
        if (!hit) continue;
        polys.push(...left);
        a[i + 1] = a[i + 2] = a[i];
        changed = true;
      }
      if (changed) index.needsUpdate = true;
    });

    // Plain wall where the old window was
    const wall = [], cell = 0.3;
    for (let x = -3; x < 2.8; x += cell) for (let y = SILL; y < 10.5; y += cell) {
      const at = (px, py) => [px, py, 0, 0, 0, 1, (px - MID) / (PLAIN.z1 - PLAIN.z0), (py - PLAIN.y0) / (PLAIN.y1 - PLAIN.y0), 1, 0, 0, 1];
      const { inside } = carve([at(x, y), at(x + cell, y), at(x + cell, y + cell), at(x, y + cell)], OLD);
      if (!inside) continue;
      NEW.reduce(without, [inside]).forEach((p) => {
        wall.push(p.map((v) => { const c = v.slice(); c[2] = FRONT; return c; }));
        wall.push(p.map((v) => { const c = v.slice(); c[2] = BACK; c[5] = -1; return c; }).reverse());
      });
    }

    const plain = new THREE.MeshStandardMaterial({ map: stone, bumpMap: stone, bumpScale: 0.02, roughness: 0.95, metalness: 0, side: THREE.DoubleSide });
    return [new THREE.Mesh(toGeometry(polys, true), solid), new THREE.Mesh(toGeometry(wall, false), plain)].map((m) => {
      m.castShadow = m.receiveShadow = true;
      return m;
    });
  };
})();
