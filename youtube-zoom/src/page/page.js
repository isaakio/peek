// Runs on the normal YouTube page: catches clicks on videos and owns the zoom window.
(() => {
  if (window !== window.top) return;

  const { FRAME_NAME, button, parseVideo, clickedLink, isPlainClick } = globalThis.YTZ;
  const Motion = globalThis.YTZMotion;
  const HOVER_PRELOAD_MS = 450; // rest on a video this long and it starts loading
  const PRELOAD_KEEP_MS = 12000; // an unused preload is thrown away after this
  const DOUBLE_CLICK_MS = 450; // a second click this soon doesn't close the window
  const POSTER_LIMIT_MS = 2500; // longest the thumbnail covers a loaded video

  // Sizes in pixels. The bar heights must match player.css.
  const SIZE = {
    top: 52,
    bottom: 64,
    narrowBottom: 104, // the bottom bar wraps onto two rows...
    narrowBelow: 640, // ...when the window is narrower than this
    minWidth: 360,
    panel: 420,
    screenShare: 0.94,
    miniWidth: 420,
    miniMaxHeight: 360,
  };

  let hover = null; // the video the mouse is resting on
  let zoom = null; // the visible zoom window
  let spare = null; // a hidden window loading the video you may open next
  let openedAt = 0;
  let settings = { ...globalThis.YTZSettings.DEFAULTS };

  globalThis.YTZSettings.watch((next) => {
    settings = next;

    // Home page layout (see page.css).
    const html = document.documentElement;
    html.toggleAttribute('data-ytz-columns', settings.columns > 0);
    html.style.setProperty('--ytz-columns', settings.columns);
    html.toggleAttribute('data-ytz-sides', settings.sideSpace > 0);
    html.style.setProperty('--ytz-side-space', `${settings.sideSpace}%`);

    if (!settings.zoom || !settings.hoverPreload || settings.speedMode) {
      clearTimeout(hover?.timer);
      hover = null;
      discardSpare();
    }
    if (!settings.zoom) close({ animate: false });
  });

  const onVideoPage = () => /^\/(watch|shorts)/.test(location.pathname);
  const animated = () => !settings.speedMode && Motion.allowed();

  /** The video link under a mouse event, ignoring our own window. */
  function videoAt(event) {
    if (zoom?.root.contains(event.target)) return null;
    const link = clickedLink(event);
    const video = link && parseVideo(link.href);
    return video && { ...video, link };
  }

  /** Where the clicked video's picture is, even if its title was clicked. */
  function pictureRect(link) {
    const card = link.closest(
      'ytd-rich-item-renderer, ytd-video-renderer, ytd-grid-video-renderer, ' +
        'ytd-compact-video-renderer, yt-lockup-view-model',
    );
    const picture = card?.querySelector('yt-thumbnail-view-model, ytd-thumbnail, a#thumbnail');
    const rect = picture?.getBoundingClientRect();
    return rect?.width ? rect : link.getBoundingClientRect();
  }

  // ---------- Loading ahead of time ----------

  document.addEventListener(
    'pointerover',
    (event) => {
      if (event.pointerType !== 'mouse' || onVideoPage() || !settings.hoverPreload) return;
      const video = videoAt(event);
      if (video?.id === hover?.id) return;
      clearTimeout(hover?.timer);
      hover = video && { id: video.id, timer: setTimeout(() => prepare(video), HOVER_PRELOAD_MS) };
    },
    true,
  );

  // Pressing the button starts loading a moment before the click is finished.
  window.addEventListener(
    'pointerdown',
    (event) => {
      if (!isPlainClick(event) || onVideoPage()) return;
      const video = videoAt(event);
      if (video) prepare(video);
    },
    true,
  );

  function prepare(video) {
    // Speed mode never loads a video before you ask for it.
    if (!settings.zoom || settings.speedMode || onVideoPage()) return;
    if (zoom) return; // one video page at a time, to save memory
    if (document.hidden || navigator.connection?.saveData) return;
    if (spare?.id === video.id) return;
    discardSpare();
    spare = createPlayer(video, { hold: true });
    setMode(spare, 'preload');
    spare.expiry = setTimeout(discardSpare, PRELOAD_KEEP_MS);
  }

  function discardSpare() {
    if (!spare) return;
    clearTimeout(spare.expiry);
    destroy(spare.root);
    spare = null;
  }

  // A tab you've left shouldn't hold a video you haven't opened.
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) return;
    clearTimeout(hover?.timer);
    hover = null;
    discardSpare();
  });

  // ---------- Freeing memory ----------

  /**
   * Removing a video frame on its own leaves the whole video page in memory.
   * Sending it to a blank page first lets the browser free it.
   */
  function releaseFrame(frame) {
    return new Promise((resolve) => {
      let released = false;
      const finish = () => {
        if (released) return;
        released = true;
        frame.remove();
        resolve();
      };
      try {
        const page = frame.contentWindow;
        page.document.querySelector('video')?.pause();
        frame.addEventListener('load', () => {
          if (frame.contentWindow.location.href === 'about:blank') finish();
        });
        // replace() leaves the Back button alone.
        page.location.replace('about:blank');
        setTimeout(finish, 3000);
      } catch {
        finish();
      }
    });
  }

  /** Takes a window off the screen at once, then frees its video page. */
  function destroy(root) {
    root.removeAttribute('id');
    root.style.display = 'none';
    Promise.all([...root.querySelectorAll('iframe')].map(releaseFrame)).then(() => root.remove());
  }

  // ---------- Opening on click ----------

  // Ctrl+click and middle click still open videos in the usual way.
  window.addEventListener(
    'click',
    (event) => {
      // detail 0 means the keyboard "clicked" the link, so open it as normal.
      if (!isPlainClick(event) || event.detail === 0 || onVideoPage() || !settings.zoom) return;
      const video = videoAt(event);
      if (!video) return;

      event.preventDefault();
      event.stopImmediatePropagation();
      clearTimeout(hover?.timer);
      open(video, pictureRect(video.link));
    },
    true,
  );

  // ---------- Zoom window ----------

  function createPlayer(video, { hold }) {
    const root = document.createElement('div');
    root.id = 'ytz-root';

    const backdrop = document.createElement('div');
    backdrop.className = 'ytz-backdrop';
    backdrop.addEventListener('click', () => {
      // The second half of an accidental double-click lands here.
      if (performance.now() - openedAt > DOUBLE_CLICK_MS) close();
    });

    const box = document.createElement('div');
    box.className = 'ytz-box';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-label', 'Peek video player');

    // The thumbnail fills the video area until the video itself is playing.
    const poster = document.createElement('div');
    poster.className = 'ytz-poster';
    const spinner = document.createElement('div');
    spinner.className = 'ytz-spinner';
    poster.append(spinner);

    const controls = document.createElement('div');
    controls.className = 'ytz-mini-controls';
    controls.append(
      button('expand', 'Expand', () => setMode(zoom, 'window')),
      button('close', 'Close', () => close()),
    );

    box.append(poster, controls);
    root.append(backdrop, box);
    document.documentElement.append(root);

    const win = { root, backdrop, box, poster, frame: null, mode: 'window', lastSize: 'window' };
    loadFrame(win, video, { hold });
    return win;
  }

  // A fresh iframe per video keeps the browser's Back button working normally.
  function loadFrame(win, video, { hold = false } = {}) {
    const frame = document.createElement('iframe');
    frame.name = FRAME_NAME;
    frame.allow = 'autoplay; fullscreen; picture-in-picture; clipboard-write; encrypted-media';
    frame.allowFullscreen = true;
    if (hold) frame.dataset.hold = '1'; // load, but don't play yet
    frame.src = video.url;

    if (win.frame) {
      win.frame.style.display = 'none';
      releaseFrame(win.frame);
    }
    Object.assign(win, {
      frame,
      id: video.id,
      aspect: video.isShort ? 9 / 16 : 16 / 9, // corrected once the video reports in
      panelOpen: false,
      ready: false,
    });
    // The sharper picture doesn't exist for every video, so another sits under it.
    const picture = (name) =>
      `url("https://i.ytimg.com/vi/${encodeURIComponent(video.id)}/${name}.jpg")`;
    win.poster.style.backgroundImage = `${picture('maxresdefault')}, ${picture('hqdefault')}`;
    win.box.classList.remove('ytz-ready', 'ytz-playing');
    win.box.prepend(frame);

    // If the player never reports in, show the frame anyway.
    setTimeout(() => {
      if (win.frame === frame) win.box.classList.add('ytz-ready', 'ytz-playing');
    }, 10000);
  }

  /** Uncovers a loaded video that hasn't started, so any message on it shows. */
  function limitPoster(win) {
    const { frame } = win;
    setTimeout(() => {
      if (win.frame === frame) win.box.classList.add('ytz-playing');
    }, POSTER_LIMIT_MS);
  }

  function open(video, fromRect) {
    close({ animate: false });

    let win;
    if (spare?.id === video.id) {
      win = spare;
      spare = null;
      clearTimeout(win.expiry);
    } else {
      discardSpare();
      win = createPlayer(video, { hold: false });
    }

    zoom = win;
    openedAt = performance.now();
    win.fromRect = fromRect;
    delete win.frame.dataset.hold;
    setMode(win, 'window');
    send(win, { type: 'play' });
    if (win.ready) {
      win.frame.focus();
      limitPoster(win);
    }

    // Stop hover previews that are still playing behind the window.
    document.querySelectorAll('video').forEach((v) => v.pause());

    if (animated()) Motion.open(win, fromRect);
  }

  function setMode(win, mode) {
    if (!win) return;
    const before = win.box.getBoundingClientRect();
    const previous = win.mode;
    if (mode === 'window' || mode === 'full') win.lastSize = mode;
    win.mode = mode;
    win.root.dataset.mode = mode;
    if (win === zoom) {
      document.documentElement.classList.toggle('ytz-lock', mode === 'window' || mode === 'full');
    }
    layout(win);

    // Glide between the normal, full size and mini shapes.
    const visible = (name) => name === 'window' || name === 'full' || name === 'mini';
    if (win === zoom && previous !== mode && visible(previous) && visible(mode) && animated()) {
      Motion.resize(win, before);
    }
  }

  /** The largest window whose video area has exactly the video's shape. */
  function fitWindow(aspect, panelOpen) {
    const { clientWidth, clientHeight } = document.documentElement;
    const maxWidth = clientWidth * SIZE.screenShare;
    const maxHeight = (window.innerHeight || clientHeight) * SIZE.screenShare;
    const panel = panelOpen ? Math.round(Math.min(SIZE.panel, maxWidth * 0.42)) : 0;

    let bottom = SIZE.bottom;
    let videoWidth;
    let width;
    for (let pass = 0; pass < 2; pass++) {
      videoWidth = Math.min(maxWidth - panel, (maxHeight - SIZE.top - bottom) * aspect);
      width = Math.max(SIZE.minWidth, Math.round(videoWidth) + panel);
      if (width >= SIZE.narrowBelow) break;
      bottom = SIZE.narrowBottom;
    }
    const height = SIZE.top + Math.round(videoWidth / aspect) + bottom;
    return {
      width,
      height,
      bottom,
      panel,
      left: Math.round((clientWidth - width) / 2),
      top: Math.round(((window.innerHeight || clientHeight) - height) / 2),
    };
  }

  // Each shape works out where the window goes (`box`), where the video sits in
  // it (`area`, as space left over for the bars and panel), and the side panel's width.

  function miniShape(win) {
    const width = Math.round(Math.min(SIZE.miniWidth, SIZE.miniMaxHeight * win.aspect));
    return {
      box: {
        left: 'auto',
        top: 'auto',
        right: '24px',
        bottom: '24px',
        width: `${width}px`,
        height: `${Math.round(width / win.aspect)}px`,
      },
      area: { top: 0, right: 0, bottom: 0 },
      panelWidth: 0,
    };
  }

  function fullShape(win) {
    const { clientWidth } = document.documentElement;
    const panelWidth = Math.round(Math.min(SIZE.panel, clientWidth * 0.42));
    return {
      box: { left: '0', top: '0', right: 'auto', bottom: 'auto', width: '100%', height: '100%' },
      area: {
        top: SIZE.top,
        right: win.panelOpen ? panelWidth : 0,
        bottom: clientWidth < SIZE.narrowBelow ? SIZE.narrowBottom : SIZE.bottom,
      },
      panelWidth,
    };
  }

  function windowShape(win) {
    const fit = fitWindow(win.aspect, win.panelOpen);
    return {
      box: {
        left: `${fit.left}px`,
        top: `${fit.top}px`,
        right: 'auto',
        bottom: 'auto',
        width: `${fit.width}px`,
        height: `${fit.height}px`,
      },
      area: { top: SIZE.top, right: fit.panel, bottom: fit.bottom },
      panelWidth: fit.panel || Math.round(Math.min(SIZE.panel, fit.width * 0.42)),
    };
  }

  function layout(win) {
    if (win.mode === 'hidden') return;
    const shape = { mini: miniShape, full: fullShape }[win.mode]?.(win) ?? windowShape(win);

    win.area = shape.area;
    Object.assign(win.box.style, shape.box);
    Object.assign(win.poster.style, {
      top: `${shape.area.top}px`,
      right: `${shape.area.right}px`,
      bottom: `${shape.area.bottom}px`,
    });
    send(win, { type: 'layout', mode: win.mode, panelWidth: shape.panelWidth });
  }

  function close({ animate = true } = {}) {
    if (!zoom) return;
    const win = zoom;
    zoom = null;
    document.documentElement.classList.remove('ytz-lock');
    try {
      win.frame.contentDocument.querySelector('video').pause();
    } catch {
      // The frame has no video yet; removing it below stops playback anyway.
    }

    const remove = () => destroy(win.root);
    if (!animate || !animated() || win.mode === 'hidden') return remove();
    win.root.style.pointerEvents = 'none';
    win.box.style.pointerEvents = 'none';
    Motion.close(win, win.fromRect).finally(remove);
  }

  window.addEventListener('resize', () => {
    for (const win of [zoom, spare]) if (win) layout(win);
  });

  // ---------- Messages from the player ----------

  function send(win, message) {
    win?.frame?.contentWindow?.postMessage({ ytz: message }, location.origin);
  }

  window.addEventListener('message', (event) => {
    if (event.origin !== location.origin) return;
    const win = [zoom, spare].find((w) => w && event.source === w.frame.contentWindow);
    const message = event.data?.ytz;
    if (!win || !message) return;

    // These also matter while a window is still loading out of sight.
    switch (message.type) {
      case 'hello':
        layout(win);
        return;
      case 'aspect':
        if (message.width > 0 && message.height > 0) {
          win.aspect = message.width / message.height;
          layout(win);
        }
        return;
      case 'ready':
        win.ready = true;
        win.box.classList.add('ytz-ready');
        if (win === zoom) {
          win.frame.focus();
          limitPoster(win);
        }
        layout(win);
        return;
      case 'playing':
        win.box.classList.add('ytz-ready', 'ytz-playing');
        return;
    }
    if (win !== zoom) return;

    switch (message.type) {
      case 'panel':
        win.panelOpen = Boolean(message.open);
        layout(win);
        break;
      case 'close':
        close();
        break;
      case 'mini':
        setMode(win, 'mini');
        break;
      case 'toggle-full':
        setMode(win, win.mode === 'full' ? 'window' : 'full');
        break;
      case 'float-start':
        setMode(win, 'hidden');
        break;
      case 'float-end':
        if (win.mode === 'hidden') setMode(win, win.lastSize);
        break;
      case 'open-video': {
        const video = parseVideo(message.url);
        if (video) {
          loadFrame(win, video);
          setMode(win, win.lastSize);
        }
        break;
      }
      case 'navigate': {
        const url = new URL(message.url, location.origin);
        if (url.protocol === 'https:') location.assign(url.href);
        break;
      }
    }
  });

  // ---------- Keyboard and YouTube navigation ----------

  window.addEventListener(
    'keydown',
    (event) => {
      if (event.key !== 'Escape' || !zoom) return;
      if (zoom.mode !== 'window' && zoom.mode !== 'full') return;
      event.preventDefault();
      event.stopImmediatePropagation();
      close();
    },
    true,
  );

  // The mini player stays while you browse; opening a video page closes it.
  document.addEventListener('yt-navigate-finish', () => {
    clearTimeout(hover?.timer);
    hover = null;
    discardSpare();
    if (!zoom) return;
    const staysOpen = zoom.mode === 'mini' || zoom.mode === 'hidden';
    if (onVideoPage() || !staysOpen) close({ animate: false });
  });
})();
