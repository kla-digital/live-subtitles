# Live subtitles for the panel (English speech, French text)

A full-screen Chrome page: the panel background with French subtitles in the top band.

## Run on the Mac

1. Double-click `start.command` (first time: right-click, Open). It asks once for the OpenAI API key,
   starts the local server, keeps the Mac awake and opens `http://localhost:4173` in Chrome.
   Terminal alternative: `cd` into this folder, then `node server.mjs`.
2. In the page: choose the engine and the microphone, press **Start**, allow the microphone.
3. Press **F** for full screen on the projector. The control bar hides after 3 seconds and comes
   back when the mouse moves.

## Engines

- **OpenAI live translation**: `gpt-realtime-translate`, French text arrives while the speaker is
  still talking. Needs an API key from platform.openai.com (a ChatGPT subscription does not include
  one) with a few dollars of credit; the panel costs about 3 USD (0.034 USD per minute).
- **Chrome built-in (no key)**: Chrome's speech recognition plus Chrome's on-device translation. It
  uses the microphone set in Chrome's settings (chrome://settings/content/microphone). The first
  start downloads the French model, so start it once before the event.

## Rehearsal (before the event)

1. Chrome engine first (no key), then OpenAI, each for 15 minutes on the real microphone.
2. Open `http://localhost:4173/?rotate=2`: the OpenAI session renews after 2 minutes at the next
   pause and the status line shows "Session renewed at …". Subtitles must keep flowing.
3. Turn Wi-Fi off for 10 seconds, then on: the dot in the top right corner goes amber, then green.
4. Press **Test text** and read it from the back of the room; adjust the size.
5. Mute the Mac's sound output. Plug in the power cable. Turn on Do Not Disturb.

## Controls

Text size `A−` `A+` (or `-` `+`), number of lines, optional English line, `C` clears, **Test text**
shows sample French to check legibility from the back of the room, **Save transcript** downloads
what was shown.

## Recordings and backtests

Each time you press Start, the microphone audio is saved to `recordings/<date>_<time>-<engine>.webm`,
and the transcript to a `.txt` with the same name when you press Stop. To run a saved recording
through the OpenAI engine again in place of the microphone, open
`http://localhost:4173/?replay=recordings/<name>.webm` and press **Start**.

## What it does by itself

Reconnects when the connection drops, opens a fresh OpenAI session after 40 minutes at the next
pause, restarts Chrome's recognition when it stops, keeps the screen awake, fades the subtitles
after 7 seconds of silence.

## Files

`index.html` page and engines · `server.mjs` local server (127.0.0.1 only; creates short-lived
OpenAI client secrets) · `background.png` your own 1920×1080 slide, not in the repo · `TERMS` at the top of the
script in `index.html` lists spoken terms to correct on screen (AMCO, AMSF).

## Setup notes

- **Background**: put your own 1920×1080 image next to `index.html` as `background.png`. Without it
  the page shows a plain light background. The subtitles sit in the top band, so keep that area empty.
- **API key**: `openai-key.txt`, `.env` (`OPENAI_API_KEY=sk-...`) or the `OPENAI_API_KEY` environment
  variable. All three are read by `server.mjs` only and are excluded from git, as is `recordings/`.
- **Font**: Manrope, under the SIL Open Font License 1.1.
