/* FLASHBACK-96 · 5B · a very short book
   An original short story, paged like a worn paperback.
   Arrows / buttons / swipe to turn pages; your place is remembered. */
(function () {
  const { $, $$ } = FB.util;

  const TITLE = 'The Roll in the Kitchen Drawer';
  const CHAPTERS = [
    {
      title: 'i. the drawer',
      body: [
        'There is a drawer in every kitchen that nobody organises. Ours held dead batteries, birthday candles bent into question marks, three keys to doors we no longer owned, and — wedged at the very back, under a takeaway menu from a restaurant that closed years ago — a yellow disposable camera.',
        'The little window on top said 27. Twenty-seven pictures taken. Nine left. Nobody remembered taking any of them.',
      ],
    },
    {
      title: 'ii. the argument',
      body: [
        'My mother turned it over in her hands like an egg. "That\'s from the summer at the lake," she said, and then, less sure: "Or the summer after."',
        'My brother said it was definitely his. My father said it was definitely not worth the money to develop. That settled it, of course. When a family disagrees about something that costs eleven euros, the only honest thing to do is find out.',
      ],
    },
    {
      title: 'iii. the shop',
      body: [
        'The photo shop on the corner still had a sign that said ONE-HOUR PHOTO, though the man behind the counter laughed when I asked. "One week," he said. "We send it away now. Hardly anybody does this anymore."',
        'He held the camera up to the light, as if he could see through the plastic. "Twenty-seven," he read. "You want to finish the roll first? Nine frames is a lot to waste."',
        'I hadn\'t thought of that. I took the camera back.',
      ],
    },
    {
      title: 'iv. choosing',
      body: [
        'So for a week I carried it around and tried to be worthy of nine pictures.',
        'It is a strange thing, choosing. With a phone you take forty photos of a sandwich and keep none of them. With nine frames you stand in front of the sandwich and ask it serious questions. Is this a moment? Will I want this later? Is the light right?',
        'Mostly the answer was no. I put the camera back in my pocket and simply looked.',
      ],
    },
    {
      title: 'v. looking',
      body: [
        'I looked at the bus driver who waved every single passenger on, even the ones who didn\'t wave back. I looked at the old woman on the third floor across the street, who watered her balcony geraniums at exactly six. I looked at my brother asleep on the sofa with the cat folded on his chest like a loaf of bread.',
        'That one I took. Click — and then the gritty, satisfying sound of the wheel under my thumb. Eight left.',
      ],
    },
    {
      title: 'vi. the last frame',
      body: [
        'The rest went slowly. A puddle with the whole sky in it. My mother\'s hands, floury, refusing to stop kneading for a "silly photo". A friend laughing so hard she had to sit down on the curb. The geranium woman, who saw me and, after a long moment, raised her watering can like a toast.',
        'On the last frame the wheel stopped turning. The camera made no sound at all, which is the sound a finished thing makes.',
      ],
    },
    {
      title: 'vii. waiting',
      body: [
        'Then the waiting. A week is a long time when you know there are pictures in the world that you have not seen. I caught myself imagining them: blurry, overexposed, my thumb in the corner of every one.',
        'But waiting has a shape, it turns out. It is the space where you remember. I remembered more about that week than about whole months I have photographed in perfect, instant detail.',
      ],
    },
    {
      title: 'viii. the envelope',
      body: [
        'The envelope was thinner than I expected. Twenty-seven pictures of a lake I had never seen, of people I half-recognised: my parents, impossibly young, squinting into the sun. A boy on a jetty holding up a fish the size of a finger, proud as a king. My brother, age four.',
        'And then nine more, on the same paper, in the same soft grain: a bus driver, a balcony, a puddle, a laugh.',
      ],
    },
    {
      title: 'ix. the table',
      body: [
        'We spread them out on the kitchen table and the two summers mixed together until it was hard to tell which was which. Maybe that is the whole point of film. It doesn\'t care what year it is. It only cares that the light was there, and that someone thought it was worth a frame.',
        'My father, who had said it was not worth the money, asked for copies of eleven of them.',
      ],
    },
  ];

  // pages: cover, chapters…, end
  const PAGES = [{ type: 'cover' }, ...CHAPTERS.map((c) => ({ type: 'text', ...c })), { type: 'end' }];
  let page = 0, turning = false;

  function renderPage(el, i) {
    const p = PAGES[i];
    el.className = 'page';
    if (p.type === 'cover') {
      el.classList.add('page--cover');
      el.innerHTML = `
        <span class="cover__badge">only<br>9 pages!</span>
        <div class="cover__art" aria-hidden="true"></div>
        <h1>${TITLE}</h1>
        <p class="cover__by">a very short story to read while your film develops</p>
        <p class="cover__by" style="font-size:.9rem;opacity:.8">→ tap next to open</p>`;
    } else if (p.type === 'end') {
      el.classList.add('page--end');
      el.innerHTML = `
        <h2>THE END</h2>
        <p>Your own roll is still in the chemicals.<br>Good things take time.</p>
        <button class="btn btn--acid" type="button" data-book-back>back to the darkroom</button>
        <button class="btn btn--small" type="button" data-book-restart>read it again</button>`;
      el.querySelector('[data-book-back]').addEventListener('click', () => FB.app.go('develop'));
      el.querySelector('[data-book-restart]').addEventListener('click', () => goTo(0));
    } else {
      el.innerHTML = `<p class="page__chapter">${p.title}</p>` + p.body.map((t, k) => `<p${k === 0 ? ' class="lead"' : ''}>${t}</p>`).join('') +
        `<span class="page__num">— ${i} —</span>`;
    }
  }

  function updateChrome() {
    $('#book-count').textContent = `${page + 1} / ${PAGES.length}`;
    $('#book-prev').disabled = page === 0;
    $('#book-next').disabled = page === PAGES.length - 1;
    $$('#book-dots i').forEach((d, i) => d.classList.toggle('is-on', i === page));
  }

  function goTo(i) {
    if (turning || i < 0 || i >= PAGES.length || i === page) return;
    const forward = i > page;
    const current = $('#book-page');
    // a snapshot of the old page flips away on top of the new one
    const ghost = current.cloneNode(true);
    ghost.removeAttribute('id');
    ghost.classList.add('page-turn');
    if (!forward) ghost.classList.add('is-back');
    ghost.style.position = 'absolute';
    current.parentNode.appendChild(ghost);
    turning = true;
    page = i;
    FB.store.set({ bookPage: page });
    renderPage(current, page);
    updateChrome();
    FB.audio.sfx('page');
    const cleanup = () => { ghost.remove(); turning = false; };
    ghost.addEventListener('animationend', cleanup, { once: true });
    setTimeout(cleanup, 900);
  }

  function init() {
    const dots = $('#book-dots');
    PAGES.forEach(() => dots.appendChild(document.createElement('i')));
    $('#book-prev').addEventListener('click', () => goTo(page - 1));
    $('#book-next').addEventListener('click', () => goTo(page + 1));
    document.addEventListener('keydown', (e) => {
      if (FB.app.current !== 'book' || !$('#modal').hidden) return;
      if (e.key === 'ArrowRight' || e.key === 'PageDown') { e.preventDefault(); goTo(page + 1); }
      if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); goTo(page - 1); }
    });
    let sx = 0, sy = 0;
    const book = $('#book');
    book.addEventListener('touchstart', (e) => { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
    book.addEventListener('touchend', (e) => {
      const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy;
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) goTo(page + (dx < 0 ? 1 : -1));
    });
  }

  function enter() {
    page = Math.min(FB.store.state.bookPage || 0, PAGES.length - 1);
    renderPage($('#book-page'), page);
    updateChrome();
  }

  FB.book = { init, enter, leave() {} };
})();
