// Helpers used by both the YouTube page (page.js) and the zoom player (player.js).
globalThis.YTZ = (() => {
  const FRAME_NAME = 'ytz-frame';

  const ICONS = {
    close: 'M6 6l12 12M18 6L6 18',
    mini: 'M3 5h18v14H3zM12 12h6v4h-6z',
    float: 'M10 19H3V5h18v6M13 14h8v6h-8z',
    camera: 'M3 8h4l2-3h6l2 3h4v11H3zM12 10a3.5 3.5 0 1 0 0 7a3.5 3.5 0 1 0 0-7',
    speed: 'M4 18a9 9 0 1 1 16 0M12 14l4-4',
    expand: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5',
    link: 'M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1',
    like: 'M4 10h4v10H4zM8 11l4-8c2 0 3 1 2.500 3L14 9h5a2 2 0 0 1 2 2.300l-1.200 7a2 2 0 0 1-2 1.700H8',
    dislike: 'M4 14h4V4H4zM8 13l4 8c2 0 3-1 2.500-3L14 15h5a2 2 0 0 0 2-2.300l-1.200-7a2 2 0 0 0-2-1.700H8',
    info: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18M12 11v6M12 7.500v.5',
    comments: 'M4 4h16v13H9l-5 4z',
    list: 'M3 6h12M3 12h12M3 18h8M16 14l5 3.500l-5 3.500z',
    transcript: 'M5 3h14v18H5zM8 8h8M8 12h8M8 16h5',
    boost: 'M4 9v6h4l5 4V5L8 9zM17 9v6M14.500 12h5',
    brightness:
      'M12 8a4 4 0 1 0 0 8a4 4 0 0 0 0-8M12 2.500v2M12 19.500v2M2.500 12h2M19.500 12h2M5.300 5.300l1.400 1.400M17.300 17.300l1.400 1.400M5.300 18.700l1.400-1.400M17.300 6.700l1.400-1.400',
  };

  function icon(name) {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS(ns, 'path');
    path.setAttribute('d', ICONS[name]);
    svg.append(path);
    return svg;
  }

  function button(iconName, label, onClick, { showLabel = false } = {}) {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'ytz-button';
    el.title = label;
    el.setAttribute('aria-label', label);
    el.append(icon(iconName));
    if (showLabel) {
      const text = document.createElement('span');
      text.textContent = label;
      el.append(text);
    }
    el.addEventListener('click', onClick);
    return el;
  }

  /** Reads a link as a video: returns { id, url, isShort } for watch and Shorts links. */
  function parseVideo(href) {
    let url;
    try {
      url = new URL(href, location.origin);
    } catch {
      return null;
    }
    if (url.origin !== location.origin) return null;
    if (url.pathname === '/watch' && url.searchParams.get('v')) {
      return { id: url.searchParams.get('v'), url: url.href, isShort: false };
    }
    const short = url.pathname.match(/^\/shorts\/([\w-]+)/);
    if (short) return { id: short[1], url: `${url.origin}/watch?v=${short[1]}`, isShort: true };
    return null;
  }

  /** The link a click landed on. Clicks on buttons inside a link are ignored. */
  function clickedLink(event) {
    for (const node of event.composedPath()) {
      if (!(node instanceof Element)) continue;
      if (node.matches('button, input, [role="button"]:not(a)')) return null;
      if (node.matches('a[href]')) return node;
    }
    return null;
  }

  /**
   * The channel a video card belongs to, as lower-case text, or null if the
   * card doesn't name one (ads, Shorts, mixes). Works on YouTube's old and new cards.
   */
  function channelOf(card) {
    const name =
      card.querySelector('ytd-channel-name #text, ytd-channel-name a')?.textContent ??
      card.querySelector('yt-content-metadata-view-model .ytContentMetadataViewModelMetadataText')
        ?.textContent;
    const text = name?.replace(/\s+/g, ' ').trim().toLowerCase();
    // A view count where the name should be means this card has no channel.
    return text && !/^\d[\d.,]*\s?[kmb]?(\s|$)/.test(text) ? text : null;
  }

  const isPlainClick = (e) =>
    e.isTrusted && e.button === 0 && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey;

  return { FRAME_NAME, button, icon, parseVideo, clickedLink, channelOf, isPlainClick };
})();
