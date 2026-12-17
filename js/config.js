/* FLASHBACK-96 · configuration
   All timings live here. Durations are in milliseconds. */
window.FB = window.FB || {};

FB.config = {
  FILM_CAPACITY: 36,          // exposures per roll
  BURST_MIN: 1,               // the sticky shutter fires between…
  BURST_MAX: 15,              // …1 and 15 frames per press

  DEV_MIN_MS: 10 * 60 * 1000, // development takes at least 10 minutes
  DEV_MAX_MS: 15 * 60 * 1000, // …and at most 15 minutes
  OUTSIDE_MS: 15 * 60 * 1000, // "Go outside" lock

  PHOTO_MAX_EDGE: 1600,       // captured originals are scaled to this longest edge
  PHOTO_QUALITY: 0.92,        // JPEG quality for originals and prints

  /* Optional: put your own looping track at e.g. "assets/audio/music.mp3"
     to replace the built-in synthesized '96 mix. Leave null for the built-in one. */
  MUSIC_FILE: null,
  MUSIC_DEFAULT_VOLUME: 0.55,
};
