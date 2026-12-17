/* FLASHBACK-96 · visual garnish & shared UI bits
   grain texture, floating flowers, the stripe wipe, toast, confirm modal. */
(function () {
  const { $, rand, randInt, pick, sleep } = FB.util;
  const PALETTE = ['#A47FF1', '#0476A8', '#F043B6', '#0FD9C3', '#D5F305'];
  const reduceMotion = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- grain: a random-noise tile generated once ---------- */
  function makeNoiseTile(size = 180) {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d');
    const img = g.createImageData(size, size);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = Math.random() * 255;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
      img.data[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    return c.toDataURL('image/png');
  }
  function initGrain() {
    const url = `url(${makeNoiseTile()})`;
    $('#grain').style.backgroundImage = url;
    document.documentElement.style.setProperty('--noise', url);
  }

  /* ---------- flowers drifting across the screen ---------- */
  function flowerSVG(petals, petal, center) {
    let s = `<svg viewBox="-50 -50 100 100" xmlns="http://www.w3.org/2000/svg"><g stroke="#1B1035" stroke-width="4">`;
    for (let i = 0; i < petals; i++) {
      s += `<ellipse cx="0" cy="-24" rx="13" ry="22" fill="${petal}" transform="rotate(${(360 / petals) * i})"/>`;
    }
    s += `<circle r="14" fill="${center}"/></g><circle cx="-4" cy="-4" r="4" fill="#fff" opacity=".7"/></svg>`;
    return s;
  }
  function initFlowers() {
    if (reduceMotion) return;
    const layer = $('#flowers');
    const count = window.innerWidth < 640 ? 7 : 13;
    for (let i = 0; i < count; i++) {
      const el = document.createElement('div');
      el.className = 'flower';
      const petalColor = pick(PALETTE);
      let centerColor = pick(PALETTE); if (centerColor === petalColor) centerColor = '#FFF7E6';
      el.innerHTML = flowerSVG(randInt(5, 8), petalColor, centerColor);
      const size = randInt(26, 70);
      const leftToRight = Math.random() < 0.5;
      const y0 = rand(-10, 100), y1 = y0 + rand(-35, 35);
      el.style.setProperty('--s', size + 'px');
      el.style.setProperty('--x0', leftToRight ? '-12vw' : '110vw');
      el.style.setProperty('--x1', leftToRight ? '110vw' : '-12vw');
      el.style.setProperty('--y0', y0 + 'vh');
      el.style.setProperty('--y1', y1 + 'vh');
      el.style.setProperty('--dur', rand(26, 60).toFixed(1) + 's');
      el.style.setProperty('--delay', (-rand(0, 60)).toFixed(1) + 's');
      el.style.setProperty('--spin', (leftToRight ? 1 : -1) * randInt(180, 720) + 'deg');
      layer.appendChild(el);
    }
  }

  /* ---------- stripe wipe between screens ---------- */
  async function wipe(midway) {
    const w = $('#wipe');
    if (reduceMotion) { await midway(); return; }
    w.classList.remove('is-out', 'is-reset');
    void w.offsetWidth;
    w.classList.add('is-in');
    await sleep(430);
    await midway();
    w.classList.add('is-out');
    await sleep(470);
    w.classList.add('is-reset');
    w.classList.remove('is-in', 'is-out');
  }

  /* ---------- toast ---------- */
  let toastTimer = null;
  function toast(html, { actionLabel, onAction, duration = 6000 } = {}) {
    const t = $('#toast');
    t.innerHTML = `<span>${html}</span>`;
    if (actionLabel) {
      const b = document.createElement('button');
      b.className = 'btn btn--small btn--pink';
      b.type = 'button';
      b.textContent = actionLabel;
      b.addEventListener('click', () => { hideToast(); onAction && onAction(); });
      t.appendChild(b);
    }
    t.hidden = false;
    t.style.animation = 'none'; void t.offsetWidth; t.style.animation = '';
    clearTimeout(toastTimer);
    if (duration) toastTimer = setTimeout(hideToast, duration);
  }
  function hideToast() { $('#toast').hidden = true; }

  /* ---------- confirm modal (returns a Promise<boolean>) ---------- */
  function confirm({ title, body, yes = 'yes', no = 'nope' }) {
    return new Promise((resolve) => {
      const m = $('#modal');
      $('#modal-title').textContent = title;
      $('#modal-body').innerHTML = body;
      const yb = $('#modal-yes'), nb = $('#modal-no');
      yb.textContent = yes; nb.textContent = no;
      m.hidden = false;
      const prevFocus = document.activeElement;
      setTimeout(() => yb.focus(), 30);
      const done = (v) => {
        m.hidden = true;
        yb.removeEventListener('click', onYes); nb.removeEventListener('click', onNo);
        m.removeEventListener('click', onBackdrop); document.removeEventListener('keydown', onKey, true);
        FB.audio.sfx('click');
        if (prevFocus && prevFocus.focus) prevFocus.focus();
        resolve(v);
      };
      const onYes = () => done(true), onNo = () => done(false);
      const onBackdrop = (e) => { if (e.target === m) done(false); };
      const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); done(false); } };
      yb.addEventListener('click', onYes); nb.addEventListener('click', onNo);
      m.addEventListener('click', onBackdrop); document.addEventListener('keydown', onKey, true);
    });
  }

  /* little blip on every button press, site-wide */
  function initButtonSounds() {
    document.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b || b.disabled || b.dataset.silent !== undefined) return;
      if (b.id === 'btn-shutter' || b.closest('.dpad') || b.closest('.modal')) return;
      FB.audio.sfx('click');
    });
  }

  FB.fx = { initGrain, initFlowers, wipe, toast, hideToast, confirm, initButtonSounds, reduceMotion };
})();
