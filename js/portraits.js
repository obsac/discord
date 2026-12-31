/* Portraits: carved gothic frames, one in each of the chapel's four windows */
(function () {
  'use strict';

  const TALL = 2.75;  // frame height in the world
  // Middle of each frame and the way it faces.
  // In the order of `people`: left wall, the two back windows, right wall.
  // Optional `size` (whole frame), `sizeX`, `sizeY`, `sizeZ` (one way only), all 1 by default
  const PLACES = [
    { x: -3.95, y: 5.92, z: 0.02, ry: Math.PI / 2, sizeX: 2.13, sizeY: 2.48, sizeZ: 0.3 },
    { x: -2.04, y: 6.59, z: -3.72, ry: 0, sizeX: 2.13, sizeY: 2.43, sizeZ: 3 },
    { x: 1.66, y: 6.59, z: -3.72, ry: 0, sizeX: 2.13, sizeY: 2.43, sizeZ: 3 },
    { x: 3.85, y: 6.41, z: -0.33, ry: -Math.PI / 2, sizeX: 2.13, sizeY: 2.43, sizeZ: 3 },
    // In the open sky above the nave, tipped down (rx) toward whoever looks up
    { x: -0.1, y: 10.4, z: 0.4, ry: 0, rx: 1.05, sizeX: 1.5, sizeY: 1.7, sizeZ: 0.3 }
  ];
  const PW = 1024, PH = 1536; // painted picture, in pixels

  function loadImage(src) {
    return new Promise((resolve, reject) => {
      const i = new Image();
      i.crossOrigin = 'anonymous';
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error('could not load ' + src));
      i.src = src;
    });
  }

  // High-contrast, dithered picture
  function paintPicture(g, img, bayer, person) {
    g.fillStyle = '#151515';
    g.fillRect(0, 0, PW, PH);
    if (!img) return; // a missing picture must not hold up the whole site
    const k = Math.max(PW / img.width, PH / img.height), dw = img.width * k, dh = img.height * k;
    g.filter = 'grayscale(0.65) contrast(1.32) brightness(0.88)';
    g.drawImage(img, -(dw - PW) * (person.focus === undefined ? 0.5 : person.focus), (PH - dh) / 2, dw, dh);
    g.filter = 'none';

    const edge = g.createRadialGradient(PW / 2, PH / 2, PW * 0.22, PW / 2, PH / 2, PH * 0.65);
    edge.addColorStop(0, 'rgba(0,0,0,0)');
    edge.addColorStop(1, 'rgba(0,0,0,0.62)');
    g.fillStyle = edge;
    g.fillRect(0, 0, PW, PH);

    g.save();
    g.globalAlpha = 0.14;
    g.globalCompositeOperation = 'color-dodge';
    g.imageSmoothingEnabled = false;
    g.scale(2, 2);
    g.fillStyle = g.createPattern(bayer, 'repeat');
    g.fillRect(0, 0, PW / 2, PH / 2);
    g.restore();
  }

  // The name, big and low in the frame
  function paintName(g, person) {
    const shade = g.createLinearGradient(0, PH * 0.54, 0, PH * 0.88);
    shade.addColorStop(0, 'rgba(0,0,0,0)');
    shade.addColorStop(0.5, 'rgba(0,0,0,0.62)');
    shade.addColorStop(1, 'rgba(0,0,0,0.92)');
    g.fillStyle = shade;
    g.fillRect(0, PH * 0.5, PW, PH * 0.5);

    // Fit the word by its real ink bounds, then centre it
    g.font = "100px 'GothicWar', serif";
    let m = g.measureText(person.name);
    const size = 100 * Math.min(
      (PW * 0.7) / (m.actualBoundingBoxLeft + m.actualBoundingBoxRight),
      (PH * 0.2) / (m.actualBoundingBoxAscent + m.actualBoundingBoxDescent)
    );
    g.font = `${size}px 'GothicWar', serif`;
    m = g.measureText(person.name);
    g.shadowColor = '#000';
    g.shadowBlur = PW * 0.05;
    g.fillStyle = '#ece6da';
    g.fillText(
      person.name,
      (PW - m.actualBoundingBoxRight + m.actualBoundingBoxLeft) / 2,
      PH * 0.77 + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2
    );
    g.shadowBlur = 0;
  }

  // ---------- public ----------
  // people: [{ profile, img, focus? }]
  window.createPortraits = function ({ scene, renderer, people }) {
    const bayerReady = loadImage('images/bayer.png');
    const fontReady = document.fonts.load("100px 'GothicWar'").catch(() => { });
    const hitMeshes = [];

    const ring = new THREE.Group();
    ring.visible = false;
    scene.add(ring);
    const items = people.map((person, index) => {
      const group = new THREE.Group();
      group.name = `Portrait_${person.profile}`;
      const canvas = document.createElement('canvas');
      canvas.width = PW;
      canvas.height = PH;
      const tex = new THREE.CanvasTexture(canvas);
      tex.encoding = THREE.sRGBEncoding;
      tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
      const ready = Promise.all([loadImage(person.img).catch(() => null), bayerReady, fontReady]).then(([img, bayer]) => {
        const g = canvas.getContext('2d');
        paintPicture(g, img, bayer, person);
        paintName(g, person);
        tex.needsUpdate = true;
      });
      return {
        group, ready, index,
        picture: new THREE.MeshBasicMaterial({ map: tex }),
        config: { profile: person.profile, size: 1, sizeX: 1, sizeY: 1, sizeZ: 1, ...PLACES[index] },
        seen: { on: 0 }, heat: 0, dim: 0
      };
    });

    // Moonlight on the frames, from above and in front
    const light = new THREE.PointLight(0xdfe4ee, 0, 11, 1.5);
    light.position.set(0, 7.4, 3.2);
    scene.add(light);

    return {
      list: items,
      hitMeshes,
      ready: Promise.all(items.map((c) => c.ready)),

      // template: the carved frame model
      build(template) {
        const box = new THREE.Box3().setFromObject(template);
        const size = box.getSize(new THREE.Vector3()), mid = box.getCenter(new THREE.Vector3());
        const k = TALL / size.y, wide = size.x * k;
        let carved = null;
        template.traverse((o) => {
          if (!o.isMesh || carved) return;
          carved = o.material.clone();
          carved.color.set(0xa89f8e);
          carved.roughness = 0.8;
          carved.metalness = 0.1;
          if (carved.map) { carved.bumpMap = carved.map; carved.bumpScale = 0.035; }
          carved.side = THREE.FrontSide;
        });
        const pictureGeo = new THREE.PlaneGeometry(size.x * 0.72, size.y * 0.76);
        const hitGeo = new THREE.PlaneGeometry(wide, TALL);
        const hidden = new THREE.MeshBasicMaterial({ visible: false, side: THREE.DoubleSide });
        items.forEach((c) => {
          const frame = template.clone(true);
          frame.traverse((o) => { if (o.isMesh) { o.material = carved; o.receiveShadow = true; } });
          const picture = new THREE.Mesh(pictureGeo, c.picture);
          picture.position.set(mid.x, mid.y, mid.z - 0.002);
          const holder = new THREE.Group();
          holder.add(frame, picture);
          holder.scale.setScalar(k);
          holder.position.set(-mid.x * k, -mid.y * k, 0.03 - mid.z * k);
          const hit = new THREE.Mesh(hitGeo, hidden);
          hit.position.set(0, 0, 0.25);
          hit.userData.profileKey = c.config.profile;
          hitMeshes.push(hit);
          const sized = new THREE.Group();
          sized.add(holder, hit);
          c.group.add(sized);
          // Puts the frame where its config says
          c.place = () => {
            const { x, y, z, ry, rx = 0, size: s, sizeX, sizeY, sizeZ } = c.config;
            sized.scale.set(s * sizeX, s * sizeY, s * sizeZ);
            c.group.position.set(x, y, z);
            c.group.rotation.set(rx, ry, 0);
          };
          c.place();
          ring.add(c.group);
        });
      },

      // In front of one portrait, standing a little low and looking up at it. That also leaves
      // the bottom of the screen to the menu. Tall screens need the wide lens to fit the frame
      pose(card, aspect) {
        const { x, y, z, ry, rx, size, sizeX, sizeY } = card.config, tall = aspect < 0.8;
        const far = (tall ? 2.8 : 2.65) * Math.max(1, size * sizeX, size * sizeY);
        // One that faces down: stand below it, looking straight up its face
        if (rx) return { x, y: y - Math.sin(rx) * far, z: z + Math.cos(rx) * far, yaw: 0, pitch: rx, fov: tall ? 78 : 62 };
        return { x: x + Math.sin(ry) * far, y: y - far * 0.17, z: z + Math.cos(ry) * far, yaw: ry, pitch: 0.115, fov: tall ? 78 : 62 };
      },
      // The pictures come up out of the gloom as the doors open
      show(delay) {
        ring.visible = true;
        items.forEach((c) => {
          gsap.killTweensOf(c.seen);
          gsap.to(c.seen, { on: 1, duration: 1.8, delay, ease: 'power1.inOut' });
        });
      },
      // Out of sight once the doors have closed
      hide(delay) {
        items.forEach((c, i) => {
          gsap.killTweensOf(c.seen);
          gsap.to(c.seen, { on: 0, duration: 0.1, delay, onComplete: () => { if (!i) ring.visible = false; } });
        });
      },

      update(dt, hovered, focused) {
        const step = Math.min(dt, 0.1), ease = (k) => 1 - Math.exp(-k * step);
        light.intensity = ring.visible ? 0.65 + items[0].seen.on * 0.9 : 0;
        if (!ring.visible) return;
        items.forEach((c) => {
          const lit = hovered === c.config.profile || focused === c.config.profile;
          c.heat += ((lit ? 1 : 0) - c.heat) * ease(5);
          // The others sink back while one is being looked at
          c.dim += ((focused && !lit ? 1 : 0) - c.dim) * ease(2.5);
          c.picture.color.setScalar((0.3 + c.seen.on * 0.66 + c.heat * 0.34) * (1 - c.dim * 0.6));
        });
      }
    };
  };
})();
