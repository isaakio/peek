// Runs inside the zoom window's frame: rearranges the real watch page into the player.
(() => {
  const { FRAME_NAME, button, parseVideo, clickedLink, isPlainClick } = globalThis.YTZ;
  if (window === window.top || window.name !== FRAME_NAME) return;

  const root = document.documentElement;
  root.classList.add('ytz');

  const Slider = globalThis.YTZSlider;
  const Transcript = globalThis.YTZTranscript;
  const Boost = globalThis.YTZBoost;

  const ui = {}; // the elements this script adds to the page
  let speedSlider;
  let boostSlider;
  let brightSlider;
  let panel = null; // 'description', 'comments', 'transcript' or 'recommended'
  let ready = false;
  let toastTimer;
  let playerSeenAt = 0;
  let sentShape = '';

  // Short names for things this script reaches for often.
  const send = (type, data) => window.parent.postMessage({ ytz: { type, ...data } }, location.origin);
  const $ = (selector) => document.querySelector(selector);
  const player = () => $('#movie_player');
  const video = () => $('#movie_player video');
  const videoId = () => new URLSearchParams(location.search).get('v');
  const likeButton = () => $('ytd-watch-metadata like-button-view-model button');
  const dislikeButton = () => $('ytd-watch-metadata dislike-button-view-model button');

  // True while the page is loading this video ahead of time (see hold.js).
  const held = () => window.frameElement?.dataset.hold === '1';
  let loadedAhead = held();

  // True once YouTube has built its page and the player fills our video area.
  // Before that, the frame shows loading placeholders and an undersized video.
  function laidOut() {
    const movie = document.querySelector('ytd-watch-flexy #ytd-player #movie_player');
    const title = document.querySelector('ytd-watch-metadata h1')?.textContent.trim();
    if (!movie || !title) return false;
    const picture = movie.querySelector('video');
    return (
      movie.getBoundingClientRect().width >= window.innerWidth - 2 &&
      picture?.getBoundingClientRect().width >= window.innerWidth - 2
    );
  }

  // Tell the page when the picture starts moving, so it can drop the thumbnail.
  // If the layout never settles, give up waiting rather than stay covered.
  function announcePlaying(waited = 0) {
    if (!laidOut() && waited < 6000) {
      setTimeout(announcePlaying, 50, waited + 50);
      return;
    }
    send('playing');
  }

  window.addEventListener(
    'playing',
    (event) => {
      if (held() || !event.target.matches?.('#movie_player video')) return;
      announcePlaying();
      if (loadedAhead) {
        loadedAhead = false;
        setTimeout(reloadCaptions, 500);
      }
    },
    true,
  );

  // Captions set up while a video was waiting to start can stay blank, so
  // switch them off and straight back on.
  function reloadCaptions() {
    const captions = $('#movie_player .ytp-subtitles-button');
    if (captions?.getAttribute('aria-pressed') !== 'true') return;
    captions.click();
    setTimeout(() => {
      if (captions.getAttribute('aria-pressed') === 'false') captions.click();
    }, 150);
  }

  // ---------- Interface ----------

  function group(...children) {
    const el = document.createElement('div');
    el.className = 'ytz-group';
    el.append(...children);
    return el;
  }

  function div(id, className) {
    const el = document.createElement('div');
    if (id) el.id = id;
    if (className) el.className = className;
    return el;
  }

  /** The tools along the top: speed, boost and brightness open sliders (see buildSliders). */
  function buildTopBar() {
    ui.speed = button('speed', 'Playback speed', () => speedSlider.toggle(), { showLabel: true });
    ui.speed.classList.add('ytz-number'); // its number shows even in narrow windows
    ui.boost = button('boost', 'Volume boost', () => boostSlider.toggle(), { showLabel: true });
    ui.bright = button('brightness', 'Brightness', () => brightSlider.toggle(), { showLabel: true });
    ui.full = button('expand', 'Full size', () => send('toggle-full'), { showLabel: true });

    const top = div('ytz-top');
    top.append(
      group(
        button('mini', 'Mini player', () => send('mini'), { showLabel: true }),
        button('float', 'Float', toggleFloat, { showLabel: true }),
        button('camera', 'Screenshot', screenshot, { showLabel: true }),
        ui.speed,
        ui.boost,
        ui.bright,
        ui.full,
        button('link', 'Copy link', copyLink, { showLabel: true }),
      ),
      button('close', 'Close', () => send('close')),
    );
    return top;
  }

  /** The sliders that drop down from the top bar's buttons. */
  function buildSliders() {
    speedSlider = Slider.create({
      button: ui.speed,
      title: 'Playback speed',
      min: 0.25,
      max: 3,
      step: 0.05,
      value: 1,
      format: (speed) => `${Number(speed.toFixed(2))}x`,
      onInput: setSpeed,
      presets: [1, 1.25, 1.5, 2],
    });
    boostSlider = Boost.build({ button: ui.boost, videoGetter: video, onError: toast });
    brightSlider = Slider.create({
      button: ui.bright,
      title: 'Brightness',
      min: 25,
      max: 200,
      step: 5,
      value: 100,
      format: (percent) => `${percent}%`,
      onInput: setBrightness,
      presets: [50, 100, 150],
    });
  }

  /** Channel picture, title, channel name, views and date: the bottom left. */
  function buildAbout() {
    ui.title = div(null, 'ytz-title');
    ui.channel = document.createElement('a');
    ui.channel.className = 'ytz-channel';
    ui.stats = document.createElement('span');
    ui.stats.className = 'ytz-stats';
    const meta = div(null, 'ytz-meta');
    meta.append(ui.channel, ui.stats);
    const info = div(null, 'ytz-info');
    info.append(ui.title, meta);

    // The channel's picture, which also links to the channel.
    ui.avatar = document.createElement('a');
    ui.avatar.className = 'ytz-avatar';
    ui.avatar.tabIndex = -1; // the channel name beside it is the keyboard link
    ui.avatar.hidden = true;
    ui.avatar.append(document.createElement('img'));

    const about = div(null, 'ytz-about');
    about.append(ui.avatar, info);
    return about;
  }

  /** Details on the left; like and dislike, then the four side panels, on the right. */
  function buildBottomBar() {
    ui.like = button('like', 'Like', () => likeButton()?.click());
    ui.likeCount = document.createElement('span');
    ui.like.append(ui.likeCount);
    ui.dislike = button('dislike', 'Dislike', () => dislikeButton()?.click());
    ui.like.classList.add('ytz-chip');
    ui.dislike.classList.add('ytz-chip');

    ui.tabs = {
      description: button('info', 'Description', () => togglePanel('description')),
      comments: button('comments', 'Comments', () => togglePanel('comments')),
      transcript: button('transcript', 'Transcript', () => togglePanel('transcript')),
      recommended: button('list', 'Recommended videos', () => togglePanel('recommended')),
    };
    Object.values(ui.tabs).forEach((tab) => tab.setAttribute('aria-pressed', 'false'));

    const bottom = div('ytz-bottom');
    bottom.append(buildAbout(), group(ui.like, ui.dislike), group(...Object.values(ui.tabs)));
    return bottom;
  }

  function build() {
    const top = buildTopBar();
    buildSliders();
    const bottom = buildBottomBar();

    ui.toast = div('ytz-toast');
    ui.toast.setAttribute('role', 'status');

    document.body.append(
      top,
      bottom,
      Transcript.build(video),
      speedSlider.element,
      boostSlider.element,
      brightSlider.element,
      ui.toast,
    );
  }

  function togglePanel(name) {
    panel = panel === name ? null : name;
    if (panel) root.dataset.ytzPanel = panel;
    else delete root.dataset.ytzPanel;
    for (const [key, tab] of Object.entries(ui.tabs)) {
      tab.setAttribute('aria-pressed', String(key === panel));
    }
    if (panel === 'description') $('ytd-watch-metadata #description-inline-expander #expand')?.click();
    if (panel === 'transcript') Transcript.open(videoId(), { retry: true });
    send('panel', { open: Boolean(panel) });
    resizePlayer();
  }

  // The page sizes the window to match the video, so tell it the video's shape.
  function sendShape() {
    const v = video();
    if (!v?.videoWidth) return;
    const shape = `${v.videoWidth}x${v.videoHeight}`;
    if (shape === sentShape) return;
    sentShape = shape;
    send('aspect', { width: v.videoWidth, height: v.videoHeight });
  }

  for (const type of ['loadedmetadata', 'resize']) {
    window.addEventListener(
      type,
      (event) => {
        if (event.target instanceof HTMLVideoElement) sendShape();
      },
      true,
    );
  }

  function play() {
    video()?.play().catch(() => {});
    // If YouTube started muted while loading out of sight, turn the sound back on.
    const unmute = $('#movie_player .ytp-unmute');
    if (unmute?.offsetParent) unmute.click();
  }

  // YouTube sizes its controls in script, so tell it when the space changes.
  function resizePlayer() {
    for (const delay of [0, 150, 500]) {
      setTimeout(() => window.dispatchEvent(new Event('resize')), delay);
    }
  }

  function toast(text) {
    clearTimeout(toastTimer);
    ui.toast.textContent = text;
    ui.toast.classList.add('ytz-show');
    toastTimer = setTimeout(() => ui.toast.classList.remove('ytz-show'), 2200);
  }

  // ---------- Top bar actions ----------

  // Dims or brightens the picture with a CSS filter (see player.css). The filter
  // is only applied while the slider is away from 100%, which keeps playback cheap.
  function setBrightness(percent) {
    root.style.setProperty('--ytz-brightness', String(percent / 100));
    root.toggleAttribute('data-ytz-bright', percent !== 100);
    ui.bright.setAttribute('aria-pressed', String(percent !== 100));
    ui.bright.querySelector('span').textContent = percent !== 100 ? `${percent}%` : 'Brightness';
  }

  function setSpeed(speed) {
    const v = video();
    if (!v) return;
    v.playbackRate = speed;
    refresh();
  }

  async function toggleFloat() {
    const v = video();
    if (!v) return;
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
        return;
      }
      v.disablePictureInPicture = false;
      await v.requestPictureInPicture();
      send('float-start');
      v.addEventListener('leavepictureinpicture', () => send('float-end'), { once: true });
    } catch {
      toast('Could not open the floating window');
    }
  }

  async function screenshot() {
    const v = video();
    if (!v?.videoWidth) return toast('Wait for the video to start');
    try {
      const canvas = document.createElement('canvas');
      canvas.width = v.videoWidth;
      canvas.height = v.videoHeight;
      canvas.getContext('2d').drawImage(v, 0, 0);
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
      if (!blob) throw new Error('empty screenshot');

      const title = document.title.replace(/ - YouTube$/, '').replace(/[\\/:*?"<>|]+/g, '').trim();
      const seconds = Math.floor(v.currentTime);
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = `${title.slice(0, 80) || videoId()} (${seconds}s).png`;
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(link.href), 10000);
      toast('Screenshot saved to Downloads');
    } catch {
      toast('This video does not allow screenshots');
    }
  }

  async function copyLink(event) {
    const time = Math.floor(video()?.currentTime ?? 0);
    const url = `https://www.youtube.com/watch?v=${videoId()}${event.shiftKey ? `&t=${time}s` : ''}`;
    try {
      await navigator.clipboard.writeText(url);
      toast(event.shiftKey ? 'Link copied at current time' : 'Link copied (Shift+click adds the time)');
    } catch {
      toast('Could not copy the link');
    }
  }

  // ---------- Keeping the bottom bar current ----------

  function stats() {
    const exact = $('ytd-watch-info-text tp-yt-paper-tooltip, ytd-watch-info-text #tooltip')
      ?.textContent.replace(/\s+/g, ' ')
      .trim();
    // The first part is "views • date"; anything after that is extra detail.
    if (exact) return exact.split('•').slice(0, 2).join('•').trim();

    if ($('meta[itemprop="identifier"]')?.content !== videoId()) return '';
    const date = $('meta[itemprop="datePublished"]')?.content;
    const watch = [...document.querySelectorAll('meta[itemprop="interactionType"]')]
      .find((meta) => meta.content.endsWith('WatchAction'));
    const views = watch?.parentElement.querySelector('meta[itemprop="userInteractionCount"]')?.content;
    return [
      views && `${Number(views).toLocaleString()} views`,
      date && new Date(date).toLocaleDateString(undefined, { dateStyle: 'medium' }),
    ].filter(Boolean).join(' • ');
  }

  function setText(element, text) {
    if (element.textContent !== text) element.textContent = text;
  }

  // The like button's visible text can't be trusted: when YouTube animates the
  // number, it holds every digit of every column. Its spoken label is exact.
  function likeCount() {
    const button = likeButton();
    const found = button
      ?.getAttribute('aria-label')
      ?.match(/(\d(?:[\d.,\s]*\d)?)\s*(thousand|million|billion|[KMB]\b)?/i);
    if (found) {
      const [whole, number, unit] = found;
      if (unit) return whole.trim();
      return new Intl.NumberFormat('en', { notation: 'compact', roundingMode: 'trunc' }).format(
        Number(number.replace(/\D/g, '')),
      );
    }
    // Otherwise accept the text only if it looks like a single short number.
    const text = button?.textContent.trim() ?? '';
    return /^\d{1,3}([.,]\d)?\s?[KMB]?$/i.test(text) ? text : '';
  }

  function refreshInfo() {
    const title =
      $('ytd-watch-metadata h1')?.textContent.trim() ||
      document.title.replace(/^\(\d+\)\s*/, '').replace(/( - )?YouTube$/, '');
    setText(ui.title, globalThis.YTZTitles.display(title));
    ui.title.title = title;

    const owner = $('ytd-watch-metadata ytd-channel-name a');
    const name =
      owner?.textContent.trim() ||
      $('ytd-watch-metadata ytd-channel-name #text')?.textContent.trim() ||
      $('span[itemprop="author"] link[itemprop="name"]')?.getAttribute('content') ||
      '';
    setText(ui.channel, name);
    for (const link of [ui.channel, ui.avatar]) {
      if (owner?.href) link.href = owner.href;
      else link.removeAttribute('href');
    }

    // Videos by several channels show a stack of pictures; the first is used.
    const picture = $('ytd-watch-metadata ytd-video-owner-renderer img[src^="https://"]');
    ui.avatar.hidden = !picture;
    ui.avatar.setAttribute('aria-label', name);
    const image = ui.avatar.firstChild;
    if (picture && image.src !== picture.src) image.src = picture.src;
    image.alt = '';
  }

  function refresh() {
    refreshInfo();
    setText(ui.stats, stats());
    const like = likeButton();
    setText(ui.likeCount, likeCount());
    ui.like.setAttribute('aria-pressed', like?.getAttribute('aria-pressed') ?? 'false');
    ui.dislike.setAttribute('aria-pressed', dislikeButton()?.getAttribute('aria-pressed') ?? 'false');
    // The speed can also be changed in YouTube's own menu.
    const speed = Number((video()?.playbackRate ?? 1).toFixed(2));
    setText(ui.speed.querySelector('span'), `${speed}x`);
    speedSlider.show(speed);
    if (panel === 'transcript') {
      Transcript.open(videoId());
      Transcript.follow(video()?.currentTime ?? 0);
    }
  }

  // ---------- Links, keys and fullscreen ----------

  window.addEventListener(
    'click',
    (event) => {
      if (!isPlainClick(event)) return;
      const link = clickedLink(event);
      if (!link || link.target === '_blank') return;
      const url = new URL(link.href, location.href);
      if (url.protocol !== 'https:' || url.pathname === '/redirect') return;

      // Other sites, such as Google sign-in, refuse to load inside a frame,
      // so they open in the whole tab.
      const target = parseVideo(url.href);
      if (url.origin === location.origin && !target && url.pathname === location.pathname) return;

      event.preventDefault();
      event.stopImmediatePropagation();

      if (!target) return send('navigate', { url: url.href });
      if (target.id !== videoId()) return send('open-video', { url: target.url });

      // A timestamp in the description or comments: jump there.
      const time = parseInt(url.searchParams.get('t'), 10);
      if (!Number.isNaN(time) && video()) video().currentTime = time;
    },
    true,
  );

  window.addEventListener(
    'keydown',
    (event) => {
      if (event.key !== 'Escape' || document.fullscreenElement) return;
      // Let Esc close YouTube's own menus and text boxes first.
      const menu = $('.ytp-settings-menu');
      if (menu && getComputedStyle(menu).display !== 'none') return;
      if (Slider.closeAll()) {
        event.preventDefault();
        event.stopImmediatePropagation();
        return;
      }
      if (event.target.closest?.('input, textarea, [contenteditable="true"]')) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      send('close');
    },
    true,
  );

  document.addEventListener('fullscreenchange', () => {
    root.classList.toggle('ytz-fullscreen', Boolean(document.fullscreenElement));
    resizePlayer();
  });

  window.addEventListener('message', (event) => {
    if (event.source !== window.parent || event.origin !== location.origin) return;
    const message = event.data?.ytz;
    if (message?.type === 'play') return play();
    if (message?.type !== 'layout') return;
    if (message.mode !== 'window' && message.mode !== 'full') Slider.closeAll();
    root.classList.toggle('ytz-mini', message.mode === 'mini');
    if (message.panelWidth) root.style.setProperty('--ytz-panel-width', `${message.panelWidth}px`);
    ui.full?.setAttribute('aria-pressed', String(message.mode === 'full'));
    resizePlayer();
  });

  // ---------- Start-up ----------

  // Show the player once there is a picture in a finished layout. Videos that
  // can't play (private, age-restricted) are shown after a wait so the reason is
  // visible.
  function checkReady() {
    if (!player()) return;
    playerSeenAt ||= Date.now();
    const good = video()?.readyState >= 2 && laidOut();
    if (!good) {
      // YouTube sizes the video when it hears of a resize.
      if (video()?.readyState >= 2) window.dispatchEvent(new Event('resize'));
      if (Date.now() - playerSeenAt < 6000) return;
    }
    ready = true;
    sendShape();
    send('ready');
    resizePlayer();
    if (!held()) play();
  }

  function tick() {
    refresh();
    sendShape();
    if (!ready) checkReady();
    setTimeout(tick, ready ? 300 : 50);
  }

  function start() {
    build();
    send('hello');
    tick();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
