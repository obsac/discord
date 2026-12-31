(function () {
  'use strict';

  const container = document.getElementById('canvas-container');
  const hud = document.getElementById('hud');
  const windowHint = document.getElementById('window-hint');
  const audioControls = document.getElementById('audioControls');
  const volBtn = document.getElementById('volBtn');
  const volCtl = document.getElementById('volCtl');
  const volSlider = document.getElementById('volSlider');
  const skipBtn = document.getElementById('skipBtn');
  const npTrack = document.getElementById('npTrack');
  const backBtn = document.getElementById('backBtn');
  const unfocusBtn = document.getElementById('unfocusBtn');
  const copyToast = document.getElementById('copyToast');

  // "loading", then chrome ENTER (js/enter.js); clicking it opens the gate and takes you straight in
  const enterScreen = createEnterScreen(() => arrive());

  // --- Audio Setup ---
  const bgMusic = document.getElementById('bgMusic');
  // Vier Plätze; Songs kommen aus Supabase
  const PEOPLE = window.KODEX_PEOPLE;
  const tracks = {};
  PEOPLE.forEach((p) => {
    tracks[p.profile] = [];
    if (p.mp3) {
      const a = new Audio(p.mp3);
      a.preload = 'metadata';
      a.id = p.profile;
      tracks[p.profile].push(a);
    }
  });
  const allAudio = [bgMusic].concat(...Object.values(tracks));
  let volume = 0.25;
  let lastVolume = volume;
  function syncVolumeUI() {
    const pct = Math.round(volume * 100);
    if (volSlider) {
      volSlider.value = pct;
      volSlider.style.setProperty('--v', pct + '%');
    }
    if (volCtl) volCtl.classList.toggle('muted', volume === 0);
  }
  function setVolume(v) {
    volume = Math.max(0, Math.min(1, v));
    if (volume > 0) lastVolume = volume;
    allAudio.forEach((a) => {
      if (a) a.volume = volume;
    });
    syncVolumeUI();
  }
  allAudio.forEach((a) => {
    if (a) a.volume = volume;
  });
  syncVolumeUI();

  const audioLabels = { bgMusic: 'Lil Peep - Angeldust (Instrumental).mp3' };
  PEOPLE.forEach((p) => { audioLabels[p.profile] = p.song || p.name; });

  function updateNowPlayingLabel() {
    if (!npTrack) return;
    const active = getActiveAudio() || bgMusic;
    npTrack.textContent = (active && audioLabels[active.id]) || '—';
  }

  let currentProfile = null;
  let currentProfileAudio = null;
  let currentTrackIndex = 0;

  function formatTime(sec) {
    if (!sec || !isFinite(sec)) return '0:00';
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return m + ':' + (s < 10 ? '0' : '') + s;
  }

  function getActiveAudio() {
    if (currentProfile && currentProfileAudio && currentProfileAudio.length) {
      return currentProfileAudio[currentTrackIndex];
    }
    return null;
  }

  function syncProgressUI() {
    const audio = getActiveAudio();
    if (!audio || !currentProfile) return;
    const view = document.getElementById('profile-' + currentProfile);
    if (!view) return;
    const fill = view.querySelector('.track-progress-fill');
    const timeEl = view.querySelector('.track-time');
    const d = audio.duration || 0;
    const c = audio.currentTime || 0;
    const pct = d > 0 ? Math.min(100, (c / d) * 100) : 0;
    if (fill) fill.style.width = pct + '%';
    if (timeEl) timeEl.textContent = formatTime(c) + ' / ' + formatTime(d);
  }

  allAudio.forEach((a) => {
    if (!a) return;
    a.addEventListener('timeupdate', () => {
      if (a === getActiveAudio()) syncProgressUI();
    });
  });

  function playCurrentProfileTrack() {
    if (!currentProfileAudio || !currentProfileAudio.length) return;
    const audio = currentProfileAudio[currentTrackIndex];
    if (!audio) return;
    audio.volume = volume;
    audio.currentTime = 0;
    audio.onended = () => {
      currentTrackIndex = (currentTrackIndex + 1) % currentProfileAudio.length;
      playCurrentProfileTrack();
    };
    audio.play().catch(() => { });
    updateNowPlayingLabel();
    syncProgressUI();
  }

  // Quiet while the tab is out of sight; whatever was playing carries on from there on return
  let pausedByTab = [];
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      pausedByTab = allAudio.filter((a) => a && !a.paused);
      pausedByTab.forEach((a) => a.pause());
    } else {
      pausedByTab.forEach((a) => a.play().catch(() => { }));
      pausedByTab = [];
    }
  });

  function stopProfileAudio() {
    if (currentProfileAudio) {
      currentProfileAudio.forEach((a) => {
        if (a) {
          a.pause();
          a.currentTime = 0;
          a.onended = null;
        }
      });
    }
    currentProfileAudio = null;
  }

  function openProfile(who) {
    if (!tracks[who]) return;
    currentProfile = who;
    document.body.classList.add('profile-open');
    document.querySelectorAll('.profile-view').forEach((v) => v.classList.remove('active'));
    const view = document.getElementById('profile-' + who);
    if (view) {
      view.classList.add('active');
      const card = view.querySelector('.profile-card');
      if (card) {
        card.appendChild(backBtn);
        backBtn.classList.add('in-card');
        card.appendChild(audioControls);
        audioControls.classList.add('in-card');
      }
    }

    backBtn.classList.add('visible');
    if (unfocusBtn) unfocusBtn.classList.remove('visible');
    if (windowHint) windowHint.classList.remove('visible');
    // Lean in toward the frame as its profile comes up
    goToPose({ ...POSES[who], fov: POSES[who].fov - 14 }, 1.8);
    skipBtn.style.display = 'none';

    bgMusic.pause();
    stopProfileAudio();
    currentProfileAudio = tracks[who];
    currentTrackIndex = 0;
    playCurrentProfileTrack();
  }

  function closeProfile() {
    if (!currentProfile) return;
    document.body.classList.remove('profile-open');
    document.querySelectorAll('.profile-view').forEach((v) => v.classList.remove('active'));
    backBtn.classList.remove('visible');
    backBtn.classList.remove('in-card');
    document.body.appendChild(backBtn);
    audioControls.classList.remove('in-card');
    document.body.appendChild(audioControls);
    skipBtn.style.display = 'none';
    focusedSide = null;
    setActiveHud(null);
    showHint('press a portrait');
    goToPose(POSES.overview, 1.9);

    stopProfileAudio();
    currentProfile = null;
    bgMusic.volume = volume;
    bgMusic.play().catch(() => { });
    updateNowPlayingLabel();
  }

  backBtn.addEventListener('click', closeProfile);
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (currentProfile) closeProfile();
      else if (focusedSide) unfocusSide();
      else if (isInside) exitToGate();
      return;
    }
    // Left / right arrows walk along the portraits; Enter opens the one you face
    if (!canPick || currentProfile || (e.target && e.target.tagName === 'INPUT')) return;
    const order = cards.list.map((k) => k.config.profile);
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      const step = e.key === 'ArrowLeft' ? -1 : 1;
      const from = focusedSide ? order.indexOf(focusedSide) : (step < 0 ? 2 : 1);
      const next = (from + step + order.length) % order.length; // wrap round
      focusSide(order[next]);
    } else if (e.key === 'Enter' && focusedSide && (!e.target || e.target.tagName !== 'BUTTON')) {
      openProfile(focusedSide);
    }
  });

  volBtn.addEventListener('click', () => {
    setVolume(volume > 0 ? 0 : (lastVolume || 0.25));
  });
  volSlider.addEventListener('input', () => {
    setVolume(parseInt(volSlider.value, 10) / 100);
  });

  skipBtn.addEventListener('click', () => {
    if (!currentProfileAudio || !currentProfileAudio.length) return;
    const cur = currentProfileAudio[currentTrackIndex];
    if (cur) {
      cur.pause();
      cur.currentTime = 0;
    }
    currentTrackIndex = (currentTrackIndex + 1) % currentProfileAudio.length;
    playCurrentProfileTrack();
  });

  document.querySelectorAll('.track-progress-bar').forEach((bar) => {
    bar.addEventListener('click', (e) => {
      const audio = getActiveAudio();
      if (!audio || !audio.duration || !isFinite(audio.duration)) return;
      const rect = bar.getBoundingClientRect();
      const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      audio.currentTime = ratio * audio.duration;
    });
  });

  // Copy discord handle toast
  document.querySelectorAll('.copy-link').forEach((link) => {
    link.addEventListener('click', (e) => {
      e.preventDefault();
      const val = link.getAttribute('data-copy');
      if (!val) return;
      navigator.clipboard.writeText(val);
      copyToast.textContent = `copied: ${val}`;
      copyToast.classList.add('show');
      setTimeout(() => copyToast.classList.remove('show'), 1800);
    });
  });

  // --- Scene, Camera, Renderer (sky, clouds and island live in js/sky.js) ---
  const scene = new THREE.Scene();

  const camera = new THREE.PerspectiveCamera(
    78,
    window.innerWidth / window.innerHeight,
    0.05,
    250
  );

  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'high-performance' });
  renderer.setClearColor(0x000000, 0);
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
  renderer.outputEncoding = THREE.sRGBEncoding;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.78;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  // The scene has ~2M triangles and almost nothing moves, so shadows are redrawn only
  // when something does (gate swing) instead of on every frame
  renderer.shadowMap.autoUpdate = false;
  let shadowsDirtyUntil = 0;
  function refreshShadows(ms = 0) {
    shadowsDirtyUntil = Math.max(shadowsDirtyUntil, performance.now() + ms);
    renderer.shadowMap.needsUpdate = true;
  }
  container.appendChild(renderer.domElement);

  // --- Dark Gothic Black & Gray Lighting ---
  const ambientLight = new THREE.AmbientLight(0x555a64, 0.5);
  scene.add(ambientLight);

  const hemiLight = new THREE.HemisphereLight(0x8a92a0, 0x0e0e12, 0.55);
  hemiLight.position.set(0, 20, 0);
  scene.add(hemiLight);

  const moonLight = new THREE.DirectionalLight(0xb8c0d0, 0.95);
  moonLight.position.set(8, 18, 14);
  moonLight.castShadow = true;
  moonLight.shadow.mapSize.width = 2048;
  moonLight.shadow.mapSize.height = 2048;
  scene.add(moonLight);

  const interiorWarmLight = new THREE.PointLight(0xa4acb8, 0.85, 22);
  interiorWarmLight.position.set(0, 4.5, 0);
  scene.add(interiorWarmLight);


  const sky = createSky({ scene, camera, renderer });

  // --- Oak and iron double door (js/gate.js) ---
  const gateConfig = { x: -0.2, y: 0, z: 2.5, ry: 0, s: 1.85 };
  const gate = createGate(gateConfig);
  const gateGroup = gate.group;
  scene.add(gateGroup);

  // Floating dust / ash particles inside the cathedral
  const dustCount = 140;
  const dustPositions = new Float32Array(dustCount * 3);
  const dustSpeeds = new Float32Array(dustCount);
  for (let i = 0; i < dustCount; i++) {
    dustPositions[i * 3] = (Math.random() - 0.5) * 10;
    dustPositions[i * 3 + 1] = 0.4 + Math.random() * 7.5;
    dustPositions[i * 3 + 2] = -4.5 + Math.random() * 10;
    dustSpeeds[i] = 0.002 + Math.random() * 0.004;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));
  const dustCanvas = document.createElement('canvas');
  dustCanvas.width = 32;
  dustCanvas.height = 32;
  const dCtx = dustCanvas.getContext('2d');
  const dGrad = dCtx.createRadialGradient(16, 16, 0, 16, 16, 16);
  dGrad.addColorStop(0, 'rgba(255,255,255,0.85)');
  dGrad.addColorStop(1, 'rgba(255,255,255,0)');
  dCtx.fillStyle = dGrad;
  dCtx.fillRect(0, 0, 32, 32);
  const dustMat = new THREE.PointsMaterial({
    size: 0.075,
    map: new THREE.CanvasTexture(dustCanvas),
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  const dustPoints = new THREE.Points(dustGeo, dustMat);
  scene.add(dustPoints);

  // --- Calm Stationary Look Controller ---
  const camState = { x: 0, y: 3.7, z: 14, yaw: 0, pitch: 0.02, fov: 78 };
  const desiredState = { ...camState };

  let isInside = false;
  let focusedSide = null;
  let isDragging = false;
  let pointerDownInside = false;
  let dragDistance = 0;
  let prevX = 0;
  let prevY = 0;

  // Turning on the spot, on top of whichever pose you stand in. Drags move the
  // goal; animate() glides after it. Every walk to a new pose faces forward again
  const LOOK_DRAG = 0.0016, LOOK_YAW = 1.25, LOOK_PITCH = 0.3, LOOK_UP = 1.15;
  const look = { yaw: 0, pitch: 0, goalYaw: 0, goalPitch: 0 };
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const drift = { x: 0, y: 0, roll: 0 }; // follows the cursor in front of a frame, and banks through turns
  function lookAround(yaw, pitch) {
    look.goalYaw = THREE.MathUtils.clamp(look.goalYaw + yaw, -LOOK_YAW, LOOK_YAW);
    // Far up, for the portrait in the sky
    look.goalPitch = THREE.MathUtils.clamp(look.goalPitch + pitch, -LOOK_PITCH, LOOK_UP);
  }

  function goToPose(pose, duration = 1.8, delay = 0) {
    look.goalYaw = look.goalPitch = 0;
    gsap.killTweensOf(desiredState);
    gsap.to(desiredState, {
      x: pose.x,
      y: pose.y,
      z: pose.z,
      yaw: pose.yaw,
      pitch: pose.pitch,
      fov: pose.fov || 78,
      duration,
      delay,
      ease: 'sine.inOut'
    });
  }

  // --- Portraits hanging in the windows (js/portraits.js) ---
  const cards = createPortraits({
    scene,
    renderer,
    people: PEOPLE
  });

  const POSES = {
    gate: { x: 0, y: 3.7, z: 14, yaw: 0, pitch: 0.02, fov: 78 }
  };
  function layoutCards() {
    const aspect = window.innerWidth / window.innerHeight;
    POSES.overview = { x: -0.1, y: 4.9, z: aspect < 0.8 ? 4.4 : 3.5, yaw: 0, pitch: 0.02, fov: 78 };
    cards.list.forEach((k) => { POSES[k.config.profile] = cards.pose(k, aspect); });
  }
  layoutCards();

  const SIDE_BTN_IDS = { slot1: 'btn-left', slot2: 'btn-front', slot3: 'btn-right', slot4: 'btn-plakka', slot5: 'btn-top' };
  PEOPLE.forEach((p) => { document.getElementById(SIDE_BTN_IDS[p.profile]).textContent = p.name; });

  function setActiveHud(id) {
    document.querySelectorAll('#hud .hud-btn').forEach((b) => b.classList.remove('active'));
    if (id) {
      const el = document.getElementById(id);
      if (el) el.classList.add('active');
    }
  }

  function focusSide(side) {
    if (!POSES[side] || currentProfile) return;
    if (!canPick) return;
    focusedSide = side;
    setActiveHud(SIDE_BTN_IDS[side]);
    if (unfocusBtn) unfocusBtn.classList.add('visible');
    showHint('press again to open');
    goToPose(POSES[side], 2.1);
  }

  function unfocusSide() {
    if (!focusedSide) return;
    focusedSide = null;
    setActiveHud(null);
    if (unfocusBtn) unfocusBtn.classList.remove('visible');
    showHint('press a portrait');
    goToPose(POSES.overview, 1.9);
  }

  if (unfocusBtn) unfocusBtn.addEventListener('click', unfocusSide);

  let canPick = false; // inside, with the portraits in reach
  let entering = false; // ENTER pressed, doors not moving yet
  let wanted = null;    // a portrait picked from the menu before we were inside
  let hudCall = null;
  function showHint(text) {
    if (!windowHint) return;
    windowHint.textContent = text;
    windowHint.classList.add('visible');
  }

  function arrive() {
    entering = true;
    document.body.classList.add('entered');
    audioControls.classList.add('visible');
    // Carries on from wherever it was paused
    gsap.killTweensOf(bgMusic);
    bgMusic.volume = volume;
    bgMusic.play().catch(() => { });
    // A beat for the letters to fly past, then in through the doors
    gsap.delayedCall(0.6, enterCathedral);
  }

  // The gate swings open and takes you in to the portraits
  function enterCathedral() {
    entering = false;
    isInside = true;
    if (windowHint) windowHint.classList.remove('visible');
    gate.setOpen(true);
    refreshShadows(gate.swing * 1000);
    cards.show(1.4);
    goToPose(POSES.overview, 2.9, 1.3);
    hudCall = gsap.delayedCall(3.5, () => {
      canPick = true;
      hud.classList.add('visible'); // from the first opening on, it never leaves
      showHint('press a portrait');
      if (wanted) focusSide(wanted);
      wanted = null;
    });
  }

  // Back out through the gate: ENTER returns, and the music fades once the doors are shut
  function exitToGate() {
    if (!isInside) return;
    isInside = canPick = false;
    focusedSide = null;
    hoveredProfile = null;
    wanted = null;
    if (hudCall) hudCall.kill();
    if (unfocusBtn) unfocusBtn.classList.remove('visible');
    if (windowHint) windowHint.classList.remove('visible');
    setActiveHud(null);
    cards.hide(2.8);
    gate.setOpen(false, 0.5); // shut after 2.5s
    refreshShadows(3000);
    goToPose(POSES.gate, 1.8);
    container.classList.remove('hovering-frame');
    if (document.activeElement) document.activeElement.blur(); // so the Enter key works on the enter screen
    gsap.killTweensOf(bgMusic);
    gsap.to(bgMusic, { volume: 0, duration: 2, delay: 2.5, ease: 'none', onComplete: () => bgMusic.pause() });
    // Once the doors are nearly shut
    gsap.delayedCall(2.1, () => {
      document.body.classList.remove('entered');
      audioControls.classList.remove('visible');
      enterScreen.show();
    });
  }

  // The menu works from anywhere: inside, over an open profile, or on the enter screen
  function pickFromMenu(side) {
    if (currentProfile === side) return;
    if (currentProfile) closeProfile();
    if (canPick) focusSide(side);
    else if (isInside || entering || enterScreen.enter()) wanted = side;
  }
  document.getElementById('btn-gate').addEventListener('click', () => {
    if (currentProfile) closeProfile();
    if (isInside) exitToGate(); else enterScreen.enter();
  });
  Object.entries(SIDE_BTN_IDS).forEach(([side, id]) => {
    document.getElementById(id).addEventListener('click', () => pickFromMenu(side));
  });

  // --- Raycaster for clicking & hovering the portraits ---
  const raycaster = new THREE.Raycaster();
  const pointerNDC = new THREE.Vector2();
  const clickableMeshes = cards.hitMeshes;
  let pointer = null; // last cursor position, rechecked every frame because the view moves
  let hoveredProfile = null;

  function updateHover(clientX, clientY) {
    pointerNDC.x = (clientX / window.innerWidth) * 2 - 1;
    pointerNDC.y = -(clientY / window.innerHeight) * 2 + 1;
    raycaster.setFromCamera(pointerNDC, camera);

    const card = canPick && !currentProfile && raycaster.intersectObjects(clickableMeshes, false)[0];
    const who = card ? card.object.userData.profileKey : null;
    hoveredProfile = who;
    container.classList.toggle('hovering-frame', !!who);
  }

  const dom = renderer.domElement;
  dom.style.touchAction = 'none'; // keep the browser from taking over a finger drag
  dom.addEventListener('contextmenu', (e) => e.preventDefault());

  dom.addEventListener('pointerdown', (e) => {
    pointerDownInside = false;
    if (!canPick || currentProfile) return;
    pointerDownInside = true;
    isDragging = true;
    dragDistance = 0;
    prevX = e.clientX;
    prevY = e.clientY;
    dom.setPointerCapture(e.pointerId);
  });

  dom.addEventListener('pointermove', (e) => {
    updateHover(e.clientX, e.clientY);
    pointer = { x: e.clientX, y: e.clientY };
    if (!isDragging || currentProfile) return;
    const dx = e.clientX - prevX;
    const dy = e.clientY - prevY;
    if (canPick && !focusedSide) lookAround(dx * LOOK_DRAG, dy * LOOK_DRAG * 0.6);
    dragDistance += Math.abs(dx) + Math.abs(dy);
    prevX = e.clientX;
    prevY = e.clientY;
  });

  dom.addEventListener('pointerleave', () => { pointer = null; });
  dom.addEventListener('pointercancel', () => {
    isDragging = pointerDownInside = false;
    pointer = null;
  });

  dom.addEventListener('pointerup', (e) => {
    isDragging = false;
    // A lifted finger is no longer pointing at anything
    if (e.pointerType !== 'mouse') pointer = null;
    if (dom.hasPointerCapture(e.pointerId)) {
      dom.releasePointerCapture(e.pointerId);
    }
    // A press, not the end of a drag
    if (pointerDownInside && dragDistance < 8 && !currentProfile) {
      updateHover(e.clientX, e.clientY);
      if (hoveredProfile) {
        if (focusedSide !== hoveredProfile) {
          focusSide(hoveredProfile);
        } else {
          openProfile(hoveredProfile);
        }
      }
    }
    pointerDownInside = false;
  });

  // --- Model Loading ---
  const gltfLoader = new THREE.GLTFLoader();
  if (typeof MeshoptDecoder !== 'undefined') gltfLoader.setMeshoptDecoder(MeshoptDecoder);
  const textureLoader = new THREE.TextureLoader();

  function loadModel(url, onProgress) {
    return new Promise((resolve, reject) => {
      gltfLoader.load(
        url,
        (gltf) => resolve(gltf.scene),
        (xhr) => {
          if (onProgress && xhr.lengthComputable) {
            onProgress(xhr.loaded / xhr.total);
          }
        },
        (err) => reject(err)
      );
    });
  }

  Promise.all([
    // Downloaded by js/loader.js from the first moment
    siteLoader.model.then((buf) => new Promise((resolve, reject) => gltfLoader.parse(buf, 'xx/chapel/', (g) => resolve(g.scene), reject))),
    loadModel('xx/window/scene-lite.gltf'),
    cards.ready
  ])
    .then(([chapelRoot, carvedFrame]) => {
      cards.build(carvedFrame);
      const rawBox = new THREE.Box3().setFromObject(chapelRoot);
      const rawSize = rawBox.getSize(new THREE.Vector3());
      const maxDim = Math.max(rawSize.x, rawSize.y, rawSize.z) || 1;
      const chapelScale = 12 / maxDim;
      chapelRoot.scale.setScalar(chapelScale);

      chapelRoot.updateMatrixWorld(true);
      const scaledBox = new THREE.Box3().setFromObject(chapelRoot);
      const center = scaledBox.getCenter(new THREE.Vector3());
      chapelRoot.position.x -= center.x;
      chapelRoot.position.z -= center.z;
      chapelRoot.position.y -= scaledBox.min.y;

      chapelRoot.traverse((obj) => {
        if (obj.isMesh) {
          obj.castShadow = true;
          obj.receiveShadow = true;
          if (obj.material) {
            obj.material.side = THREE.DoubleSide;
          }
        }
      });

      scene.add(chapelRoot);
      // One big back window becomes two, so each portrait has its own (js/windows.js)
      const newWalls = splitBackWindow(chapelRoot, renderer);
      newWalls.forEach((m) => scene.add(m));
      gate.clearSweep(chapelRoot);
      // Lay down depth first: the stone is costly to light, and most of it is hidden behind other stone
      const depthOnly = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide });
      const walls = [...newWalls];
      chapelRoot.traverse((o) => { if (o.isMesh) walls.push(o); });
      walls.forEach((o) => {
        const d = new THREE.Mesh(o.geometry, depthOnly);
        d.position.copy(o.position);
        d.quaternion.copy(o.quaternion);
        d.scale.copy(o.scale);
        d.renderOrder = -50;
        o.parent.add(d);
      });
      gate.addRocks(sky.boulders, sky.rockMaterial, scene);

      refreshShadows(500);
      // Upload everything before the star opens, so the reveal doesn't stutter
      renderer.compile(scene, camera);
      enterScreen.ready();
    })
    .catch((err) => {
      console.error('Failed to load 3D models:', err);
      enterScreen.fail();
    });

  (function () {
    const fullText = 'kodex.lol';
    let currentText = 'k';
    let index = 1;
    let isTyping = true;
    function animateTitle() {
      if (isTyping) {
        currentText += fullText.charAt(index++);
        document.title = currentText;
        if (index >= fullText.length) {
          isTyping = false;
          setTimeout(animateTitle, 2000);
          return;
        }
        setTimeout(animateTitle, 300);
      } else {
        currentText = 'k';
        index = 1;
        isTyping = true;
        document.title = currentText;
        setTimeout(animateTitle, 300);
      }
    }
    setTimeout(animateTitle, 300);
  })();

  (function () {
    const PAGES = [
      { name: 'home', hint: 'index — front page', url: 'index.html' },
      { name: 'countdown', hint: 'days since the domain', url: 'countdown.html' },
      { name: '404', hint: 'lost? this page does not exist', url: '404.html' }
    ];
    const overlay = document.getElementById('paletteOverlay');
    const input = document.getElementById('paletteInput');
    const results = document.getElementById('paletteResults');
    if (!overlay || !input || !results) return;
    let open = false, active = 0, filtered = PAGES.slice();

    function render() {
      results.innerHTML = '';
      filtered.forEach((p, i) => {
        const row = document.createElement('div');
        row.className = 'palette-row' + (i === active ? ' sel' : '');
        const nm = document.createElement('span');
        nm.textContent = p.name;
        const hn = document.createElement('span');
        hn.className = 'palette-hint';
        hn.textContent = p.hint;
        row.appendChild(nm);
        row.appendChild(hn);
        row.addEventListener('click', () => go(p));
        row.addEventListener('mousemove', () => { if (active !== i) { active = i; render(); } });
        results.appendChild(row);
      });
      if (!filtered.length) {
        const empty = document.createElement('div');
        empty.className = 'palette-empty';
        empty.textContent = 'nothing found.';
        results.appendChild(empty);
      }
    }

    function show() {
      open = true; active = 0; input.value = ''; filtered = PAGES.slice(); render();
      overlay.classList.add('show');
      setTimeout(() => input.focus(), 30);
    }
    function hide() { open = false; overlay.classList.remove('show'); input.blur(); }
    function go(p) { hide(); setTimeout(() => { window.location.href = p.url; }, 120); }

    input.addEventListener('input', () => {
      const q = input.value.toLowerCase();
      filtered = PAGES.filter((p) => (p.name + ' ' + p.hint).toLowerCase().indexOf(q) >= 0);
      active = 0;
      render();
    });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') { e.preventDefault(); if (filtered.length) active = (active + 1) % filtered.length; render(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); if (filtered.length) active = (active - 1 + filtered.length) % filtered.length; render(); }
      else if (e.key === 'Enter') { e.preventDefault(); if (filtered[active]) go(filtered[active]); }
      else if (e.key === 'Escape') { hide(); }
    });
    overlay.addEventListener('click', (e) => { if (e.target === overlay) hide(); });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && open) { hide(); return; }
      const tag = (e.target && e.target.tagName) || '';
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.altKey && (e.key || '').toLowerCase() === 's') {
        e.preventDefault();
        if (open) hide(); else show();
      }
    });
  })();

  // --- Resize & Render Loop ---
  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    sky.resize();
    layoutCards();
    if (!currentProfile && isInside) goToPose(focusedSide ? POSES[focusedSide] : POSES.overview, 0.6);
  });

  const euler = new THREE.Euler(0, 0, 0, 'YXZ');
  const swayClock = { t: 0, amount: 1 };
  let lastFrameMs = performance.now();

  // Smoothness first: if this machine misses frames, draw the 3D a little coarser until it doesn't
  const pace = { ratio: renderer.getPixelRatio(), time: 0, frames: 0, slow: 0 };
  function keepPace(dt) {
    if (dt > 0.07 || !canPick) { pace.time = pace.frames = 0; return; } // loading, travelling, a hidden tab or a one-off stall
    pace.time += dt;
    if (++pace.frames < 60) return;
    const average = pace.time / pace.frames;
    pace.time = pace.frames = 0;
    pace.slow = average > 0.0195 ? pace.slow + 1 : 0;
    if (pace.slow > 1 && pace.ratio > 0.75) {
      pace.slow = 0;
      pace.ratio = Math.max(0.75, pace.ratio * 0.88);
      renderer.setPixelRatio(pace.ratio);
    }
  }

  function animate(stamp) {
    requestAnimationFrame(animate);
    // Time-based so the motion is the same speed at 30, 60 or 144 Hz
    // The display's own timestamp: reading the clock here instead would jitter with load and make motion judder
    const nowMs = stamp || performance.now();
    const frames = Math.min(Math.max(0, nowMs - lastFrameMs) / (1000 / 60), 6);
    const dtSec = Math.max(0, nowMs - lastFrameMs) / 1000;
    lastFrameMs = nowMs;
    keepPace(dtSec);
    const ease = (k) => 1 - Math.pow(1 - k, frames);
    swayClock.t += 0.014 * frames;
    const damp = ease(0.065);
    camState.x = THREE.MathUtils.lerp(camState.x, desiredState.x, damp);
    camState.y = THREE.MathUtils.lerp(camState.y, desiredState.y, damp);
    camState.z = THREE.MathUtils.lerp(camState.z, desiredState.z, damp);
    const yawBefore = camState.yaw;
    camState.yaw = THREE.MathUtils.lerp(camState.yaw, desiredState.yaw, damp);
    camState.pitch = THREE.MathUtils.lerp(camState.pitch, desiredState.pitch, damp);
    camState.fov = THREE.MathUtils.lerp(camState.fov, desiredState.fov, ease(0.1));

    if (Math.abs(camera.fov - camState.fov) > 0.01) {
      camera.fov = camState.fov;
      camera.updateProjectionMatrix();
    }

    // Subtle idle breathing sway. It fades out behind an open profile; switching it off at once makes the view jump
    swayClock.amount += ((currentProfile ? 0 : 1) - swayClock.amount) * ease(0.05);
    const idleMult = swayClock.amount;
    const swayY = Math.sin(swayClock.t * 1.1) * 0.025 * idleMult;
    const swayYaw = Math.sin(swayClock.t * 0.65) * 0.008 * idleMult;
    const swayPitch = Math.cos(swayClock.t * 0.85) * 0.005 * idleMult;

    camera.position.set(camState.x, camState.y + swayY, camState.z);
    look.yaw = THREE.MathUtils.lerp(look.yaw, look.goalYaw, ease(0.12));
    look.pitch = THREE.MathUtils.lerp(look.pitch, look.goalPitch, ease(0.12));
    const near = focusedSide && pointer && !calm;
    drift.x = THREE.MathUtils.lerp(drift.x, near ? pointer.x / window.innerWidth - 0.5 : 0, ease(0.04));
    drift.y = THREE.MathUtils.lerp(drift.y, near ? pointer.y / window.innerHeight - 0.5 : 0, ease(0.04));
    const turning = calm || !frames ? 0 : THREE.MathUtils.clamp((camState.yaw - yawBefore) / frames * 1.6, -0.045, 0.045);
    drift.roll = THREE.MathUtils.lerp(drift.roll, turning, ease(0.06));
    euler.set(
      camState.pitch + swayPitch + look.pitch - drift.y * 0.07,
      camState.yaw + swayYaw + look.yaw - drift.x * 0.09,
      drift.roll, 'YXZ'
    );
    camera.quaternion.setFromEuler(euler);

    // Drift dust particles
    const posAttr = dustGeo.attributes.position;
    for (let i = 0; i < dustCount; i++) {
      let py = posAttr.getY(i) + dustSpeeds[i] * frames;
      if (py > 8.0) py = 0.4;
      posAttr.setY(i, py);
      posAttr.setX(i, posAttr.getX(i) + Math.sin(swayClock.t + i) * 0.0008 * frames);
    }
    posAttr.needsUpdate = true;

    if (canPick && !currentProfile && !isDragging) {
      if (pointer) updateHover(pointer.x, pointer.y); else hoveredProfile = null;
    }
    cards.update(dtSec, hoveredProfile, focusedSide);
    gate.update();
    sky.update(dtSec);
    if (nowMs < shadowsDirtyUntil) renderer.shadowMap.needsUpdate = true;
    renderer.render(scene, camera);
  }

  animate();
})();
