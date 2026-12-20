/* Background music: one song on loop, clean bar with mute + volume only.
   Unmute -> full volume. Volume line is draggable. Starts on first click if autoplay is blocked. */
(function(){
  const SONG = 'media/skin.mp3';
  const store = {
    get(k, d){ try { const v = sessionStorage.getItem(k) ?? localStorage.getItem(k); return v === null ? d : v; } catch(e){ return d; } },
    set(k, v, persist){ try { (persist ? localStorage : sessionStorage).setItem(k, v); } catch(e){} }
  };

  const a = new Audio(SONG);
  a.loop = true; a.preload = 'auto';
  let vol = parseFloat(store.get('casino-vol4', '0.4'));
  if (!isFinite(vol)) vol = 0.4;
  let muted = store.get('casino-muted4', '0') === '1';
  const startAt = parseFloat(store.get('casino-t', '0')) || 0;
  a.volume = 0;
  window.casinoAudio = a;

  /* ---- bar ---- */
  const bar = document.createElement('div');
  bar.className = 'music';
  bar.innerHTML = `
    <button class="m-btn" type="button" aria-label="Mute">
      <svg viewBox="0 0 24 24"><path class="spk" d="M4 9h4l5-4v14l-5-4H4z"/>
        <path class="w1" d="M16 9.2a4 4 0 0 1 0 5.6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>
        <path class="w2" d="M18.6 6.6a7.6 7.6 0 0 1 0 10.8" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>
        <path class="x" d="M16.5 9.5l5 5M21.5 9.5l-5 5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>
    </button>
    <div class="m-vol" role="slider" tabindex="0" aria-label="Volume" aria-valuemin="0" aria-valuemax="100">
      <div class="m-track"><div class="m-fill"></div><div class="m-knob"></div></div>
    </div>
    <span class="m-prog" aria-hidden="true"><b></b></span>`;
  document.body.appendChild(bar);
  const btn = bar.querySelector('.m-btn'), slider = bar.querySelector('.m-vol'), track = bar.querySelector('.m-track'), prog = bar.querySelector('.m-prog b');

  function paintRange(){
    const v = muted ? 0 : vol;
    slider.style.setProperty('--p', (v * 100).toFixed(1) + '%');
    slider.setAttribute('aria-valuenow', Math.round(v * 100));
    bar.dataset.level = v === 0 ? '0' : v < 0.45 ? '1' : '2';
  }
  paintRange();
  const target = () => muted ? 0 : vol;

  /* smooth volume changes */
  let fadeId;
  function fadeTo(v, ms = 600){
    cancelAnimationFrame(fadeId);
    const from = a.volume, t0 = performance.now();
    (function step(now){
      const k = Math.max(0, Math.min(1, (now - t0) / ms));
      a.volume = Math.max(0, Math.min(1, from + (v - from) * k));
      if (k < 1) fadeId = requestAnimationFrame(step);
    })(t0);
  }
  function setState(){
    bar.classList.toggle('muted', muted || vol === 0);
    bar.classList.toggle('playing', !a.paused);
  }

  let started = false;
  function start(){
    if (started && !a.paused) return;
    if (!started && startAt && isFinite(startAt)) { try { a.currentTime = startAt; } catch(e){} }
    const p = a.play();
    if (p && p.then) p.then(() => { started = true; fadeTo(target(), 1400); setState(); }).catch(() => {});
  }
  a.addEventListener('loadedmetadata', () => { if (!started && startAt < a.duration) { try { a.currentTime = startAt; } catch(e){} } });
  a.addEventListener('play', setState); a.addEventListener('pause', setState);

  if (store.get('casino-in', '0') === '1' || document.getElementById('intro') === null) start();
  addEventListener('casino-enter', start);
  ['pointerdown','keydown','touchstart'].forEach(ev => addEventListener(ev, start, { passive:true }));

  /* mute button: muted -> click -> FULL volume */
  btn.addEventListener('click', e => {
    e.stopPropagation();
    if (muted || vol === 0) { muted = false; vol = 1; }
    else muted = true;
    paintRange();
    store.set('casino-muted4', muted ? '1' : '0', true); store.set('casino-vol4', vol, true);
    start(); fadeTo(target(), 300); setState();
  });
  function setVol(v, smooth){
    vol = Math.max(0, Math.min(1, Math.round(v * 100) / 100)); muted = false;
    paintRange();
    if (smooth) fadeTo(vol, 120); else { cancelAnimationFrame(fadeId); a.volume = vol; }
    store.set('casino-vol4', vol, true); store.set('casino-muted4', '0', true);
    start(); setState();
  }
  const fromX = x => { const r = track.getBoundingClientRect(); return (x - r.left) / r.width; };
  slider.addEventListener('pointerdown', e => {
    e.stopPropagation(); slider.setPointerCapture(e.pointerId); bar.classList.add('drag'); setVol(fromX(e.clientX), true);
  });
  slider.addEventListener('pointermove', e => { if (bar.classList.contains('drag')) setVol(fromX(e.clientX)); });
  const end = () => bar.classList.remove('drag');
  slider.addEventListener('pointerup', end); slider.addEventListener('pointercancel', end);
  slider.addEventListener('keydown', e => {
    const step = { ArrowRight:.05, ArrowUp:.05, ArrowLeft:-.05, ArrowDown:-.05, PageUp:.2, PageDown:-.2 }[e.key];
    if (step !== undefined) { e.preventDefault(); setVol((muted ? 0 : vol) + step, true); }
    else if (e.key === 'Home') { e.preventDefault(); setVol(0, true); }
    else if (e.key === 'End') { e.preventDefault(); setVol(1, true); }
  });
  bar.addEventListener('wheel', e => { e.preventDefault(); setVol((muted ? 0 : vol) + (e.deltaY < 0 ? .04 : -.04), true); }, { passive:false });

  a.addEventListener('timeupdate', () => {
    if (a.duration) prog.style.transform = `scaleX(${a.currentTime / a.duration})`;
  });
  const save = () => store.set('casino-t', a.currentTime.toFixed(2));
  setInterval(save, 1000);
  addEventListener('pagehide', save);

  setState();
})();
