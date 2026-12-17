/* FLASHBACK-96 · 4 · developing
   A random 10–15 minute development, stored as absolute timestamps so the
   countdown survives refreshes, closed tabs and wandering off to play Snake. */
(function () {
  const { $, $$, rand, formatClock } = FB.util;
  const C = FB.config;

  const MESSAGES = [
    'Your memories are developing…',
    'Good things take time.',
    'You can\'t rush a roll of film.',
    'Go do something offline for a while.',
    'Shhh… the chemicals are working.',
    'Somewhere, a silver crystal is turning dark.',
    'No peeking. Seriously.',
    'Stop bath. Fixer. Patience.',
    'Waiting is half the fun. (The other half is the photos.)',
  ];
  let msgIndex = 0, msgTimer = null, readyAnnounced = false, bubbleTimer = null;

  function start() {
    const now = Date.now();
    const dur = Math.round(rand(C.DEV_MIN_MS, C.DEV_MAX_MS));
    FB.store.set({ phase: 'developing', devStart: now, devEnd: now + dur });
    readyAnnounced = false;
    FB.audio.sfx('develop');
    FB.app.go('develop');
  }

  const remaining = () => Math.max(0, (FB.store.state.devEnd || 0) - Date.now());
  const isReady = () => FB.store.state.phase === 'developing' && FB.store.state.devEnd && Date.now() >= FB.store.state.devEnd;

  function enter() {
    const s = FB.store.state;
    $('#dev-roll').textContent = '#' + String(parseInt(s.rollId || '0', 36) % 1000).padStart(3, '0');
    msgIndex = Math.floor(Math.random() * 3);
    setMessage(false);
    clearInterval(msgTimer);
    msgTimer = setInterval(() => setMessage(true), 7000);
    clearInterval(bubbleTimer);
    bubbleTimer = setInterval(() => { if (!isReady() && Math.random() < 0.5) FB.audio.sfx('bubble'); }, 2600);
    tick();
  }
  function leave() { clearInterval(msgTimer); clearInterval(bubbleTimer); }

  function setMessage(animate) {
    const el = $('#dev-message');
    if (isReady()) { el.textContent = 'Ta-da! Your prints are ready.'; return; }
    el.textContent = MESSAGES[msgIndex % MESSAGES.length];
    msgIndex++;
    if (animate) { el.classList.remove('is-swap'); void el.offsetWidth; el.classList.add('is-swap'); }
  }

  /** Called ~4×/second by the app's global ticker, on every screen. */
  function tick() {
    const s = FB.store.state;
    if (s.phase !== 'developing') return;
    const left = remaining();
    const total = Math.max(1, s.devEnd - s.devStart);
    const pct = Math.min(100, ((total - left) / total) * 100);
    const ready = left <= 0;

    // develop screen
    if (FB.app.current === 'develop') {
      $('#dev-time').textContent = formatClock(left);
      $('#dev-fill').style.width = pct.toFixed(2) + '%';
      $('#dev-progress').setAttribute('aria-valuenow', Math.round(pct));
      document.querySelector('.tray').style.setProperty('--dev', (pct / 100).toFixed(3));
      $('#dev-ready').hidden = !ready;
      $('#dev-clock-label').textContent = ready ? 'done! dry and ready.' : 'left in the chemicals';
      $('#screen-develop').classList.toggle('is-ready', ready);
      if (ready && $('#dev-message').textContent.indexOf('Ta-da') !== 0) setMessage(false);
    }
    // mini status line on activity screens
    $$('[data-dev-mini]').forEach((el) => {
      el.innerHTML = ready ? '★ your photos are ready! ★' : `photos ready in <b>${formatClock(left)}</b>`;
    });

    document.title = ready ? '★ Photos ready! · FLASHBACK-96' : `${formatClock(left)} · developing · FLASHBACK-96`;

    if (ready && !readyAnnounced) {
      readyAnnounced = true;
      FB.audio.sfx('ready');
      if (FB.app.current === 'snake' || FB.app.current === 'book') {
        FB.fx.toast('📸 Your photos are developed!', { actionLabel: 'SEE THEM', onAction: openAlbum, duration: 0 });
      }
    }
  }

  function openAlbum() {
    if (!isReady()) return;
    FB.store.set({ phase: 'album' });
    FB.app.go('album');
  }

  function init() {
    $('#btn-see-photos').addEventListener('click', openAlbum);
    $$('#screen-develop [data-go]').forEach((b) => b.addEventListener('click', () => {
      const where = b.dataset.go;
      if (where === 'outside') FB.outside.ask();
      else FB.app.go(where, { push: true });
    }));
    $$('[data-back]').forEach((b) => b.addEventListener('click', () => FB.app.go('develop')));
  }

  FB.develop = { init, start, enter, leave, tick, isReady, openAlbum };
})();
