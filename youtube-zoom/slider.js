// A slider that drops down from a button in the zoom player's top bar.
globalThis.YTZSlider = (() => {
  const all = [];

  function element(tag, className, text) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text) el.textContent = text;
    return el;
  }

  function create({ button, title, min, max, step, value, format, onInput, presets = [] }) {
    const root = element('div', 'ytz-slider');
    root.hidden = true;
    root.setAttribute('role', 'group');
    root.setAttribute('aria-label', title);

    const head = element('div', 'ytz-slider-head');
    const output = element('output');
    head.append(element('span', '', title), output);

    const input = element('input');
    input.type = 'range';
    input.min = String(min);
    input.max = String(max);
    input.step = String(step);
    input.setAttribute('aria-label', title);
    input.addEventListener('input', () => {
      show(Number(input.value));
      onInput(Number(input.value));
    });
    // Arrow keys move the slider instead of skipping through the video.
    for (const type of ['keydown', 'keyup', 'keypress']) {
      input.addEventListener(type, (event) => {
        if (event.key !== 'Escape') event.stopPropagation();
      });
    }
    root.append(head, input);

    // Quick choices under the slider.
    const choices = presets.map((preset) => {
      const choice = element('button', '', format(preset));
      choice.type = 'button';
      choice.addEventListener('click', () => {
        show(preset);
        onInput(preset);
      });
      return { preset, choice };
    });
    if (choices.length) {
      const row = element('div', 'ytz-slider-presets');
      row.append(...choices.map(({ choice }) => choice));
      root.append(row);
    }

    /** Updates the reading to match a value, without reporting a change. */
    function show(next) {
      const text = format(next);
      if (Number(input.value) !== next) input.value = String(next);
      if (output.textContent !== text) output.textContent = text;
      input.setAttribute('aria-valuetext', text);
      for (const { preset, choice } of choices) {
        choice.setAttribute('aria-pressed', String(preset === next));
      }
    }

    function open() {
      all.forEach((other) => other.close());
      root.hidden = false;
      button.setAttribute('aria-expanded', 'true');
      // Centre it under the button, keeping it inside the window.
      const { left, width } = button.getBoundingClientRect();
      const centred = left + width / 2 - root.offsetWidth / 2;
      const furthest = window.innerWidth - root.offsetWidth - 8;
      root.style.left = `${Math.max(8, Math.min(centred, furthest))}px`;
      input.focus();
    }

    /** Hides the slider. Returns true if it was showing. */
    function close() {
      if (root.hidden) return false;
      root.hidden = true;
      button.setAttribute('aria-expanded', 'false');
      return true;
    }

    // A press anywhere else puts the slider away.
    window.addEventListener(
      'pointerdown',
      (event) => {
        const path = event.composedPath();
        if (!path.includes(root) && !path.includes(button)) close();
      },
      true,
    );

    button.setAttribute('aria-expanded', 'false');
    show(value);

    const slider = { element: root, show, close, toggle: () => (root.hidden ? open() : close()) };
    all.push(slider);
    return slider;
  }

  /** Hides any open slider. Returns true if there was one. */
  const closeAll = () => all.map((slider) => slider.close()).includes(true);

  return { create, closeAll };
})();
