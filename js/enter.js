/* Enter screen: once js/loader.js opens, ENTER carved from the cathedral's stone, floating over the out-of-focus scene */
(function () {
  'use strict';

  const WORD = 'ENTER';
  const GAP = 0.13;
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const $ = (id) => document.getElementById(id);
  const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));

  const screen = $('enter');
  const button = $('enterBtn');

  // Weathered stone that tiles: tone for the colour map, height for the bump map
  function stoneTextures() {
    const S = 512, h = new Float32Array(S * S);
    let seed = 41;
    const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
    const smooth = (t) => t * t * (3 - 2 * t);
    const noise = (n) => {
      const grid = Float32Array.from({ length: n * n }, rnd);
      return (x, y) => {
        const u = (x / S) * n, v = (y / S) * n, i = Math.floor(u), j = Math.floor(v), fu = smooth(u - i), fv = smooth(v - j);
        const at = (p, q) => grid[((j + q) % n) * n + ((i + p) % n)];
        return (at(0, 0) * (1 - fu) + at(1, 0) * fu) * (1 - fv) + (at(0, 1) * (1 - fu) + at(1, 1) * fu) * fv;
      };
    };
    const octaves = [[5, 0.34], [11, 0.26], [27, 0.2], [64, 0.13], [150, 0.07]].map(([n, amp]) => [noise(n), amp]);
    const vein = noise(7), wander = noise(19), pits = noise(48);
    const tone = document.createElement('canvas'), bump = document.createElement('canvas');
    tone.width = tone.height = bump.width = bump.height = S;
    const tg = tone.getContext('2d'), bg = bump.getContext('2d');
    const ti = tg.createImageData(S, S), bi = bg.createImageData(S, S);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      let v = 0;
      octaves.forEach(([f, amp]) => { v += f(x, y) * amp; });
      // Thin cracks where the wandering field crosses its middle, and small worn holes
      const crack = Math.max(0, 1 - Math.abs(vein(x, y) * 0.75 + wander(x, y) * 0.25 - 0.5) * 42);
      const pit = Math.max(0, (pits(x, y) - 0.76) * 4);
      const high = Math.max(0, Math.min(1, (v - 0.5) * 1.7 + 0.6 - crack * 0.4 - pit * 0.5));
      const i = (y * S + x) * 4, c = 255 * Math.max(0.1, Math.min(1, 0.4 + high * 0.6));
      ti.data.set([c, c, c * 0.99, 255], i);
      bi.data.set([high * 255, high * 255, high * 255, 255], i);
    }
    tg.putImageData(ti, 0, 0);
    bg.putImageData(bi, 0, 0);
    return [tone, bump].map((c) => {
      const t = new THREE.CanvasTexture(c);
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(0.7, 0.7);
      t.anisotropy = 8;
      return t;
    });
  }

  function createWord(font) {
    const holder = $('enterWord');
    const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    holder.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
    // Camera and word turn together in this rig: the picture stays put while the moonlight slides over it
    const rig = new THREE.Group(), word = new THREE.Group();
    scene.add(rig);
    rig.add(camera, word);
    const [map, bumpMap] = stoneTextures();
    map.encoding = THREE.sRGBEncoding;
    const stone = new THREE.MeshStandardMaterial({ color: 0x2b2b2a, map, bumpMap, bumpScale: 0.02, metalness: 0, roughness: 0.95 });
    // Same side as the moon behind the cathedral, with a little fill so the shaded edges keep their shape
    const moon = new THREE.DirectionalLight(0xe6e7e8, 1.5), fill = new THREE.DirectionalLight(0xb9bab9, 0.25);
    moon.position.set(-5, 6, 4);
    fill.position.set(6, -2, 5);
    scene.add(moon, fill, new THREE.AmbientLight(0x9a9a98, 0.35));

    const shapes = {}, letters = [];
    let x = 0, right = 0, height = 0;
    for (const ch of WORD) {
      if (!shapes[ch]) {
        const geo = new THREE.TextGeometry(ch, {
          font, size: 1, height: 0.14, curveSegments: 12,
          bevelEnabled: true, bevelThickness: 0.07, bevelSize: 0.05, bevelOffset: -0.02, bevelSegments: 2
        });
        geo.computeBoundingBox();
        const b = geo.boundingBox;
        shapes[ch] = { geo, w: b.max.x - b.min.x, h: b.max.y - b.min.y };
        geo.center();
      }
      const { geo, w, h } = shapes[ch];
      const m = new THREE.Mesh(geo, stone);
      m.userData.x = x + w / 2;
      right = x + w;
      x += w + GAP;
      height = Math.max(height, h);
      letters.push(m);
      word.add(m);
    }
    letters.forEach((l) => { l.userData.x -= right / 2; l.visible = false; });
    const hitbox = new THREE.Mesh(new THREE.PlaneGeometry(right + 0.4, height + 0.4), new THREE.MeshBasicMaterial({ visible: false }));
    word.add(hitbox);

    function fit() {
      camera.aspect = innerWidth / innerHeight;
      const share = camera.aspect > 1 ? 0.54 : 0.84;
      camera.position.z = right / share / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect);
      camera.updateProjectionMatrix();
      renderer.setSize(innerWidth, innerHeight);
    }
    addEventListener('resize', fit);
    fit();

    const mouse = new THREE.Vector2(), lean = new THREE.Vector2(), ray = new THREE.Raycaster();
    let hovering = false, leaving = false, glow = 0, t = 0, last = 0, raf = 0;
    screen.addEventListener('pointermove', (e) => {
      mouse.set((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2);
      ray.setFromCamera(mouse, camera);
      hovering = ray.intersectObject(hitbox, false).length > 0;
    });
    button.addEventListener('focus', () => { hovering = true; });
    button.addEventListener('blur', () => { hovering = false; });

    function loop(now) {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (!reduceMotion) {
        t += dt;
        lean.x = damp(lean.x, mouse.x, 4, dt);
        lean.y = damp(lean.y, mouse.y, 4, dt);
      }
      glow = damp(glow, hovering ? 1 : 0, 7, dt);
      rig.rotation.set(Math.sin(t * 0.21) * 0.1 + lean.y * 0.15, Math.sin(t * 0.3) * 0.16 + lean.x * 0.22, 0);
      word.rotation.set(-0.04 - lean.y * 0.16 + Math.sin(t * 0.5) * 0.03, lean.x * 0.3 + Math.sin(t * 0.37) * 0.07, 0);
      word.scale.setScalar(1 + glow * 0.05);
      if (!leaving) letters.forEach((l, i) => { l.position.y = Math.sin(t * 0.9 + i * 0.7) * 0.03; });
      moon.intensity = 1.5 + glow * 0.6;
      renderer.render(scene, camera);
    }
    const mid = (letters.length - 1) / 2;

    return {
      // Prepare the stone while the loading screen still covers it, so the reveal doesn't stutter
      warm() {
        letters.forEach((l) => { l.visible = true; });
        renderer.render(scene, camera);
        letters.forEach((l) => { l.visible = false; });
        renderer.render(scene, camera);
      },
      arrive() {
        // Undo whatever the last departure left behind
        leaving = false;
        gsap.set(holder, { clearProps: 'opacity,filter' });
        letters.forEach((l) => l.rotation.set(0, 0, 0));
        // Hidden at first: far away, the letters are only a small clump
        if (!reduceMotion) gsap.from(holder, { opacity: 0, duration: 0.7, delay: 0.3, ease: 'power1.in' });
        letters.forEach((l, i) => {
          l.visible = true;
          l.position.set(l.userData.x, 0, 0);
          if (reduceMotion) return;
          const from = i - mid, delay = 0.2 + Math.abs(from) * 0.16;
          gsap.from(l.position, { x: l.userData.x * 0.35, z: -26, duration: 2, delay, ease: 'expo.out' });
          gsap.from(l.rotation, { y: (from >= 0 ? 1 : -1) * 2.6, x: 0.5, duration: 2.3, delay, ease: 'expo.out' });
        });
        last = performance.now();
        raf = requestAnimationFrame(loop);
      },
      leave(done) {
        letters.forEach((l) => gsap.killTweensOf([l.position, l.rotation]));
        gsap.killTweensOf(holder);
        leaving = true;
        hovering = false;
        const end = () => {
          cancelAnimationFrame(raf); // kept, not disposed: leaving the cathedral brings the word back
          done();
        };
        if (reduceMotion) {
          gsap.to(holder, { opacity: 0, duration: 0.4, onComplete: end });
          return;
        }
        const depth = camera.position.z;
        letters.forEach((l, i) => {
          const from = i - mid, dir = Math.sign(from), delay = Math.abs(from) * 0.05, duration = 1.35;
          gsap.to(l.position, {
            x: l.userData.x + from * 0.55 + dir * 0.5, y: from ? 0.1 * (i % 2 ? 1 : -1) : 1.5,
            z: depth * 0.93, duration, delay, ease: 'power3.in'
          });
          gsap.to(l.rotation, { x: from ? 0 : -1, y: -dir * 1.1, z: -from * 0.12, duration, delay, ease: 'power2.in' });
        });
        gsap.to(holder, { opacity: 0, filter: 'blur(14px)', duration: 0.55, delay: 0.9, ease: 'power1.in', onComplete: end });
      }
    };
  }

  // onEnter runs the moment the visitor clicks, while the letters are still flying past
  window.createEnterScreen = function (onEnter) {
    let word = null, open = false;
    const fontReady = new Promise((resolve, reject) => {
      new THREE.TTFLoader().load(encodeURI('fonts/Mirage final.ttf'), resolve, undefined, reject);
    }).then((json) => { word = createWord(new THREE.Font(json)); })
      // Without WebGL text the plain button still works
      .catch((e) => { console.error('3D enter text failed:', e); screen.classList.add('plain'); });

    function enter() {
      if (!open) return false;
      open = false;
      button.disabled = true;
      screen.classList.add('leaving');
      const gone = () => { screen.hidden = true; };
      if (word) word.leave(gone); else gone();
      onEnter();
      return true;
    }
    function show() {
      open = true;
      button.disabled = false;
      screen.hidden = false;
      screen.classList.remove('leaving');
      screen.classList.add('ready');
      if (word) word.arrive();
    }
    screen.addEventListener('click', enter);
    addEventListener('keydown', (e) => {
      if (!open || (e.key !== 'Enter' && e.key !== ' ')) return;
      const el = e.target;
      if (el && el !== button && el.closest && el.closest('a, button, input')) return;
      e.preventDefault();
      enter();
    });

    return {
      ready() {
        fontReady.then(() => {
          if (word) word.warm();
          siteLoader.open(show);
        });
      },
      show, // again, once the visitor is back outside
      enter, // as if ENTER was pressed; false if it isn't up
      fail() {
        siteLoader.fail();
      }
    };
  };
})();
