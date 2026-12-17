/* FLASHBACK-96 · 2/3 · the camera
   Live viewfinder via MediaDevices.getUserMedia, real captures saved to
   IndexedDB, and a sticky shutter that fires a random 1–15 frame burst. */
(function () {
  const { $, sleep, randInt, pick, canvasToBlob } = FB.util;
  const C = FB.config;

  let stream = null, facing = 'user', busy = false, count = 0, starting = false;
  let els = null, wheelRot = 0, burstTimer = null;

  function q() {
    if (els) return els;
    els = {
      screen: $('#screen-camera'), vf: $('#viewfinder'), video: $('#video'),
      take: $('#btn-take'), shutter: $('#btn-shutter'), flip: $('#btn-flip'),
      develop: $('#btn-develop'), count: $('#film-count'), lcd: $('.lcd'),
      wheel: $('#advance-wheel'), strip: $('#filmstrip'), msg: $('#vf-msg'),
      blink: $('#vf-blink'), burst: $('#burst'), rollfull: $('#rollfull'), rewind: $('#rewind'),
    };
    return els;
  }

  /* ------------------------------------------------------------- lifecycle */
  async function enter() {
    q();
    if (!FB.store.state.rollId) FB.store.set({ rollId: Date.now().toString(36) });
    count = await FB.store.countRoll(FB.store.state.rollId);
    buildFilmstrip();
    render();
  }
  function leave() { stopStream(); }

  function init() {
    q();
    els.take.addEventListener('click', startCamera);
    els.shutter.addEventListener('click', onShutter);
    els.flip.addEventListener('click', flipCamera);
    els.develop.addEventListener('click', onDevelop);
    // keyboard: space / enter fires the shutter when the camera is live
    document.addEventListener('keydown', (e) => {
      if (FB.app.current !== 'camera' || !stream) return;
      if ((e.code === 'Space' || e.key === ' ') && !e.repeat && document.activeElement !== els.develop) {
        e.preventDefault(); onShutter();
      }
    });
    document.addEventListener('visibilitychange', () => {
      // free the webcam light when the tab is hidden; offer it back on return
      if (document.hidden && stream && !busy) { stopStream(); render(); }
    });
  }

  /* ---------------------------------------------------------- camera feed */
  async function startCamera() {
    if (starting) return;
    hideMsg();
    if (!window.isSecureContext) return showError('insecure');
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return showError('unsupported');
    starting = true;
    els.take.classList.add('is-loading');
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: facing }, width: { ideal: 1600 }, height: { ideal: 1200 } },
        audio: false,
      });
    } catch (err) {
      starting = false;
      els.take.classList.remove('is-loading');
      return showError(err && err.name);
    }
    els.video.srcObject = stream;
    try { await els.video.play(); } catch (e) { /* autoplay muted video is allowed */ }
    await waitForFrames();
    starting = false;
    els.take.classList.remove('is-loading');

    const settings = stream.getVideoTracks()[0].getSettings ? stream.getVideoTracks()[0].getSettings() : {};
    // laptops report no facingMode — treat them as selfie cams (mirrored, like a mirror)
    const isFront = settings.facingMode ? settings.facingMode === 'user' : facing === 'user';
    els.vf.classList.toggle('is-mirrored', isFront);
    els.vf.classList.add('is-live');
    FB.audio.sfx(count === 0 ? 'filmLoad' : 'advance');
    render();

    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      els.flip.hidden = devices.filter((d) => d.kind === 'videoinput').length < 2;
    } catch (e) { els.flip.hidden = true; }
  }

  function waitForFrames() {
    return new Promise((resolve) => {
      const v = els.video;
      if (v.readyState >= 2 && v.videoWidth) return resolve();
      const done = () => { v.removeEventListener('loadeddata', done); resolve(); };
      v.addEventListener('loadeddata', done);
      setTimeout(done, 3000);
    });
  }

  function stopStream() {
    if (stream) stream.getTracks().forEach((t) => t.stop());
    stream = null;
    if (els) { els.video.srcObject = null; els.vf.classList.remove('is-live'); }
  }

  async function flipCamera() {
    if (busy) return;
    facing = facing === 'user' ? 'environment' : 'user';
    stopStream();
    await startCamera();
  }

  const ERRORS = {
    NotAllowedError: ['Camera says no 🙈', 'Access was blocked. Click the camera icon in your address bar (or your browser settings), allow the camera, then try again.'],
    SecurityError: ['Camera says no 🙈', 'Access was blocked. Allow the camera for this page in your browser settings, then try again.'],
    NotFoundError: ['No camera found', 'This device doesn\'t seem to have a camera plugged in. Connect one and try again.'],
    OverconstrainedError: ['Lens mismatch', 'That camera couldn\'t be opened with these settings. Try flipping, or try again.'],
    NotReadableError: ['Camera is busy', 'Another app (a video call?) is using your camera. Close it and try again.'],
    AbortError: ['Camera hiccup', 'Something interrupted the camera. Give it another go.'],
    insecure: ['Needs a secure page', 'Browsers only allow camera access on <b>https://</b> or <b>localhost</b>. Run the site with VS Code\'s Live Server (see README).'],
    unsupported: ['Camera not supported', 'This browser can\'t access cameras. Try a recent Chrome, Firefox, Safari or Edge.'],
  };
  function showError(name) {
    const [title, body] = ERRORS[name] || ['Camera trouble', 'Something went wrong opening the camera. Try again?'];
    FB.audio.sfx('error');
    els.take.hidden = true;
    els.msg.innerHTML = `<h3>${title}</h3><p>${body}</p>`;
    const retry = document.createElement('button');
    retry.className = 'btn btn--small btn--acid';
    retry.type = 'button';
    retry.textContent = 'TRY AGAIN';
    retry.addEventListener('click', () => { hideMsg(); startCamera(); });
    els.msg.appendChild(retry);
    els.msg.hidden = false;
  }
  function hideMsg() { els.msg.hidden = true; render(); }

  /* -------------------------------------------------------------- shutter */
  /** The stuck shutter: usually 1, often a few, sometimes a full jam. */
  function rollBurst() {
    const r = Math.random();
    if (r < 0.38) return 1;
    if (r < 0.72) return randInt(2, 5);
    if (r < 0.92) return randInt(6, C.BURST_MAX - 1);
    return C.BURST_MAX;
  }

  async function onShutter() {
    if (busy || !stream || count >= C.FILM_CAPACITY) return;
    busy = true;
    const wanted = rollBurst();
    const n = Math.min(wanted, C.FILM_CAPACITY - count);
    els.shutter.classList.remove('is-release');
    els.shutter.classList.add('is-stuck');
    els.develop.disabled = true;
    showBurst(0, n, wanted);

    for (let i = 0; i < n; i++) {
      try {
        await captureFrame(count + 1);
      } catch (e) {
        console.warn('[camera] capture failed', e);
        FB.fx.toast('The film jammed for real. Try again?');
        break;
      }
      count++;
      FB.audio.sfx('shutter');
      blink();
      advanceWheel();
      updateCounter(true);
      showBurst(i + 1, n, wanted);
      if (i < n - 1) await sleep(randInt(90, 280)); // irregular, like a misbehaving spring
    }
    FB.audio.sfx('advance');

    els.shutter.classList.remove('is-stuck');
    void els.shutter.offsetWidth;
    els.shutter.classList.add('is-release');
    busy = false;
    finishBurst(n, wanted);
    render();
  }

  async function captureFrame(index) {
    const v = els.video;
    const vw = v.videoWidth, vh = v.videoHeight;
    if (!vw || !vh) throw new Error('no video frame');
    const scale = Math.min(1, C.PHOTO_MAX_EDGE / Math.max(vw, vh));
    const w = Math.round(vw * scale), h = Math.round(vh * scale);
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    const g = canvas.getContext('2d');
    if (els.vf.classList.contains('is-mirrored')) { g.translate(w, 0); g.scale(-1, 1); }
    g.drawImage(v, 0, 0, w, h);
    const blob = await canvasToBlob(canvas, 'image/jpeg', C.PHOTO_QUALITY);
    const rollId = FB.store.state.rollId;
    await FB.store.addPhoto({ id: `${rollId}-${String(index).padStart(2, '0')}`, rollId, index, blob, w, h, takenAt: Date.now() });
  }

  function blink() {
    els.blink.classList.remove('is-on');
    void els.blink.offsetWidth;
    els.blink.classList.add('is-on');
  }
  function advanceWheel() {
    wheelRot += randInt(28, 46);
    els.wheel.style.setProperty('--rot', wheelRot + 'deg');
  }

  function showBurst(done, n, wanted) {
    clearTimeout(burstTimer);
    els.burst.classList.remove('is-leaving');
    if (done === 0) { els.burst.innerHTML = '<span>click…</span>'; return; }
    const big = done >= 6;
    els.burst.innerHTML = `<span class="${big ? 'is-big' : ''}">×${done}</span>`;
  }
  function finishBurst(n, wanted) {
    let text;
    if (n < wanted) text = `out of film! ×${n}`;
    else if (n === 1) text = pick(['click.', 'just one. huh.', 'behaving today', 'one. nice.']);
    else if (n <= 5) text = pick([`oops ×${n}`, `it stuck ×${n}`, `whoops ×${n}`, `bonus ×${n}`]);
    else if (n < C.BURST_MAX) text = pick([`JAMMED! ×${n}`, `STUCK!! ×${n}`, `chaos ×${n}`]);
    else text = `FULL JAM!!! ×${n}`;
    els.burst.innerHTML = `<span class="${n >= 6 ? 'is-big' : ''}">${text}</span>`;
    burstTimer = setTimeout(() => els.burst.classList.add('is-leaving'), 1800);
  }

  /* ------------------------------------------------------------ rendering */
  function buildFilmstrip() {
    if (els.strip.children.length) return;
    for (let i = 0; i < C.FILM_CAPACITY; i++) {
      const f = document.createElement('span');
      f.className = 'frame';
      els.strip.appendChild(f);
    }
  }
  function updateCounter(bump) {
    els.count.textContent = `${String(count).padStart(2, '0')}/${C.FILM_CAPACITY}`;
    if (bump) { els.lcd.classList.remove('is-bump'); void els.lcd.offsetWidth; els.lcd.classList.add('is-bump'); }
    Array.from(els.strip.children).forEach((f, i) => {
      f.classList.toggle('is-exposed', i < count);
      f.classList.toggle('is-next', i === count);
    });
  }
  function render() {
    if (!els) return;
    const full = count >= C.FILM_CAPACITY;
    updateCounter(false);
    els.take.hidden = !!stream || !els.msg.hidden;
    els.shutter.disabled = !stream || full || busy;
    els.develop.disabled = count === 0 || busy;
    els.develop.classList.toggle('is-urgent', full);
    els.rollfull.hidden = !full;
    if (!stream) els.flip.hidden = true;
  }

  /* ------------------------------------------------------------- develop */
  async function onDevelop() {
    if (busy || count === 0) return;
    if (count < C.FILM_CAPACITY) {
      const left = C.FILM_CAPACITY - count;
      const ok = await FB.fx.confirm({
        title: 'Develop now?',
        body: `You've shot <b>${count}/${C.FILM_CAPACITY}</b>. The other ${left} frame${left === 1 ? '' : 's'} will stay blank forever. Development takes 10–15 minutes, and there's no peeking.`,
        yes: 'develop it',
        no: 'keep shooting',
      });
      if (!ok) return;
    }
    stopStream();
    els.rewind.hidden = false;
    FB.audio.sfx('rewind');
    await sleep(1700);
    els.rewind.hidden = true;
    FB.develop.start();
  }

  FB.camera = { init, enter, leave };
})();
