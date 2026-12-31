/* Loading screen: a slow starfield round one bright star, which opens to reveal the scene */
(function () {
  'use strict';

  const MIN_SHOWN = 1400;  // ms, so a cached visit doesn't just flash
  const RUSH = 1.0;        // s of stars streaking before the star opens
  const OPEN = 1.25;       // s for the star to grow past the edges
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const born = performance.now();

  const loader = document.getElementById('loader');
  const text = document.getElementById('loaderText');
  const bar = document.getElementById('loaderBar');
  const percent = document.getElementById('loaderPercent');

  // Each layer is painted once and then only turned and faded by CSS, which keeps
  // moving smoothly while the main thread is busy building the 3D scene
  const size = Math.ceil(Math.hypot(innerWidth, innerHeight));
  const dpr = Math.min(devicePixelRatio || 1, 2);
  loader.querySelectorAll('.loader-stars').forEach((c, layer) => {
    c.width = c.height = Math.min(4096, size * dpr);
    c.style.width = c.style.height = size + 'px';
    const g = c.getContext('2d'), k = c.width / size;
    g.scale(k, k);
    const count = Math.round((size * size) / [5200, 9000, 24000][layer]);
    for (let i = 0; i < count; i++) {
      const x = Math.random() * size, y = Math.random() * size;
      const r = [0.55, 0.8, 1.15][layer] * (0.6 + Math.random() * 0.7);
      const tone = 190 + Math.round(Math.random() * 60);
      g.globalAlpha = 0.3 + Math.random() * 0.7;
      g.fillStyle = `rgb(${tone},${tone},${tone - 3})`;
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fill();
      // A few of the near ones get a small glint
      if (layer === 2 && Math.random() < 0.3) {
        starPath(g, x, y, r * 6);
        g.fill();
      }
    }
  });

  // Four-pointed star with hollow sides
  function starPath(g, x, y, r) {
    const c = r * 0.1;
    g.beginPath();
    g.moveTo(x, y - r);
    g.quadraticCurveTo(x + c, y - c, x + r, y);
    g.quadraticCurveTo(x + c, y + c, x, y + r);
    g.quadraticCurveTo(x - c, y + c, x - r, y);
    g.quadraticCurveTo(x - c, y - c, x, y - r);
    g.closePath();
  }

  // Stars rush outward, then a star-shaped hole opens in the dark
  function reveal(onOpen) {
    const canvas = document.createElement('canvas');
    canvas.className = 'loader-reveal';
    const w = innerWidth, h = innerHeight, cx = w / 2, cy = h / 2, far = Math.hypot(cx, cy);
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    const g = canvas.getContext('2d');
    g.scale(dpr, dpr);
    loader.prepend(canvas);
    loader.classList.add('opening');

    const stars = Array.from({ length: 320 }, () => ({
      a: Math.random() * Math.PI * 2, z: 0.15 + Math.random() * 0.85, s: 0.1 + Math.random() * 0.9, w: 0.5 + Math.random() * 1.1
    }));
    let t = 0, last = 0, opened = false;

    function frame(now) {
      // Counted in capped steps, so a stalled frame pauses the animation instead of skipping it
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
      last = now;
      t += dt;
      const rush = Math.min(1, t / RUSH), speed = 0.04 + rush * rush * 1.5;
      const q = Math.min(1, Math.max(0, (t - RUSH) / OPEN));

      g.globalCompositeOperation = 'source-over';
      g.globalAlpha = 1;
      g.fillStyle = '#000';
      g.fillRect(0, 0, w, h);

      g.strokeStyle = '#e4e4e2';
      g.lineCap = 'round';
      stars.forEach((s) => {
        const before = s.z;
        s.z -= speed * dt;
        if (s.z < 0.05) { s.z = 1; return; }
        const spread = s.s * far * 0.45, r0 = spread / Math.min(1, before + speed * 0.03), r1 = spread / s.z;
        if (r0 > far) return;
        g.globalAlpha = Math.min(1, (1.05 - s.z) * 1.4) * Math.min(1, t * 4);
        g.lineWidth = s.w * (1.5 - s.z);
        g.beginPath();
        g.moveTo(cx + Math.cos(s.a) * r0, cy + Math.sin(s.a) * r0);
        g.lineTo(cx + Math.cos(s.a) * r1, cy + Math.sin(s.a) * r1);
        g.stroke();
      });

      if (q > 0) {
        if (!opened) { opened = true; loader.classList.add('opened'); onOpen(); }
        const r = 30 + Math.pow(q, 3) * (w + h) * 2.2;
        // Bright rim first, then cut the hole out of it
        g.globalAlpha = 1 - q;
        g.fillStyle = '#f0f0ee';
        g.shadowColor = '#f0f0ee';
        g.shadowBlur = 40 * dpr;
        starPath(g, cx, cy, r + 5);
        g.fill();
        g.shadowBlur = 0;
        g.globalCompositeOperation = 'destination-out';
        g.globalAlpha = Math.min(1, q * 5);
        starPath(g, cx, cy, r);
        g.fill();
      }
      if (q < 1) requestAnimationFrame(frame); else loader.remove();
    }
    requestAnimationFrame(frame);
    // A background tab gets no frames: open anyway instead of sitting at 100%
    setTimeout(() => {
      if (!loader.isConnected) return;
      if (!opened) { opened = true; onOpen(); }
      loader.remove();
    }, (RUSH + OPEN) * 1000 + 1500);
  }

  window.siteLoader = {
    progress(p) {
      loader.classList.add('measured');
      // The download is nearly all of it, but the scene still has to be built: 100% waits for open()
      const done = Math.max(0, Math.min(0.99, p));
      bar.style.transform = `scaleX(${done})`;
      percent.textContent = Math.floor(done * 100) + '%';
    },
    // onOpen runs as the scene first shows through
    open(onOpen) {
      bar.style.transform = 'scaleX(1)';
      percent.textContent = '100%';
      setTimeout(() => {
        if (!reduceMotion) { reveal(onOpen); return; }
        onOpen();
        loader.classList.add('faded');
        setTimeout(() => loader.remove(), 700);
      }, Math.max(0, MIN_SHOWN - (performance.now() - born)));
    },
    fail() {
      loader.classList.add('failed');
      text.textContent = 'could not load, please refresh';
    }
  };

  // The chapel is nearly all of the download: start it now, not after the scene code has run
  const MODEL_SIZE = 10320076; // fallback when the server sends no length
  window.siteLoader.model = fetch('xx/chapel/scene-lite.glb').then(async (r) => {
    if (!r.ok || !r.body) throw new Error('chapel: ' + r.status);
    const total = (!r.headers.get('content-encoding') && +r.headers.get('content-length')) || MODEL_SIZE;
    const reader = r.body.getReader(), parts = [];
    let got = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      parts.push(value);
      got += value.length;
      window.siteLoader.progress(got / total);
    }
    return new Blob(parts).arrayBuffer();
  });
})();
