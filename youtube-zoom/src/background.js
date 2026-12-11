// "Free up memory": swaps a YouTube tab for a fresh one at the same spot.
// YouTube pages that were closed inside a tab stay in that tab's browser
// process until the process ends, and a reload keeps the same process, so
// only a new tab gets the memory back. Asked for by refresh.js in each tab.
chrome.runtime.onMessage.addListener((message, sender) => {
  if (message?.type !== 'peek-replace-tab' || !sender.tab) return;
  const old = sender.tab;
  const url = new URL(message.url);
  if (url.origin !== 'https://www.youtube.com') return;

  chrome.tabs
    .create({
      url: url.href,
      windowId: old.windowId,
      index: old.index + 1,
      active: old.active,
      pinned: old.pinned,
    })
    .then(() => chrome.tabs.remove(old.id))
    .catch(() => {});
});
