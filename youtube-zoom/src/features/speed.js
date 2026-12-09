// Speed mode: turns off animations (speed.css) and YouTube's hover previews.
// Hover loading and the zoom animation are switched off in page.js.
(() => {
  const CARDS = [
    'ytd-rich-item-renderer',
    'ytd-video-renderer',
    'ytd-grid-video-renderer',
    'ytd-compact-video-renderer',
    'yt-lockup-view-model',
  ].join(',');

  let on = false;

  // YouTube starts a preview when the mouse enters a video card, so it never
  // hears about it. Clicking and highlighting still work.
  for (const type of ['mouseenter', 'pointerenter']) {
    window.addEventListener(
      type,
      (event) => {
        if (on && event.target.closest?.(CARDS)) event.stopImmediatePropagation();
      },
      true,
    );
  }

  globalThis.YTZSettings.watch((settings) => {
    on = settings.speedMode;
    document.documentElement.toggleAttribute('data-ytz-speed', on);
  });
})();
