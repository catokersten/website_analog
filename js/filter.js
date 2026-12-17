/* FLASHBACK-96 · the darkroom
   Turns an original (untouched) capture into a black & white analog print:
   panchromatic B&W conversion, tone curve with lifted blacks, vignette,
   two-scale film grain weighted to the midtones, dust specks, hairs,
   scratches, an uneven light falloff, a rough film-carrier edge and a
   glowing 90s date imprint. Seeded per photo so a print is always identical.
   The original blob in IndexedDB is never modified. */
(function () {
  const { mulberry32, hashString, loadImage, canvasToBlob, pad2 } = FB.util;

  // shared table of gaussian-ish noise values
  const GAUSS = (() => {
    const r = mulberry32(42), t = new Float32Array(1 << 16);
    for (let i = 0; i < t.length; i++) {
      // Box–Muller
      const u = Math.max(1e-6, r()), v = r();
      t[i] = Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
    }
    return t;
  })();

  async function develop(photo) {
    const img = await loadImage(photo.blob);
    const w = img.width, h = img.height;
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    const g = canvas.getContext('2d', { willReadFrequently: true });
    g.drawImage(img, 0, 0, w, h);
    if (img.close) img.close();

    const rng = mulberry32(hashString(String(photo.id)));
    const k = Math.max(w, h) / 1000;          // scale factor for physical-ish sizes

    // each frame gets its own personality — exposure was never consistent
    const exposure = (rng() - 0.5) * 26;
    const contrast = 1.12 + rng() * 0.2;
    const grainAmt = 20 + rng() * 10;
    const vignette = 0.32 + rng() * 0.22;

    // tone curve LUT: contrast → gentle S-curve → lifted, slightly milky blacks
    const lut = new Float32Array(256);
    for (let v = 0; v < 256; v++) {
      let x = ((v / 255) - 0.5) * contrast + 0.5 + exposure / 255;
      x = Math.min(1, Math.max(0, x));
      x = x * x * (3 - 2 * x) * 0.4 + x * 0.6;
      x = 0.055 + x * 0.91;
      lut[v] = x * 255;
    }

    // coarse grain clumps at quarter resolution
    const cw = Math.ceil(w / 3), ch = Math.ceil(h / 3);
    const coarse = new Float32Array(cw * ch);
    for (let i = 0; i < coarse.length; i++) coarse[i] = GAUSS[(rng() * 65536) | 0];

    const id = g.getImageData(0, 0, w, h);
    const d = id.data;
    const cx = w / 2, cy = h / 2;
    let seed = (rng() * 0xffffffff) >>> 0 || 1;
    for (let y = 0; y < h; y++) {
      const dy = (y - cy) / cy, dy2 = dy * dy;
      const crow = ((y / 3) | 0) * cw;
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) << 2;
        const lum = d[i] * 0.34 + d[i + 1] * 0.55 + d[i + 2] * 0.11;
        let v = lut[lum | 0];
        const dx = (x - cx) / cx;
        const r2 = dx * dx * 0.85 + dy2;
        v *= 1 - vignette * r2 * r2 * 0.25;
        // fast xorshift index into the gaussian table
        seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5;
        const fine = GAUSS[(seed >>> 0) & 65535];
        const t = v / 255;
        const weight = 0.45 + 2.1 * t * (1 - t);
        v += (fine * 0.6 + coarse[crow + ((x / 3) | 0)] * 0.55) * grainAmt * weight;
        d[i] = d[i + 1] = d[i + 2] = v;
      }
    }
    g.putImageData(id, 0, 0);

    // uneven light falloff from one random edge
    g.save();
    g.globalCompositeOperation = 'screen';
    const ex = rng() < 0.5 ? 0 : w, ey = rng() * h;
    const leak = g.createRadialGradient(ex, ey, 0, ex, ey, w * 0.7);
    leak.addColorStop(0, `rgba(255,255,255,${0.08 + rng() * 0.1})`);
    leak.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = leak; g.fillRect(0, 0, w, h);
    g.restore();

    // dust (white = dust on the negative, dark = dust on the print)
    const specks = 8 + Math.floor(rng() * 22);
    for (let s = 0; s < specks; s++) {
      const white = rng() < 0.78;
      g.fillStyle = white ? `rgba(255,255,255,${0.45 + rng() * 0.5})` : `rgba(10,10,10,${0.35 + rng() * 0.4})`;
      g.beginPath();
      g.ellipse(rng() * w, rng() * h, (0.5 + rng() * 1.8) * k, (0.4 + rng() * 1.2) * k, rng() * Math.PI, 0, Math.PI * 2);
      g.fill();
    }
    // hairs
    const hairs = rng() < 0.55 ? 1 + Math.floor(rng() * 2) : 0;
    for (let s = 0; s < hairs; s++) {
      const x0 = rng() * w, y0 = rng() * h, len = (30 + rng() * 90) * k, a = rng() * Math.PI * 2;
      g.strokeStyle = `rgba(255,255,255,${0.35 + rng() * 0.35})`;
      g.lineWidth = (0.6 + rng() * 0.7) * k;
      g.beginPath();
      g.moveTo(x0, y0);
      g.quadraticCurveTo(x0 + Math.cos(a + 1) * len * 0.6, y0 + Math.sin(a + 1) * len * 0.6, x0 + Math.cos(a) * len, y0 + Math.sin(a) * len);
      g.stroke();
    }
    // a long vertical scratch, sometimes
    if (rng() < 0.4) {
      let x = rng() * w;
      g.strokeStyle = `rgba(255,255,255,${0.12 + rng() * 0.18})`;
      g.lineWidth = (0.5 + rng()) * k;
      g.beginPath(); g.moveTo(x, 0);
      for (let y = 0; y <= h; y += h / 12) { x += (rng() - 0.5) * 3 * k; g.lineTo(x, y); }
      g.stroke();
    }

    // rough film-carrier edge
    g.save();
    g.fillStyle = '#0b0b0b';
    const edge = (3 + rng() * 4) * k;
    const jag = () => edge * (0.5 + rng() * 0.9);
    g.beginPath();
    g.rect(0, 0, w, h);
    g.moveTo(jag(), jag());
    for (let x = 0; x <= w; x += 14 * k) g.lineTo(x, jag());
    for (let y = 0; y <= h; y += 14 * k) g.lineTo(w - jag(), y);
    for (let x = w; x >= 0; x -= 14 * k) g.lineTo(x, h - jag());
    for (let y = h; y >= 0; y -= 14 * k) g.lineTo(jag(), y);
    g.closePath();
    g.fill('evenodd');
    g.restore();

    drawDateStamp(g, w, h, k, new Date(photo.takenAt || Date.now()));

    const blob = await canvasToBlob(canvas, 'image/jpeg', FB.config.PHOTO_QUALITY);
    canvas.width = canvas.height = 0; // free memory
    return blob;
  }

  /* -------- 90s 7-segment date imprint, e.g.  '26 12 17 -------- */
  const SEGS = { 0: 'abcdef', 1: 'bc', 2: 'abdeg', 3: 'abcdg', 4: 'bcfg', 5: 'acdfg', 6: 'acdefg', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg' };
  function drawDigit(g, x, y, hgt, digit) {
    const wd = hgt * 0.55, half = hgt / 2, p = hgt * 0.06;
    const lines = {
      a: [x + p, y, x + wd - p, y],
      b: [x + wd, y + p, x + wd, y + half - p],
      c: [x + wd, y + half + p, x + wd, y + hgt - p],
      d: [x + p, y + hgt, x + wd - p, y + hgt],
      e: [x, y + half + p, x, y + hgt - p],
      f: [x, y + p, x, y + half - p],
      g: [x + p, y + half, x + wd - p, y + half],
    };
    for (const s of SEGS[digit]) {
      const [x1, y1, x2, y2] = lines[s];
      g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
    }
  }
  function drawDateStamp(g, w, h, k, date) {
    const hgt = Math.max(14, h * 0.045);
    const digitW = hgt * 0.55, gap = hgt * 0.22, groupGap = hgt * 0.55;
    const groups = [pad2(date.getFullYear() % 100), pad2(date.getMonth() + 1), pad2(date.getDate())];
    const totalW = hgt * 0.25 + groups.length * (2 * digitW + gap) + (groups.length - 1) * groupGap;
    let x = w - totalW - w * 0.05;
    const y = h - hgt - h * 0.06;
    g.save();
    g.lineCap = 'round';
    g.lineWidth = hgt * 0.12;
    g.strokeStyle = 'rgba(245,245,245,0.82)';
    g.fillStyle = 'rgba(245,245,245,0.82)';
    g.shadowColor = 'rgba(255,255,255,0.9)';
    g.shadowBlur = hgt * 0.35;
    // apostrophe
    g.beginPath(); g.moveTo(x + hgt * 0.08, y); g.lineTo(x, y + hgt * 0.22); g.stroke();
    x += hgt * 0.25;
    groups.forEach((grp, gi) => {
      for (const ch of grp) { drawDigit(g, x, y, hgt, +ch); x += digitW + gap; }
      x += groupGap - gap;
    });
    g.restore();
  }

  FB.filter = { develop };
})();
