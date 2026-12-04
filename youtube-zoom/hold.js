// Runs in the page's own JavaScript world, inside the zoom window's frame only.
// While a video is loading ahead of time it must not start, because YouTube
// counts a started video as watched.
(() => {
  if (window === window.top || window.name !== 'ytz-frame') return;

  const play = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function (...args) {
    if (window.frameElement?.dataset.hold !== '1') return play.apply(this, args);
    // The same answer the browser gives when it blocks autoplay.
    return Promise.reject(new DOMException('Waiting until the video is opened', 'NotAllowedError'));
  };
})();
