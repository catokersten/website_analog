/* FLASHBACK-96 · 7 · the album
   Prints develop one by one onto a craft-desk, scattered and taped.
   Click a print for the big view; download one, or the whole roll as .zip. */
(function () {
  const { $, sleep, mulberry32, hashString, downloadBlob, pad2 } = FB.util;

  let photos = [];        // originals from IndexedDB
  let developed = [];     // [{ blob, url }] filtered prints, same order
  let pending = [];       // resolvers waiting for a print
  let gen = 0;            // generation token: bumps on restart to cancel work
  let lbIndex = -1;

  const fileName = (p) => `flashback96_${FB.store.state.rollId || 'roll'}_${pad2(p.index)}.jpg`;
  const fmtDate = (ts) => { const d = new Date(ts); return `${pad2(d.getDate())}.${pad2(d.getMonth() + 1)}.${String(d.getFullYear()).slice(2)}`; };

  async function enter() {
    const myGen = ++gen;
    releaseUrls();
    photos = await FB.store.getRollPhotos(FB.store.state.rollId);
    if (myGen !== gen) return;
    developed = new Array(photos.length);
    pending = photos.map(() => []);
    document.title = 'Your roll · FLASHBACK-96';

    const grid = $('#prints');
    grid.innerHTML = '';
    $('#album-empty').hidden = photos.length > 0;
    $('#btn-download-all').disabled = photos.length === 0;
    $('#album-meta').textContent = photos.length
      ? `${photos.length} exposure${photos.length === 1 ? '' : 's'} · developed ${fmtDate(FB.store.state.devEnd || Date.now())}`
      : 'nothing on this roll';

    photos.forEach((p, i) => grid.appendChild(makePrint(p, i)));
    developAll(myGen);
  }
  function leave() { closeLightbox(); }

  function makePrint(p, i) {
    const r = mulberry32(hashString(String(p.id)) ^ 0x9e37);
    const el = document.createElement('figure');
    el.className = 'print';
    el.tabIndex = 0;
    el.setAttribute('role', 'button');
    el.setAttribute('aria-label', `Photo ${p.index} — open larger`);
    el.style.setProperty('--r', ((r() - 0.5) * 14).toFixed(1) + 'deg');
    el.style.setProperty('--dx', ((r() - 0.5) * 18).toFixed(0) + 'px');
    el.style.setProperty('--dy', ((r() - 0.5) * 18).toFixed(0) + 'px');
    el.style.setProperty('--delay', (Math.min(i, 20) * 0.05).toFixed(2) + 's');
    const tapeRoll = r();
    const tape = tapeRoll < 0.55 ? `<span class="print__tape ${['', 'print__tape--pink', 'print__tape--lav'][Math.floor(r() * 3)]}" style="--tr:${((r() - 0.5) * 16).toFixed(1)}deg"></span>` : '';
    el.innerHTML = `${tape}
      <div class="print__img"><img alt="Photo ${p.index}, black and white analog print"></div>
      <figcaption class="print__cap"><span>#${pad2(p.index)}</span><span>${fmtDate(p.takenAt)}</span></figcaption>
      <button class="print__dl" type="button" aria-label="Download photo ${p.index}" title="Download">⬇</button>`;
    el.addEventListener('click', (e) => {
      if (e.target.closest('.print__dl')) { e.stopPropagation(); downloadOne(i); return; }
      openLightbox(i);
    });
    el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openLightbox(i); } });
    return el;
  }

  async function developAll(myGen) {
    const els = Array.from($('#prints').children);
    for (let i = 0; i < photos.length; i++) {
      if (myGen !== gen) return;
      let blob;
      try { blob = await FB.filter.develop(photos[i]); }
      catch (e) { console.warn('[album] could not develop', e); continue; }
      if (myGen !== gen) return;
      const url = URL.createObjectURL(blob);
      developed[i] = { blob, url };
      const img = els[i].querySelector('img');
      img.onload = () => els[i].classList.add('is-developed');
      img.src = url;
      if (i % 4 === 0) FB.audio.sfx('bubble');
      pending[i].forEach((fn) => fn(developed[i]));
      pending[i] = [];
      await sleep(40); // let the UI breathe between prints
    }
  }
  function whenDeveloped(i) {
    if (developed[i]) return Promise.resolve(developed[i]);
    return new Promise((res) => pending[i].push(res));
  }
  function releaseUrls() { developed.forEach((d) => d && URL.revokeObjectURL(d.url)); developed = []; }

  /* ---------- downloads ---------- */
  async function downloadOne(i) {
    const d = await whenDeveloped(i);
    downloadBlob(d.blob, fileName(photos[i]));
  }
  async function downloadAll() {
    if (!photos.length) return;
    const btn = $('#btn-download-all');
    btn.classList.add('is-busy');
    const label = btn.textContent;
    btn.textContent = 'PACKING…';
    try {
      const files = [];
      for (let i = 0; i < photos.length; i++) {
        const d = await whenDeveloped(i);
        files.push({ name: fileName(photos[i]), blob: d.blob });
      }
      const zip = await FB.zip.createZip(files);
      downloadBlob(zip, `flashback96_roll_${FB.store.state.rollId || 'photos'}.zip`);
      FB.fx.toast(`${files.length} prints packed into a .zip ★`);
    } catch (e) {
      console.warn(e);
      FB.fx.toast('Packing failed — try downloading photos one by one.');
    } finally {
      btn.classList.remove('is-busy');
      btn.textContent = label;
    }
  }

  /* ---------- lightbox ---------- */
  async function openLightbox(i) {
    lbIndex = i;
    const lb = $('#lightbox');
    lb.hidden = false;
    const img = $('#lb-img');
    img.removeAttribute('src');
    $('#lb-cap').innerHTML = `<span>#${pad2(photos[i].index)} of ${photos.length}</span><span>${fmtDate(photos[i].takenAt)}</span>`;
    const d = await whenDeveloped(i);
    if (lbIndex !== i) return;
    img.src = d.url;
    img.alt = `Photo ${photos[i].index}`;
    const fig = $('.lightbox__print');
    fig.style.animation = 'none'; void fig.offsetWidth; fig.style.animation = '';
    $('#lb-close').focus({ preventScroll: true });
  }
  function closeLightbox() { $('#lightbox').hidden = true; lbIndex = -1; }
  function step(delta) {
    if (lbIndex < 0 || !photos.length) return;
    openLightbox((lbIndex + delta + photos.length) % photos.length);
    FB.audio.sfx('page');
  }

  /* ---------- restart ---------- */
  async function restart() {
    const ok = await FB.fx.confirm({
      title: 'Load a fresh roll?',
      body: 'This throws away the current roll — your prints will be gone unless you\'ve downloaded them. Then it\'s back to the very beginning.',
      yes: 'RESTART',
      no: 'wait, not yet',
    });
    if (!ok) return;
    gen++;
    closeLightbox();
    releaseUrls();
    photos = [];
    $('#prints').innerHTML = '';
    await FB.store.clearPhotos();
    FB.store.resetSession();
    document.title = 'FLASHBACK-96 · a slightly broken camera';
    FB.app.go('intro', { transition: 'fade' });
  }

  function init() {
    $('#btn-download-all').addEventListener('click', downloadAll);
    $('#btn-restart').addEventListener('click', restart);
    $('#lb-close').addEventListener('click', closeLightbox);
    $('#lb-prev').addEventListener('click', () => step(-1));
    $('#lb-next').addEventListener('click', () => step(1));
    $('#lb-download').addEventListener('click', () => lbIndex >= 0 && downloadOne(lbIndex));
    $('#lightbox').addEventListener('click', (e) => { if (e.target.id === 'lightbox') closeLightbox(); });
    document.addEventListener('keydown', (e) => {
      if ($('#lightbox').hidden) return;
      if (e.key === 'Escape') closeLightbox();
      if (e.key === 'ArrowRight') step(1);
      if (e.key === 'ArrowLeft') step(-1);
    });
    let sx = 0;
    const lb = $('#lightbox');
    lb.addEventListener('touchstart', (e) => { sx = e.touches[0].clientX; }, { passive: true });
    lb.addEventListener('touchend', (e) => { const dx = e.changedTouches[0].clientX - sx; if (Math.abs(dx) > 50) step(dx < 0 ? 1 : -1); });
  }

  FB.album = { init, enter, leave };
})();
