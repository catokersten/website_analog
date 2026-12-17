# FLASHBACK-96 · the slightly broken camera

A nostalgic 90s analog camera in the browser. Pull the knitted sock off the lens, shoot a roll with a shutter that sticks, wait 10–15 minutes for the film to develop (play Snake, read a short story, or go outside), then get black-and-white grainy prints you can download.

The project is plain HTML, CSS and JavaScript, so there's no build step, no npm and no framework. All fonts are bundled locally, and all music and sound effects are synthesized in the browser, so nothing is fetched from the internet.

---

## How to open the website

**Option A, quickest (Chrome or Edge):** unzip the folder and double-click `index.html`. Everything works this way in Chrome and Edge, including the camera, photo storage, music and downloads.

**Option B, recommended for any browser: Visual Studio Code + Live Server**
1. Open the `flashback-96` folder in VS Code (**File → Open Folder…**).
2. Install the **Live Server** extension by Ritwick Dey: open the Extensions panel (**Ctrl+Shift+X**, or **Cmd+Shift+X** on Mac), search "Live Server", then click **Install**.
3. Right-click `index.html` and choose **Open with Live Server**, or click **Go Live** at the bottom right.
4. The site opens at `http://127.0.0.1:5500`. Allow camera access when the browser asks.

> Browsers only allow the camera on `https://` pages, on `localhost`, or (in Chrome/Edge) on files opened from your computer. Firefox and Safari may block the camera on a double-clicked file, so use Option B there.

**No extension?** Open VS Code's terminal (**Ctrl+`**) in the project folder and run one of these, then open `http://localhost:8000`:

```bash
python -m http.server 8000      # Windows: py -m http.server 8000
npx serve -l 8000               # if Node.js is installed
```

**On a phone:** phones need **https** for the camera. Upload the folder as-is to any static host (e.g. Netlify Drop, GitHub Pages), or use a tunnel such as `npx localtunnel --port 5500`. On a computer, Chrome DevTools' device toolbar (**Ctrl+Shift+M**) previews the phone layouts.

### Testing without waiting 10–15 minutes

The development and "go outside" timers are real. To test quickly, temporarily lower them in `js/config.js`:

```js
DEV_MIN_MS: 10 * 1000,   // 10 seconds
DEV_MAX_MS: 15 * 1000,
OUTSIDE_MS: 20 * 1000,
```

Set them back to `10 * 60 * 1000`, `15 * 60 * 1000` and `15 * 60 * 1000` before you share it.

To wipe your session completely, open DevTools → **Application** → clear Local Storage and the `flashback96` IndexedDB database. Using **RESTART** in the album also does this.

---

## Project structure

```
flashback-96/
├── index.html            All screens (intro, camera, develop, snake, book, outside, album)
├── css/
│   ├── fonts.css         Self-hosted @font-face rules
│   ├── base.css          Palette, buttons, stickers, grain, flowers, HUD, modal, toast
│   ├── intro.css         Black screen, lens, knitted sock
│   ├── camera.css        Camera body, viewfinder, shutter, film strip
│   ├── develop.css       Developing lab + "gone outside" lock screen
│   ├── activities.css    Snake arcade + paperback reader
│   ├── album.css         Craft-desk album + lightbox
│   └── mobile.css        Small-screen adjustments (loaded last): phones, tablets, landscape, touch
├── js/
│   ├── config.js         All timings & limits (film size, burst range, durations)
│   ├── util.js           Helpers (seeded PRNG, clock formatting, downloads)
│   ├── storage.js        localStorage session + IndexedDB photo store
│   ├── audio.js          Synthesized '96 music loop + every sound effect
│   ├── fx.js             Grain, floating flowers, stripe wipe, toast, confirm modal
│   ├── filter.js         The darkroom: B&W, grain, dust, scratches, date stamp
│   ├── zip.js            Tiny ZIP writer for "download all"
│   ├── intro.js          Scroll-driven lens uncovering
│   ├── camera.js         getUserMedia, capture, sticky-shutter bursts
│   ├── develop.js        10–15 min development timer
│   ├── snake.js          Snake game
│   ├── book.js           Short story reader (original text)
│   ├── outside.js        15-minute outside lock
│   ├── album.js          Prints, lightbox, downloads, restart
│   └── app.js            Guarded router + global ticker + boot
└── assets/
    ├── favicon.svg
    └── fonts/            Bungee, Bungee Shade, VT323, Permanent Marker, Space Mono, Lora
```

## How the key features work

| Feature | Implementation |
|---|---|
| **Lens sock** | A 420vh scroll track with a sticky stage. Scroll progress drives the sock's translate, sway and stretch. At the bottom the lens zooms 16× into a colour flash. |
| **Camera** | `navigator.mediaDevices.getUserMedia`, with friendly messages for denied, missing, busy and insecure cases. The **flip** button appears when there's more than one camera. |
| **Sticky shutter** | Each press fires a weighted random burst of 1–15 frames: about 38% single shots, 34% 2–5, 20% 6–14 and 8% a full 15. Frames are spaced irregularly. A burst is cut to whatever film is left. Each frame is a real canvas capture, stored as a JPEG blob in IndexedDB. |
| **Film counter** | LCD `12/36` plus a 36-frame film strip. At 36 the shutter disables and **DEVELOP** starts pulsing. |
| **Developing** | A random duration between 10 and 15 minutes, stored as `devStart`/`devEnd` timestamps. Countdowns are always computed from `Date.now()`, so refreshing or closing the tab doesn't affect them. |
| **Go outside** | Stores `outsideUntil`. Every navigation goes through a guard in `app.js` that checks the session phase and this lock. That covers the URL hash, the back button, a refresh and other open tabs (synced through the `storage` event). There is no skip button. |
| **Filter** | `filter.js` makes a new print from the untouched original. The steps are: a panchromatic B&W mix, a contrast S-curve with lifted blacks, a vignette, two-scale grain weighted to the midtones, dust, hairs, a scratch, uneven light, a rough film-carrier edge and a 7-segment date imprint. It is seeded per photo, so a print always looks the same. |
| **Downloads** | Single JPEGs, or **DOWNLOAD ALL** as a `.zip` made by a small built-in ZIP writer. Both contain the filtered prints. |
| **Music** | A 16-bar lo-fi loop: detuned saw pad, bass, swung boom-bap drums, a music-box melody, tape wobble and vinyl crackle. It is rendered once in an `OfflineAudioContext`, and its tail is folded back to the start so the loop is seamless. If the browser blocks autoplay, a small prompt appears and the first tap or keypress starts the music. |
| **Your own track** | Drop an mp3 into `assets/audio/` and set `MUSIC_FILE: 'assets/audio/yourtrack.mp3'` in `js/config.js`. |

## Feature test checklist

About 5 minutes, plus the real waiting time:

1. **Opening:** the screen is black with "scroll down to uncover the lens". Scrolling pulls the sock off the lens, then the screen zooms into the colourful camera.
2. **Music:** music fades in (or a "tap to wake it up" prompt appears; tap it). The cassette button at the top right mutes and unmutes it.
3. **Camera:** **TAKE A PICTURE** asks for camera access, then shows a live feed.
4. **Sticky shutter:** each press takes a random 1–15 photos (sticker shows "×n"). The `00/36` counter and film strip update. At 36 the shutter locks.
5. **Develop:** press **DEVELOP FILM** to see the rewind animation, then a 10–15 minute countdown. Refreshing the page doesn't reset it.
6. **Snake:** arrows, WASD, swipe or the D-pad. Score and best score.
7. **Book:** next/prev buttons, arrow keys or swipe to turn pages.
8. **Go outside:** confirm, then the site locks for 15 minutes. Refreshing, the back button or typing `#camera` in the address bar all stay locked.
9. **Album:** after the countdown, prints develop one by one in black and white with grain. Click a print for the large view. **⬇** downloads one; **DOWNLOAD ALL** downloads a .zip.
10. **Restart:** **RESTART** clears the roll and returns to the black opening screen.
11. **Mobile:** repeat a few steps in phone view (DevTools device toolbar or a real phone).

## Browser support

Tested in Chrome (desktop, plus phone, tablet and landscape sizes from 320px wide), opened both by double-click and through a local server. It's built only on standard browser features (camera access, canvas, IndexedDB storage, Web Audio), so it should also run in Firefox, Safari 15+ and Edge.

## Credits & licences

- Fonts: Bungee, Bungee Shade, VT323, Space Mono and Lora are under the SIL Open Font License 1.1. Permanent Marker is under the Apache License 2.0.
- The story *The Roll in the Kitchen Drawer*, the music and every sound are original to this project.
