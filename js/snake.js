/* FLASHBACK-96 · 5A · Snake
   Classic rules, 90s pixel palette. Keyboard (arrows / WASD / space),
   swipe gestures and an on-screen D-pad. */
(function () {
  const { $, $$ } = FB.util;
  const N = 18;                    // grid cells per side
  const COLORS = {
    bgA: '#1f1147', bgB: '#25145a', wall: '#0FD9C3',
    body: ['#D5F305', '#b9d400'], head: '#F043B6', eye: '#1B1035',
    petal: '#F043B6', petal2: '#A47FF1', center: '#D5F305',
  };

  let canvas, g, cell = 20, dpr = 1;
  let snake, dir, queue, food, score, best, speed, timer = null, state = 'idle'; // idle | running | paused | over

  function init() {
    canvas = $('#snake-canvas');
    g = canvas.getContext('2d');
    best = FB.store.state.snakeBest || 0;

    $('#snake-start').addEventListener('click', () => (state === 'paused' ? resume() : newGame()));
    $('#snake-pause').addEventListener('click', togglePause);
    $$('.dpad__btn[data-dir]').forEach((b) => {
      const press = (e) => { e.preventDefault(); turn(b.dataset.dir); b.classList.add('is-press'); setTimeout(() => b.classList.remove('is-press'), 120); };
      b.addEventListener('pointerdown', press);
    });

    document.addEventListener('keydown', (e) => {
      if (FB.app.current !== 'snake' || !$('#modal').hidden) return;
      const map = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', w: 'up', s: 'down', a: 'left', d: 'right', W: 'up', S: 'down', A: 'left', D: 'right' };
      if (map[e.key]) {
        e.preventDefault();
        if (state === 'idle' || state === 'over') newGame();
        turn(map[e.key]);
      } else if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        if (state === 'running' || state === 'paused') togglePause(); else newGame();
      }
    });

    // swipe
    let sx = 0, sy = 0, tracking = false;
    const screen = $('.arcade__screen');
    screen.addEventListener('pointerdown', (e) => { sx = e.clientX; sy = e.clientY; tracking = true; });
    screen.addEventListener('pointerup', (e) => {
      if (!tracking) return; tracking = false;
      const dx = e.clientX - sx, dy = e.clientY - sy;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
      if (state === 'idle' || state === 'over') newGame();
      turn(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'));
    });

    window.addEventListener('resize', () => { if (FB.app.current === 'snake') { resize(); draw(); } });
  }

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    const size = canvas.clientWidth || 360;
    cell = Math.floor((size * dpr) / N);
    canvas.width = canvas.height = cell * N;
    g.imageSmoothingEnabled = false;
  }

  function enter() {
    resize();
    if (!snake) reset();
    updateScores();
    draw();
    if (state === 'running') pause();
    showOverlay();
  }
  function leave() { if (state === 'running') pause(); }

  function reset() {
    snake = [{ x: 6, y: 9 }, { x: 5, y: 9 }, { x: 4, y: 9 }];
    dir = 'right'; queue = []; score = 0; speed = 140;
    placeFood();
  }
  function newGame() {
    reset(); state = 'running';
    hideOverlay(); updateScores(); draw();
    loop();
  }
  function pause() { state = 'paused'; clearTimeout(timer); showOverlay(); }
  function resume() { state = 'running'; hideOverlay(); loop(); }
  function togglePause() {
    if (state === 'running') pause();
    else if (state === 'paused') resume();
    else newGame();
  }

  const OPP = { up: 'down', down: 'up', left: 'right', right: 'left' };
  function turn(d) {
    const last = queue.length ? queue[queue.length - 1] : dir;
    if (d === last || d === OPP[last] || queue.length > 2) return;
    queue.push(d);
  }

  function placeFood() {
    const free = [];
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (!snake.some((s) => s.x === x && s.y === y)) free.push({ x, y });
    food = free[Math.floor(Math.random() * free.length)];
  }

  function loop() {
    clearTimeout(timer);
    if (state !== 'running') return;
    step();
    timer = setTimeout(loop, speed);
  }

  function step() {
    if (queue.length) dir = queue.shift();
    const h = snake[0];
    const nx = h.x + (dir === 'right') - (dir === 'left');
    const ny = h.y + (dir === 'down') - (dir === 'up');
    const eating = food && nx === food.x && ny === food.y;
    const bodyToCheck = eating ? snake : snake.slice(0, -1);
    if (nx < 0 || ny < 0 || nx >= N || ny >= N || bodyToCheck.some((s) => s.x === nx && s.y === ny)) return gameOver();
    snake.unshift({ x: nx, y: ny });
    if (eating) {
      score += 10;
      speed = Math.max(62, speed - 4);
      FB.audio.sfx('eat');
      placeFood();
      updateScores();
    } else snake.pop();
    draw();
  }

  function gameOver() {
    state = 'over';
    clearTimeout(timer);
    FB.audio.sfx('die');
    if (score > best) { best = score; FB.store.set({ snakeBest: best }); }
    updateScores();
    draw(true);
    showOverlay();
  }

  function updateScores() {
    $('#snake-score').textContent = String(score || 0).padStart(3, '0');
    $('#snake-best').textContent = String(best || 0).padStart(3, '0');
  }
  function showOverlay() {
    const o = $('#snake-overlay');
    const msg = $('#snake-msg'), btn = $('#snake-start');
    if (state === 'over') { msg.textContent = score >= best && score > 0 ? `NEW BEST! ${score}` : `GAME OVER · ${score}`; btn.textContent = 'AGAIN!'; }
    else if (state === 'paused') { msg.textContent = 'PAUSED'; btn.textContent = 'RESUME'; }
    else { msg.textContent = 'eat the flowers · don\'t eat yourself'; btn.textContent = 'PRESS START'; }
    o.hidden = false;
  }
  function hideOverlay() { $('#snake-overlay').hidden = true; }

  /* ---------- pixel drawing ---------- */
  function px(x, y, w, h, color) { g.fillStyle = color; g.fillRect(x, y, w, h); }
  function draw(dead) {
    if (!g) return;
    const c = cell;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) px(x * c, y * c, c, c, (x + y) % 2 ? COLORS.bgA : COLORS.bgB);
    // food: a pixel flower
    if (food) {
      const fx = food.x * c, fy = food.y * c, u = c / 5;
      const pulse = (Date.now() / 300) % 2 < 1;
      const pc = pulse ? COLORS.petal : COLORS.petal2;
      px(fx + 2 * u, fy, u, u, pc); px(fx + 2 * u, fy + 4 * u, u, u, pc);
      px(fx, fy + 2 * u, u, u, pc); px(fx + 4 * u, fy + 2 * u, u, u, pc);
      px(fx + u, fy + u, u, u, pc); px(fx + 3 * u, fy + u, u, u, pc);
      px(fx + u, fy + 3 * u, u, u, pc); px(fx + 3 * u, fy + 3 * u, u, u, pc);
      px(fx + 2 * u, fy + 2 * u, u, u, COLORS.center);
    }
    // snake
    snake.forEach((s, i) => {
      const inset = Math.max(1, Math.floor(c * 0.08));
      const col = i === 0 ? COLORS.head : COLORS.body[i % 2];
      px(s.x * c + inset, s.y * c + inset, c - inset * 2, c - inset * 2, dead && i === 0 ? '#ffffff' : col);
      if (i > 0) px(s.x * c + inset, s.y * c + inset, c - inset * 2, Math.max(1, Math.floor(c * 0.15)), 'rgba(255,255,255,.35)');
    });
    // eyes
    const h = snake[0], e = Math.max(2, Math.floor(c / 6));
    const ex = h.x * c, ey = h.y * c;
    const eyes = {
      right: [[c - 2 * e, e * 1.2], [c - 2 * e, c - 2.2 * e]], left: [[e, e * 1.2], [e, c - 2.2 * e]],
      up: [[e * 1.2, e], [c - 2.2 * e, e]], down: [[e * 1.2, c - 2 * e], [c - 2.2 * e, c - 2 * e]],
    }[dir];
    eyes.forEach(([ox, oy]) => px(ex + ox, ey + oy, e, e, COLORS.eye));
  }

  // keep the flower blinking even while paused / idle
  setInterval(() => { if (FB.app && FB.app.current === 'snake' && state !== 'running') draw(state === 'over'); }, 300);

  FB.snake = { init, enter, leave };
})();
