# Marketing videos

Source for the short vertical video ads (Instagram Reels and Stories, 1080x1920, 30 fps).
The videos are built in code from real app screens, so they never show UI that does not exist.
No media is kept in git: screens are recaptured, clips and audio are supplied each time.

## Status (2 December 2026)

- English only. Five videos: `days`, `expiry`, `gobag`, `scan`, `privacy`. A sixth, `anepc`, is
  Portuguese only and parked. Portuguese copy is still in `src/defs.js` but is no longer produced.
- Every video follows one shape: a moment, a worry, the turn (the app, on real screens), the
  relief, the invitation. Each line is both the burned-in caption and the voice-over line.
- Openings are full-screen b-roll clips with the hook in white over the top third.
- Sound effects are synthesised in `src/sfx.py` (no samples, nothing to license).
- Voice-over so far: Piper voice `en_US-joe-medium` (CC0). The owner wants to replace it with an
  ElevenLabs male voice through the ElevenLabs connector.
- B-roll so far: six clips the owner generated with Grok (704x1280, 24 fps, 6 s). Better ones
  (dark pine green, a packed go-bag, 8 s) were requested from the owner's local session; see
  `copy/grok-broll-brief.md` for the original brief. The owner attaches clips to the session.

## Next steps

1. Run `bash marketing/prepare.sh` (builds the app with test flags, captures screens, copies stills).
2. Ask the owner to attach the b-roll clips; save them as `marketing/broll-in/broll-<name>.mp4`
   (`days`, `expiry`, `gobag`, `scan`; `anepc` and `print` only for the parked video), then run
   `prepare.sh` again.
3. Render: `node marketing/src/render.mjs video days:en expiry:en gobag:en scan:en privacy:en`.
   Output lands in `marketing/out/` with a cover PNG, a `meta-*.json` (script and sound-effect
   timings) and the sound-effects WAV for each video.
4. Voice-over with ElevenLabs: for each video read `out/meta-<video>-en.json`; every entry of
   `script` has `t0`, `t1` and the line `s`. Generate one audio file per line, place it at
   `t0 + 0.12` s (the closing `voOnly` line at `t0`), keep it inside the gap before the next
   line, and mix over `out/sfx-<video>-en.wav` at about half level. `src/vo.py` does exactly this
   with Piper and is the model to follow. Say the name as "My Prep Stock".
5. Mux without re-rendering the picture:
   `ffmpeg -i out/myprepstock-<v>-en.mp4 -i <mix>.wav -map 0:v -map 1:a -c:v copy -c:a aac -b:a 192k -shortest final/myprepstock-<v>-en.mp4`
6. Send the owner the finished files. Do not commit media.

## Files

- `src/stage.html`: the animation engine. Everything is a Web Animation spanning the whole
  video, so `window.seek(t)` gives an exact frame. Builders: `clip`, `text`, `phone`, `rows`,
  `endcard`. The phone scrolls and zooms real screenshots and draws a highlight ring.
- `src/defs.js`: storyboards and scripts. `story()` lays out the timeline from the line lengths.
- `src/render.mjs`: steps Chromium through every frame and pipes JPEGs to ffmpeg.
- `src/capture.mjs`: captures the app screens from the test-flag build (`?seed=store`).
- `src/sfx.py`, `src/vo.py`: sound effects and the Piper voice-over mix (need numpy and scipy;
  `vo.py` also needs `piper-tts` and a voice model).
- `copy/`: the scripts with timecodes, Instagram captions and hashtags, and the Grok brief.

## Rules that apply here

- Only claim shipped features (see the README at the repo root). No sync, sharing or paid plans.
- Calm and practical. No disaster imagery, no fear, no medical or safety guarantees.
- No people, real brands, logos or readable labels in generated footage.
- Keep text out of the top 250 px and bottom 340 px (Instagram's own interface).
- Cost: get the owner's approval before any paid generation.
- Known gaps: the label-reading capture flow (`ocr` in `capture.mjs`) does not run headless, so
  the scan video uses the repo's existing 390 px screenshot for that beat. The sample household
  has no car kit, so no car-kit screen is shown.
