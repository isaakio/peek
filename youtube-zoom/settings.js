// Settings shared by the toolbar popup and the YouTube page.
globalThis.YTZSettings = (() => {
  const DEFAULTS = {
    columns: 0, // videos per row on the home page; 0 leaves it to YouTube
    sideSpace: 0, // extra space each side of the home page videos, in percent
    hideShorts: true,
    speedMode: false, // no animations, video previews or hover loading
    homeMinMinutes: 0, // home page filters; 0 means no limit
    homeMaxMinutes: 0,
    homeMaxAgeDays: 0,
    calmTitles: true,
    zoom: true,
    hoverPreload: true,
  };

  // Clear out what the removed topic feed had saved.
  chrome.storage.local.remove([
    'topicFeed',
    'topics',
    'minMinutes',
    'maxMinutes',
    'feedCache',
    'searchPausedUntil',
  ]);

  const load = () => chrome.storage.local.get(DEFAULTS);
  const save = (changes) => chrome.storage.local.set(changes);

  /** Calls back with all settings now, and again whenever one changes. */
  async function watch(callback) {
    chrome.storage.onChanged.addListener(async (changes, area) => {
      if (area !== 'local' || !Object.keys(changes).some((key) => key in DEFAULTS)) return;
      callback(await load());
    });
    callback(await load());
  }

  return { DEFAULTS, load, save, watch };
})();
