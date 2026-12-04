// The zoom window's animations. Used by page.js.
globalThis.YTZMotion = (() => {
  const SPRING = 'cubic-bezier(0.2, 0.9, 0.25, 1.08)'; // overshoots very slightly
  const GLIDE = 'cubic-bezier(0.3, 0.8, 0.25, 1)';
  const LEAVE = 'cubic-bezier(0.45, 0, 0.75, 0.4)';

  const allowed = () => !matchMedia('(prefers-reduced-motion: reduce)').matches;

  /**
   * The window drawn so that only its video area shows, sitting exactly on a
   * thumbnail. Returns null if there is no thumbnail to use.
   */
  function onThumbnail(win, thumbnail) {
    if (!thumbnail?.width) return null;
    const box = win.box.getBoundingClientRect();
    const { top, right, bottom } = win.area;
    const width = box.width - right;
    const height = box.height - top - bottom;
    const scale = thumbnail.width / width;
    const x = thumbnail.left - box.left;
    const y = thumbnail.top + (thumbnail.height - height * scale) / 2 - box.top - top * scale;
    return {
      transform: `translate(${x}px, ${y}px) scale(${scale})`,
      clipPath: `inset(${top}px ${right}px ${bottom}px 0px round ${12 / scale}px)`,
    };
  }

  const SETTLED = { transform: 'translate(0px, 0px) scale(1)', clipPath: 'inset(0px round 12px)' };

  /** The thumbnail lifts off the page and grows into the player. */
  function open(win, thumbnail) {
    const start = onThumbnail(win, thumbnail) ?? { transform: 'scale(0.9)' };
    win.backdrop.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300, easing: 'ease-out' });
    win.box.animate(
      [
        { ...start, opacity: 0.7 },
        { opacity: 1, offset: 0.35 },
        { ...(start.clipPath ? SETTLED : { transform: 'none' }), opacity: 1 },
      ],
      { duration: 420, easing: SPRING },
    );
  }

  /** The reverse: back into the thumbnail it came from. */
  function close(win, thumbnail) {
    const options = { duration: 260, easing: LEAVE, fill: 'forwards' };
    if (win.mode === 'mini') {
      return win.box.animate(
        [{ opacity: 1 }, { opacity: 0, transform: 'translateY(40px) scale(0.85)' }],
        options,
      ).finished;
    }
    win.backdrop.animate([{ opacity: 1 }, { opacity: 0 }], options);
    // Full size hides its rounded corners, and may be far from the thumbnail.
    const end = win.mode === 'window' ? onThumbnail(win, thumbnail) : null;
    const frames = end
      ? [{ ...SETTLED, opacity: 1 }, { opacity: 1, offset: 0.7 }, { ...end, opacity: 0 }]
      : [{ opacity: 1 }, { opacity: 0, transform: 'scale(0.94)' }];
    // Scaling from the centre suits the plain fade.
    if (!end) win.box.style.transformOrigin = '50% 50%';
    return win.box.animate(frames, options).finished;
  }

  /** Glides from an earlier position and size to the current one. */
  function resize(win, before) {
    const after = win.box.getBoundingClientRect();
    if (!before.width || !after.width) return;
    win.box.animate(
      [
        {
          transform: `translate(${before.left - after.left}px, ${before.top - after.top}px) scale(${before.width / after.width}, ${before.height / after.height})`,
        },
        { transform: 'none' },
      ],
      { duration: 340, easing: GLIDE },
    );
  }

  return { allowed, open, close, resize };
})();
