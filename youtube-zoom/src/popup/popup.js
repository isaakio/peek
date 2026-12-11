// The settings window that opens from the toolbar icon.
(async () => {
  const Settings = globalThis.YTZSettings;
  const $ = (id) => document.getElementById(id);
  const settings = await Settings.load();

  for (const id of ['speedMode', 'hideShorts', 'calmTitles', 'zoom', 'hoverPreload']) {
    $(id).checked = settings[id];
    $(id).addEventListener('change', () => Settings.save({ [id]: $(id).checked }));
  }

  // Speed mode overrides hover loading, so show that it is off for now.
  function showSpeedMode() {
    const on = $('speedMode').checked;
    $('hoverPreload').disabled = on;
    $('hoverPreload-label').textContent = on
      ? 'Load videos on hover (off in speed mode)'
      : 'Load videos on hover (uses more data)';
  }
  $('speedMode').addEventListener('change', showSpeedMode);
  showSpeedMode();

  for (const id of ['columns', 'homeMaxAgeDays', 'maxPerChannel']) {
    $(id).value = String(settings[id]);
    $(id).addEventListener('change', () => Settings.save({ [id]: Number($(id).value) }));
  }

  // Video length: both boxes are checked together before saving.
  const lengths = ['homeMinMinutes', 'homeMaxMinutes'];
  function lengthError() {
    const [min, max] = lengths.map((id) => Number($(id).value || 0));
    if (lengths.some((id) => !$(id).validity.valid) || min < 0 || max < 0) {
      return 'Use whole numbers of minutes.';
    }
    return max && min > max ? '"At least" is longer than "At most".' : '';
  }
  for (const id of lengths) {
    $(id).value = settings[id] || '';
    $(id).addEventListener('input', () => {
      $('length-error').textContent = lengthError();
      if (lengthError()) return;
      Settings.save(Object.fromEntries(lengths.map((key) => [key, Number($(key).value || 0)])));
    });
  }

  const slider = $('sideSpace');
  function showSideSpace() {
    const value = Number(slider.value);
    const text = value ? `${value}% each side` : 'YouTube default';
    $('sideSpace-value').textContent = text;
    slider.setAttribute('aria-valuetext', text);
  }
  slider.value = String(settings.sideSpace);
  showSideSpace();
  // Save while dragging, so the page moves with the slider.
  slider.addEventListener('input', () => {
    showSideSpace();
    Settings.save({ sideSpace: Number(slider.value) });
  });

  // Each YouTube tab sees this change and is swapped for a fresh one (refresh.js).
  const freeButton = $('freeMemory');
  const freeStatus = $('freeMemory-status');
  freeButton.addEventListener('click', async () => {
    freeButton.disabled = true;
    freeStatus.textContent = 'Reopening your YouTube tabs…';
    await chrome.storage.local.set({ [Settings.FREE_MEMORY_KEY]: Date.now() });
    setTimeout(() => {
      freeButton.disabled = false;
      freeStatus.textContent = 'Done. Your YouTube tabs are fresh.';
    }, 2000);
  });
})();
