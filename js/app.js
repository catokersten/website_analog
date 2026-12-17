/* FLASHBACK-96 · app shell
   - a guarded router: every navigation is checked against the session phase
     and the "go outside" lock, so the URL hash, the back button, a refresh or
     another tab can never sneak around the rules
   - one global ticker driving every countdown from stored timestamps */
(function () {
  const { $ } = FB.util;
  const MODULES = {
    intro: FB.intro, camera: FB.camera, develop: FB.develop,
    snake: FB.snake, book: FB.book, outside: FB.outside, album: FB.album,
  };
  const THEME = { intro: '#000000', camera: '#A47FF1', develop: '#0476A8', snake: '#F043B6', book: '#A47FF1', outside: '#A47FF1', album: '#0FD9C3' };

  let current = null, navigating = false, queued = null;

  /** Where is the user actually allowed to be right now? */
  function resolve(requested) {
    const s = FB.store.state;
    if (FB.outside.isLocked()) return 'outside';
    switch (s.phase) {
      case 'camera': return 'camera';
      case 'developing':
        if (['develop', 'snake', 'book'].includes(requested)) return requested;
        if (requested === 'outside' && s.outsideUntil) return 'outside'; // lock over, show "welcome back"
        return 'develop';
      case 'album': return 'album';
      default: return 'intro';
    }
  }

  function syncHash(target, push) {
    const h = '#' + target;
    if (location.hash === h) return;
    try {
      if (push) history.pushState({ s: target }, '', h);
      else history.replaceState({ s: target }, '', h);
    } catch (e) { /* some file:// setups refuse history writes — fine */ }
  }

  async function go(requested, opts = {}) {
    if (navigating) { queued = [requested, opts]; return; }
    const target = resolve(requested);
    if (target === current) { syncHash(target, false); return; }
    navigating = true;
    const { transition = 'wipe', push = false } = opts;

    const swap = async () => {
      if (current) {
        try { MODULES[current].leave && MODULES[current].leave(); } catch (e) { console.warn(e); }
        $(`#screen-${current}`).classList.remove('is-active', 'is-entering');
      }
      current = target;
      FB.fx.hideToast();
      const el = $(`#screen-${target}`);
      el.classList.add('is-active');
      document.body.classList.toggle('is-colorful', target !== 'intro');
      const meta = document.querySelector('meta[name="theme-color"]');
      if (meta) meta.setAttribute('content', THEME[target]);
      window.scrollTo(0, 0);
      syncHash(target, push);
      if (!['develop', 'snake', 'book', 'outside'].includes(target)) document.title = target === 'album' ? 'Your roll · FLASHBACK-96' : 'FLASHBACK-96 · a slightly broken camera';
      try { MODULES[target].enter && (await MODULES[target].enter()); } catch (e) { console.error(e); }
      if (transition === 'pop') {
        el.classList.add('is-entering');
        setTimeout(() => el.classList.remove('is-entering'), 800);
      }
    };

    try {
      if (!current || transition === 'none' || transition === 'pop') await swap();
      else await FB.fx.wipe(swap);
    } finally {
      navigating = false;
    }
    if (queued) { const [r, o] = queued; queued = null; go(r, o); }
  }

  function tick() {
    FB.develop.tick();
    FB.outside.tick();
  }

  async function boot() {
    // overlays that must sit above every screen live directly in <body>
    ['#lightbox', '#rewind'].forEach((sel) => document.body.appendChild($(sel)));
    FB.fx.initGrain();
    FB.fx.initFlowers();
    FB.fx.initButtonSounds();
    FB.audio.init();
    FB.audio.bindUI();
    [FB.camera, FB.develop, FB.snake, FB.book, FB.outside, FB.album].forEach((m) => m.init());

    // tidy up any inconsistent leftovers from an older session
    const s = FB.store.state;
    if (s.phase !== 'developing' && s.outsideUntil) FB.store.set({ outsideUntil: null });
    if (s.phase === 'developing' && !s.devEnd) FB.store.set({ phase: 'camera' });

    window.addEventListener('popstate', () => go(location.hash.slice(1), { transition: 'none' }));
    window.addEventListener('hashchange', () => go(location.hash.slice(1), { transition: 'none' }));
    // keep several open tabs in agreement (e.g. the outside lock, a restart)
    window.addEventListener('storage', (e) => {
      if (e.key !== 'fb96:state') return;
      FB.store.reload();
      go(current, { transition: 'none' });
    });

    const requested = FB.store.state.outsideUntil ? 'outside' : location.hash.slice(1);
    await go(requested, { transition: 'none' });
    tick();
    setInterval(tick, 250);
  }

  FB.app = { go, get current() { return current; } };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
