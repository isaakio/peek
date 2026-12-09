// Hides home page videos that don't match your length and upload date filters,
// and any beyond your limit of videos per channel.
(() => {
  if (window !== window.top) return;

  // After this many hidden videos in a row, stop YouTube loading more.
  const GIVE_UP_AFTER = 100;
  const DAYS = { second: 0, minute: 0, hour: 0, day: 1, week: 7, month: 30.4, year: 365 };

  let settings = null;

  const filtering = () =>
    Boolean(settings.homeMinMinutes || settings.homeMaxMinutes || settings.homeMaxAgeDays);
  // (maxPerChannel is handled in apply() below.)

  /** The length in minutes, "live", or null if the card doesn't say. */
  function length(card) {
    for (const badge of card.querySelectorAll(
      'badge-shape, ytd-thumbnail-overlay-time-status-renderer',
    )) {
      const text = badge.textContent.trim();
      if (/^live$/i.test(text)) return 'live';
      if (/^\d+(:\d\d)+$/.test(text)) {
        return text.split(':').reduce((total, part) => total * 60 + Number(part), 0) / 60;
      }
    }
    return null;
  }

  /** Roughly how many days ago it was uploaded, or null if the card doesn't say. */
  function age(card) {
    for (const el of card.querySelectorAll('[aria-label$=" ago"], #metadata-line span')) {
      const text = el.getAttribute('aria-label') ?? el.textContent;
      const found = text.match(/(\d+) (second|minute|hour|day|week|month|year)s? ago/i);
      if (found) return Number(found[1]) * DAYS[found[2].toLowerCase()];
    }
    return null;
  }

  // Cards that don't give a length or date (ads, mixes) are left alone.
  function unwanted(card) {
    const { homeMinMinutes: min, homeMaxMinutes: max, homeMaxAgeDays: maxAge } = settings;
    if (min || max) {
      const minutes = length(card);
      if (minutes === 'live') return true; // no length to compare
      if (minutes !== null && ((min && minutes < min) || (max && minutes > max))) return true;
    }
    if (maxAge) {
      const days = age(card);
      // Allow for months averaging a little over 30 days.
      if (days !== null && days > maxAge + 1) return true;
    }
    return false;
  }

  function apply() {
    if (!settings) return;
    const html = document.documentElement;
    const filters = filtering();
    const limit = settings.maxPerChannel;
    html.toggleAttribute('data-ytz-filtering', filters || limit > 0);
    let hiddenInARow = 0;
    const shown = new Map(); // channel -> videos kept so far

    const home = 'ytd-browse[page-subtype="home"]';
    for (const card of document.querySelectorAll(`${home} ytd-rich-item-renderer`)) {
      const filtered = filters && unwanted(card);
      card.toggleAttribute('data-ytz-filtered', filtered);

      // Videos are kept in the order YouTube lists them, so the best ones stay.
      let capped = false;
      const channel = !filtered && limit > 0 ? globalThis.YTZ.channelOf(card) : null;
      if (channel) {
        const count = (shown.get(channel) ?? 0) + 1;
        shown.set(channel, count);
        capped = count > limit;
      }
      card.toggleAttribute('data-ytz-capped', capped);
      hiddenInARow = filtered || capped ? hiddenInARow + 1 : 0;
    }
    html.toggleAttribute('data-ytz-filter-stopped', hiddenInARow >= GIVE_UP_AFTER);
  }

  globalThis.YTZSettings.watch((next) => {
    settings = next;
    apply();
  });
  // YouTube adds videos as you scroll.
  setInterval(apply, 300);
})();
