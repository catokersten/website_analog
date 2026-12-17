/* FLASHBACK-96 · 5C · go outside
   A real 15-minute lock. The end time is stored as a timestamp, every route
   is checked against it, other tabs are kept in sync, and there is no skip. */
(function () {
  const { $, formatClock } = FB.util;

  const TIPS = [
    'Go take a walk. The film will wait.',
    'Look up. Find a cloud shaped like something.',
    'Count five different greens.',
    'Notice three sounds you hadn\'t heard before.',
    'Breathe in for 4… and out for 6.',
    'Say hi to a dog. (Ask the human first.)',
    'Phone in your pocket. Yes, really.',
    'Find the oldest-looking tree nearby.',
    'Squint at the sun-ish sky. Not at the sun.',
  ];
  let tipIndex = 0, tipTimer = null, wasLocked = false;

  const isLocked = () => {
    const until = FB.store.state.outsideUntil;
    return !!until && Date.now() < until;
  };

  async function ask() {
    const ok = await FB.fx.confirm({
      title: 'Going outside?',
      body: 'The camera will lock for <b>15 minutes</b>. No skip button, no sneaking back — not even with a refresh. Your film keeps developing while you\'re away.',
      yes: 'I\'m going out',
      no: 'not yet',
    });
    if (ok) start();
  }

  function start() {
    FB.store.set({ outsideUntil: Date.now() + FB.config.OUTSIDE_MS });
    FB.audio.sfx('lock');
    FB.app.go('outside');
  }

  function enter() {
    document.body.classList.add('is-outside');
    FB.audio.setDuck(0.4);
    tipIndex = Math.floor(Math.random() * TIPS.length);
    setTip(false);
    clearInterval(tipTimer);
    tipTimer = setInterval(() => setTip(true), 9000);
    wasLocked = isLocked();
    tick();
  }
  function leave() {
    document.body.classList.remove('is-outside');
    FB.audio.setDuck(1);
    clearInterval(tipTimer);
  }
  function setTip(animate) {
    const el = $('#outside-tip');
    el.textContent = TIPS[tipIndex++ % TIPS.length];
    if (animate) { el.classList.remove('is-swap'); void el.offsetWidth; el.classList.add('is-swap'); }
  }

  function tick() {
    if (FB.app.current !== 'outside') {
      // a lock started in another tab (or restored) must take over this one too
      if (isLocked()) FB.app.go('outside');
      return;
    }
    const locked = isLocked();
    const left = Math.max(0, (FB.store.state.outsideUntil || 0) - Date.now());
    $('#outside-time').textContent = formatClock(left);
    $('#btn-back-inside').hidden = locked;
    $('#outside-fine').hidden = !locked;
    $('#outside-title').textContent = locked ? 'See you when you\'re back.' : 'Welcome back! ☀';
    if (locked) document.title = `${formatClock(left)} · gone outside · FLASHBACK-96`;
    if (wasLocked && !locked) FB.audio.sfx('ready');
    wasLocked = locked;
  }

  function comeBack() {
    if (isLocked()) return;
    FB.store.set({ outsideUntil: null });
    FB.app.go('develop');
  }

  function init() {
    $('#btn-back-inside').addEventListener('click', comeBack);
  }

  FB.outside = { init, ask, start, enter, leave, tick, isLocked };
})();
