// Turns SHOUTING video titles into normal text.
globalThis.YTZTitles = (() => {
  // Capitals that are meant to be capitals.
  const KEEP = new Set(
    ('AI AMA API ASMR ATV BBC BMW CEO CGI CIA CPU DIY DLC EU EV FBI FIFA FPS GPU GTA HD HDR IBM ' +
      'II III ISS IV JDM JWST LED LEGO MMA NASA NBA NFL NHL NPC NSW OLED PC PS RGB RPG RTX SUV ' +
      'TV UFC UFO UK UN USA USB VFX VR VS WW WWE WWII XL').split(' '),
  );
  // Short ordinary words, so they aren't mistaken for acronyms.
  const ORDINARY = new Set(
    ('ACT ADD AGE AGO AIR ALL AM AN AND ANY ARE ART AS ASK AT BAD BAG BE BED BIG BIT BOX BOY ' +
      'BUT BUY BY CAN CAR CAT CUT DAD DAY DID DO DOG EAT EGG END FAR FEW FIX FOR FUN GET GO GOT ' +
      'GUY GYM HAS HE HER HIM HIS HOT HOW ICE IF IN IS IT ITS JOB KID LET LOT MAD MAN MAP ME ' +
      'MIX MOM MY NEW NO NOT NOW OF OFF OH OLD OMG ON ONE OR OUR OUT OWN PAY PRO PUT RED RUN ' +
      'SAD SAY SEA SEE SHE SIX SKY SO SUN TEN THE TO TOO TOP TRY TWO UP USE WAR WAS WAY WE WHO ' +
      'WHY WIN YES YET YOU').split(' '),
  );

  const SELECTORS = [
    'a.ytLockupMetadataViewModelTitle',
    '.shortsLockupViewModelHostMetadataTitle a',
    'yt-formatted-string#video-title',
    'a#video-title',
    'span#video-title',
    'ytd-watch-metadata h1 yt-formatted-string',
  ].join(',');

  const seen = new WeakMap(); // text node -> { original, shown }
  let enabled = false;

  function isShouting(text) {
    const letters = text.match(/[\p{Lu}\p{Ll}]/gu) ?? [];
    const capitals = text.match(/\p{Lu}/gu) ?? [];
    return letters.length >= 8 && capitals.length / letters.length > 0.7;
  }

  /** True when most words start with a capital, As In This Style. */
  function isTitleCase(text) {
    const words = text.match(/\p{L}{4,}/gu) ?? [];
    const capitalised = words.filter((word) => /^\p{Lu}\p{Ll}/u.test(word));
    return words.length > 0 && capitalised.length * 2 >= words.length;
  }

  function calm(text, whole = text) {
    const shouting = isShouting(whole);
    const titleCase = !shouting && isTitleCase(whole);
    return text
      .replace(/[\p{L}\p{M}\p{N}'’]+/gu, (word, offset) => {
        const capitals = word.length > 1 && /\p{Lu}/u.test(word) && word === word.toUpperCase();
        if (!capitals || /\p{N}/u.test(word) || KEEP.has(word)) return word;
        if (/^I['’]/.test(word)) return `I${word.slice(1).toLowerCase()}`;
        // In a normal title, a short unfamiliar word is probably an acronym.
        if (!shouting && word.length < 4 && !ORDINARY.has(word)) return word;
        const lower = word.toLowerCase();
        const startsSentence = /(^|[.!?:|(\[\-–—]\s*)$/.test(text.slice(0, offset).trimEnd());
        return startsSentence || titleCase ? lower[0].toUpperCase() + lower.slice(1) : lower;
      })
      .replace(/([!?])\1+/g, '$1');
  }

  function apply() {
    for (const element of document.querySelectorAll(SELECTORS)) {
      const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
      const nodes = [];
      while (walker.nextNode()) {
        const node = walker.currentNode;
        let record = seen.get(node);
        // YouTube reuses elements, so new text replaces what was remembered.
        if (!record || node.nodeValue !== record.shown) {
          record = { original: node.nodeValue, shown: node.nodeValue };
          seen.set(node, record);
        }
        nodes.push([node, record]);
      }
      const whole = nodes.map(([, record]) => record.original).join('').trim();
      for (const [node, record] of nodes) {
        const next = enabled ? calm(record.original, whole) : record.original;
        if (node.nodeValue !== next) node.nodeValue = next;
        record.shown = next;
      }
    }
  }

  globalThis.YTZSettings.watch((settings) => {
    enabled = settings.calmTitles;
    apply();
  });
  setInterval(apply, 400);

  /** For titles the extension writes itself. */
  const display = (title) => (enabled ? calm(title) : title);

  return { calm, display };
})();
