# Peek

Peek at a YouTube video without leaving the page.

![Demo: opening a video in Peek, using its tools and side panels, the mini player and home page settings](demo/peek-demo.gif)

<sub>Sample video: Bowie Unleashed, Blender Studio on YouTube.</sub>

Peek is a browser extension for desktop YouTube, built for Brave. Click a video and it opens in a pop-up player over the page you're on.

## Features

**Peek player**
- Opens on click, sized to the video's shape
- Mini player, floating window and full size
- Playback speed, volume boost and brightness sliders
- Screenshots and link copying
- Description, comments, searchable transcript and recommendations in a side panel

**Home page**
- Choose how many videos show per row, and how much space sits at the sides
- Filter by video length and upload date
- Limit how many videos show from one channel, on the home page and in recommendations

**All of YouTube**
- Hide Shorts
- Calm ALL-CAPS titles
- Speed mode: no animations, video previews or hover loading
- Free up memory: one button reopens your YouTube tabs in fresh tabs, keeping your place in each video

## Install

1. Download or clone this repository.
2. Open `brave://extensions`.
3. Turn on **Developer mode**.
4. Click **Load unpacked** and choose the `youtube-zoom` folder.
5. Reload any open YouTube tabs.

Click the Peek icon in the toolbar to change settings.

Use **Ctrl+click** or middle-click to open a video the usual way.

## Privacy

Peek has no analytics or tracking, and no server of its own. It runs only on `www.youtube.com`, loads thumbnails from `i.ytimg.com`, and saves your settings in your browser.

With **Load videos on hover** on, resting the mouse on a video starts loading it from YouTube before you click.

## Project layout

```
youtube-zoom/            the extension; load this folder in Brave
  manifest.json
  icons/                 toolbar and store icons (icon.svg is the source)
  src/
    background.js        swaps tabs for fresh ones for "Free up memory"
    shared/              helpers and the settings every part uses
    features/            changes to YouTube pages: filters, channel limit,
                         Shorts, titles, Speed mode
    page/                the pop-up window that opens over YouTube
    player/              what runs inside that window: toolbar, sliders,
                         transcript, volume boost
    popup/               the settings window behind the toolbar icon
demo/                    the demo GIF used above
```

Each script adds one named object, such as `YTZSlider`, that the others use, so the order of the scripts in `manifest.json` matters.

## Built with

Plain JavaScript, HTML and CSS using Chrome's Manifest V3, with no libraries or build step. The code was written with [Claude Code](https://claude.com/claude-code).

## Limitations

- YouTube changes its pages often, so features can stop working until updated.
- It has been tested mainly in Brave.
- Brave keeps some memory from every YouTube page shown inside a tab until that tab closes, including videos opened in Peek. This also happens without Peek. **Free up memory** gets it back.

Peek is an independent project and is not affiliated with or endorsed by YouTube or Google.
