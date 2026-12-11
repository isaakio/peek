// "Free up memory": the popup's button leaves a note in storage, and every
// YouTube tab that sees it asks background.js to swap it for a fresh tab,
// keeping its place in the video. Runs in the top frame only.
(() => {
  if (window.top !== window) return;

  const KEY = globalThis.YTZSettings.FREE_MEMORY_KEY;

  /** This page's address, with the current video time if one is playing. */
  function placeToReturnTo() {
    const url = new URL(location.href);
    const player = document.querySelector('#movie_player');
    const video = player?.querySelector('video');
    const live = player?.querySelector('.ytp-live');
    const ad = player?.classList.contains('ad-showing');
    if (url.pathname === '/watch' && video && !live && !ad && video.currentTime > 1) {
      url.searchParams.set('t', `${Math.floor(video.currentTime)}s`);
    }
    return url.href;
  }

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local' || !changes[KEY]?.newValue) return;
    chrome.runtime.sendMessage({ type: 'peek-replace-tab', url: placeToReturnTo() });
  });
})();
