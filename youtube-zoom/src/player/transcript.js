// The zoom player's transcript panel, with search. Used by player.js.
globalThis.YTZTranscript = (() => {
  const SEGMENTS = 'transcript-segment-view-model, ytd-transcript-segment-renderer';
  const TIME = '.ytwTranscriptSegmentViewModelTimestamp, .segment-timestamp';
  const TEXT = '.segment-text, span.ytAttributedStringHost';

  let ui = null;
  let lines = []; // { seconds, time, text, button }
  let requestedFor = null; // the video last asked for
  let failed = false;
  let loading = false;
  let getVideo = () => null;

  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  function element(tag, className, text) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text) el.textContent = text;
    return el;
  }

  function build(videoGetter) {
    getVideo = videoGetter;
    const root = element('section');
    root.id = 'ytz-transcript';
    root.setAttribute('aria-label', 'Transcript');

    const head = element('div', 'ytz-transcript-head');
    const search = element('input');
    search.type = 'search';
    search.placeholder = 'Search the transcript';
    search.setAttribute('aria-label', 'Search the transcript');
    search.addEventListener('input', filter);
    // Typing here must not trigger YouTube's keyboard shortcuts.
    for (const type of ['keydown', 'keyup', 'keypress']) {
      search.addEventListener(type, (event) => event.stopPropagation());
    }
    const status = element('p', 'ytz-transcript-status');
    status.setAttribute('role', 'status');
    head.append(element('h2', '', 'Transcript'), search, status);

    const list = element('div', 'ytz-transcript-list');
    root.append(head, list);
    ui = { root, search, status, list };
    return root;
  }

  /** Reads the lines from YouTube's own (hidden) transcript panel. */
  function read() {
    return [...document.querySelectorAll(SEGMENTS)].flatMap((segment) => {
      const time = segment.querySelector(TIME)?.textContent.trim();
      const text = segment.querySelector(TEXT)?.textContent.replace(/\s+/g, ' ').trim();
      if (!time || !text) return [];
      const seconds = time.split(':').reduce((total, part) => total * 60 + Number(part), 0);
      return [{ seconds, time, text }];
    });
  }

  /**
   * Opens YouTube's own transcript panel (hidden) and waits for its lines.
   * Returns the lines, and whether the panel was opened.
   */
  async function waitForLines() {
    let opened = false;
    let found = [];
    for (let waited = 0; waited < 15000; waited += 500) {
      const next = read();
      // Wait until the number of lines stops growing.
      if (next.length && next.length === found.length) break;
      found = next;
      if (!opened && !found.length) {
        const show = document.querySelector('ytd-video-description-transcript-section-renderer button');
        if (show) {
          show.click();
          opened = true;
        } else if (waited >= 6000 && document.querySelector('ytd-watch-metadata h1')) {
          break; // the page has loaded and offers no transcript
        }
      }
      await wait(500);
    }
    return { found, opened };
  }

  /** One clickable row for a line; clicking jumps the video to that moment. */
  function makeLine(line) {
    const button = element('button', 'ytz-line');
    button.type = 'button';
    const words = element('span');
    button.append(element('span', 'ytz-line-time', line.time), words);
    button.addEventListener('click', () => {
      const video = getVideo();
      if (!video) return;
      video.currentTime = line.seconds;
      video.play().catch(() => {});
    });
    return { ...line, button, words };
  }

  async function fetchLines() {
    ui.status.textContent = 'Loading transcript…';
    ui.search.disabled = true;
    ui.list.replaceChildren();
    lines = [];

    const { found, opened } = await waitForLines();
    failed = !found.length;
    if (failed) {
      ui.status.textContent = opened
        ? 'The transcript did not load. Close this panel and open it to try again.'
        : 'This video has no transcript.';
      return;
    }

    lines = found.map(makeLine);
    ui.list.replaceChildren(...lines.map((line) => line.button));
    ui.search.disabled = false;
    filter();
  }

  /** Shows only the lines containing the search words, and highlights them. */
  function filter() {
    const query = ui.search.value.trim().toLowerCase();
    let matches = 0;
    for (const line of lines) {
      const at = query ? line.text.toLowerCase().indexOf(query) : -1;
      line.button.hidden = Boolean(query) && at < 0;
      if (at < 0) {
        line.words.textContent = line.text;
        continue;
      }
      matches++;
      const mark = element('mark', '', line.text.slice(at, at + query.length));
      line.words.replaceChildren(line.text.slice(0, at), mark, line.text.slice(at + query.length));
    }
    if (!query) ui.status.textContent = '';
    else if (matches === 1) ui.status.textContent = '1 matching line';
    else ui.status.textContent = matches ? `${matches} matching lines` : 'No matches';
  }

  /**
   * Loads the video's transcript if needed. Opening the panel again retries a
   * failed load; the regular check while it is open does not.
   */
  async function open(videoId, { retry = false } = {}) {
    if (loading || (requestedFor === videoId && !(retry && failed))) return;
    requestedFor = videoId;
    loading = true;
    try {
      await fetchLines();
    } finally {
      loading = false;
    }
  }

  /** Marks the line being spoken. */
  function follow(time) {
    let current = null;
    for (const line of lines) {
      if (line.seconds > time) break;
      current = line;
    }
    for (const line of lines) line.button.classList.toggle('ytz-now', line === current);
  }

  return { build, open, follow };
})();
