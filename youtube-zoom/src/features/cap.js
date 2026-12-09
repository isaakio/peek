// Limits recommended videos to a few per channel, beside the video you're
// watching and in Peek's recommended panel. Runs in every frame. The home page
// is handled in filter.js.
(() => {
  const RELATED = '#related yt-lockup-view-model, #related ytd-compact-video-renderer';
  let limit = 0;
  let applied = false; // whether any video is currently hidden by this script

  function apply() {
    if (document.hidden || (!limit && !applied)) return;
    const shown = new Map(); // channel -> videos kept so far
    applied = false;
    for (const card of document.querySelectorAll(RELATED)) {
      let capped = false;
      const channel = limit > 0 ? globalThis.YTZ.channelOf(card) : null;
      if (channel) {
        const count = (shown.get(channel) ?? 0) + 1;
        shown.set(channel, count);
        capped = count > limit;
      }
      card.toggleAttribute('data-ytz-capped', capped);
      applied ||= capped;
    }
  }

  globalThis.YTZSettings.watch((settings) => {
    limit = settings.maxPerChannel;
    applied = true; // so that lifting the limit un-hides everything
    apply();
  });
  // YouTube adds recommendations as you scroll.
  setInterval(apply, 500);
})();
