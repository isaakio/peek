// Settings shared by the toolbar popup and the YouTube page.
globalThis.YTZSettings = (() => {
  const DEFAULTS = {
    // Home page layout
    columns: 0, // videos per row; 0 leaves it to YouTube
    sideSpace: 0, // extra space on each side of the videos, in percent

    // Home page filters; 0 means no limit
    homeMinMinutes: 0,
    homeMaxMinutes: 0,
    homeMaxAgeDays: 0,
    maxPerChannel: 2, // on the home page and in recommended videos

    // All of YouTube
    speedMode: false, // no animations, video previews or hover loading
    hideShorts: true,
    calmTitles: true,

    // The Peek player
    zoom: true, // clicking a video opens the player
    hoverPreload: true, // resting on a video starts loading it
  };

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

  /** Not a setting: the popup's "Free up memory" button changes it. */
  const FREE_MEMORY_KEY = 'freeMemoryAt';

  return { DEFAULTS, FREE_MEMORY_KEY, load, save, watch };
})();
