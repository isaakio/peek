// The zoom player's volume boost. Used by player.js.
globalThis.YTZBoost = (() => {
  const MAX_PERCENT = 300;

  let level = 1; // 1 is YouTube's normal maximum
  let audio = null; // { video, nodes }: set up the first time you boost
  let slider = null;
  let button = null;
  let getVideo = () => null;
  let showError = () => {};

  const label = (percent) => (percent > 100 ? `${percent}%` : 'Off');

  /** Builds the slider that drops down from the Boost button. */
  function build(options) {
    ({ button, videoGetter: getVideo, onError: showError } = options);
    slider = globalThis.YTZSlider.create({
      button,
      title: 'Volume boost',
      min: 100,
      max: MAX_PERCENT,
      step: 5,
      value: 100,
      format: label,
      onInput: (percent) => set(percent / 100),
    });
    show();
    return slider;
  }

  /** Updates the slider's reading and the button. */
  function show() {
    const percent = Math.round(level * 100);
    slider.show(percent);
    button.querySelector('span').textContent = level > 1 ? label(percent) : 'Boost';
    button.classList.toggle('ytz-number', level > 1);
    button.setAttribute('aria-pressed', String(level > 1));
  }

  // A limiter softens the peaks to reduce crackle.
  async function connect(video) {
    const context = new AudioContext();
    await context.resume();
    // Sound sent through a context that isn't running would be silent.
    if (context.state !== 'running') {
      context.close();
      throw new Error('audio is blocked');
    }
    const source = context.createMediaElementSource(video);
    const gain = context.createGain();
    const limiter = context.createDynamicsCompressor();
    limiter.threshold.value = -3;
    limiter.knee.value = 0;
    limiter.ratio.value = 20;
    limiter.attack.value = 0.003;
    source.connect(gain);
    gain.connect(context.destination);
    limiter.connect(context.destination);
    return { context, gain, limiter, limited: false };
  }

  async function set(next) {
    level = next;
    show();
    const video = getVideo();
    if (!video || (!audio && level === 1)) return;
    try {
      // Dragging fires many changes, but the sound must be set up only once.
      if (audio?.video !== video) audio = { video, nodes: connect(video) };
      const nodes = await audio.nodes;
      const limited = level > 1;
      if (nodes.limited !== limited) {
        nodes.gain.disconnect();
        nodes.gain.connect(limited ? nodes.limiter : nodes.context.destination);
        nodes.limited = limited;
      }
      nodes.gain.gain.value = level;
    } catch {
      audio = null;
      level = 1;
      show();
      showError('Could not boost the volume on this video');
    }
  }

  return { build };
})();
