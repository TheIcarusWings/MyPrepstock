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
- Voice-over: ElevenLabs voice "George - Warm, Captivating Storyteller" (premade, British), model
  `eleven_v4`, one take per line through the ElevenLabs connector. The five scripts cost about 1,100
  credits. The account was on the free plan, which may not cover commercial use: check the plan
  before the videos run as ads. The earlier Piper voice (`src/vo.py`) is kept as a free fallback.
- B-roll: four clips the owner generated with Grok (720x1280, 24 fps, 193 frames, 8 s), already
  graded dark pine, so `prepare.sh` only scales, crops and sharpens them. `copy/grok-broll-brief.md`
  has the original brief. The owner attaches the clips to the session.
- All five English videos were finished and sent to the owner on 2 December 2026. Media is not in
  git, so a new session has to rebuild them with the steps below.

## How to rebuild

1. Run `bash marketing/prepare.sh` (builds the app with test flags, captures screens, copies stills).
2. Ask the owner to attach the b-roll clips; save them as `marketing/broll-in/broll-<name>.mp4`
   (`days`, `expiry`, `gobag`, `scan`; `anepc` and `print` only for the parked video), then run
   `prepare.sh` again. `clip()` in `src/stage.html` expects 193 frames per clip and `story()` in
   `src/defs.js` times the opening for 8 s; change both if the clips have another length.
3. Check stills of each opening first, for example
   `node marketing/src/render.mjs still days:en:1.5,5,7.5`, then render:
   `node marketing/src/render.mjs video days:en expiry:en gobag:en scan:en privacy:en`.
   Output lands in `marketing/out/` with a cover PNG, a `meta-*.json` (script and sound-effect
   timings) and the sound-effects WAV for each video.
4. Voice-over with ElevenLabs: generate one audio file per script line (get the owner's approval
   for the cost first), saying the name as "My Prep Stock". Two takes are generated joined so they
   sound like one sentence and one list, and are cut apart at the pauses by the mixer:
   "An app that knows what's in your house... should keep it to itself." and
   "No account. No tracking. Works offline." The closing line is the same in every video.
   Save the files under `marketing/tts/<voice>/` with an `index.json` that maps each spoken text to
   `{"file": ..., "words": [{"text", "start", "end"}]}` (the word timings come with the generation
   result). The audio is downloaded from `elevenlabsusercontent.com`, which must be an allowed host.
5. Mix: `python3 src/vo_files.py out/meta-<v>-en.json out/sfx-<v>-en.wav tts/<voice>/index.json tts/mix/<v>-en.wav`
   (run from `marketing/`). It places each line at `t0 + 0.12` s (the closing `voOnly` line at
   `t0`), levels the lines, mixes them over the sound effects at about half level and prints one
   row per line; `OVER` means a line does not fit before the next one.
6. Mux without re-rendering the picture:
   `ffmpeg -i out/myprepstock-<v>-en.mp4 -i tts/mix/<v>-en.wav -map 0:v -map 1:a -c:v copy -c:a aac -b:a 192k -shortest final/myprepstock-<v>-en.mp4`
7. Send the owner the finished files and covers. Do not commit media.

## Open points

- The finished mixes measure about -19 to -20 LUFS; social video is usually nearer -14. Raise the
  level if the owner asks.
- The expiry clip pushes in fast and its late frames are blurred; the owner was asked to judge it.

## Files

- `src/stage.html`: the animation engine. Everything is a Web Animation spanning the whole
  video, so `window.seek(t)` gives an exact frame. Builders: `clip`, `text`, `phone`, `rows`,
  `endcard`. The phone scrolls and zooms real screenshots and draws a highlight ring.
- `src/defs.js`: storyboards and scripts. `story()` lays out the timeline from the line lengths.
- `src/render.mjs`: steps Chromium through every frame and pipes JPEGs to ffmpeg.
- `src/capture.mjs`: captures the app screens from the test-flag build (`?seed=store`).
- `src/sfx.py`: the sound effects (needs numpy and scipy).
- `src/vo_files.py`: mixes pre-generated voice-over lines over the sound effects (ElevenLabs path).
- `src/vo.py`: the same with the Piper voice (also needs `piper-tts` and a voice model).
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
