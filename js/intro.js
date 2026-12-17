/* FLASHBACK-96 · 1 · the lens sock
   Scroll progress (0 → 1) drives the sock sliding down off the lens.
   At the bottom, we zoom through the glass into the colourful camera. */
(function () {
  const { $, clamp } = FB.util;
  let screen, track, sock, raf = 0, done = false, lastP = 0, lastStepSound = 0;

  function progress() {
    const max = track.offsetHeight - window.innerHeight;
    return max > 0 ? clamp(window.scrollY / max, 0, 1) : 0;
  }

  function update() {
    raf = 0;
    const p = progress();
    screen.style.setProperty('--p', p.toFixed(4));
    // the sock: slides down, sways a little, stretches like knit fabric does
    const sway = Math.sin(p * 10) * 2.2 * (1 - p);
    const stretch = 1 + Math.sin(p * Math.PI) * 0.06;
    const squish = 1 + Math.sin(p * 16) * 0.012;
    sock.style.transform = `translate3d(0, ${(p * 118).toFixed(2)}%, 0) rotate(${sway.toFixed(2)}deg) scale(${squish.toFixed(3)}, ${stretch.toFixed(3)})`;

    // tiny fabric-rub ticks while pulling (throttled)
    const now = performance.now();
    if (Math.abs(p - lastP) > 0.02 && now - lastStepSound > 140 && p < 0.97) {
      FB.audio.sfx('step');
      lastStepSound = now;
    }
    lastP = p;

    if (p >= 0.985 && !done) finish();
  }
  const onScroll = () => { if (!raf) raf = requestAnimationFrame(update); };

  function finish() {
    done = true;
    FB.audio.unlock();
    FB.audio.sfx('lensOpen');
    screen.classList.add('is-opening');
    setTimeout(() => {
      FB.store.set({ phase: 'camera' });
      FB.app.go('camera', { transition: 'pop' });
    }, 1150);
  }

  function enter() {
    screen = $('#screen-intro');
    track = $('.intro__track', screen);
    sock = $('#sock');
    done = false;
    screen.classList.remove('is-opening');
    document.body.classList.add('is-intro');
    if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
    window.scrollTo(0, 0);
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
  }

  function leave() {
    window.removeEventListener('scroll', onScroll);
    window.removeEventListener('resize', onScroll);
    document.body.classList.remove('is-intro');
    if (raf) cancelAnimationFrame(raf), raf = 0;
  }

  FB.intro = { enter, leave };
})();
