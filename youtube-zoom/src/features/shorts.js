// Switches the Shorts hiding rules in shorts.css on and off. It runs in every
// frame, so the zoom player's recommended videos are covered too.
globalThis.YTZSettings.watch((settings) => {
  document.documentElement.toggleAttribute('data-ytz-no-shorts', settings.hideShorts);
});
