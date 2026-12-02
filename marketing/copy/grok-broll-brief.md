# Brief for the local session: Grok b-roll clips for the MyPrepstock Reels

Paste this whole file into a Claude Code session on the Mac (where the Grok CLI is installed and signed in), opened in the MyPrepstock repo.

## Goal

Generate six short b-roll video clips with the Grok CLI. They replace the still product photos in the first 3 seconds of six Instagram Reels that already exist. The app screens in the Reels stay as they are: do not generate any app UI, phone screens or text.

## Before generating

1. Check which video tool the installed Grok CLI offers and what it costs. The repo only records its `image_gen` tool (see `docs/site/gear-originals/SOURCES.md`); do not assume a video tool exists. If there is none, stop and say so.
2. Tell the owner the cost per clip and the total for six, and wait for their go-ahead before any paid generation.
3. Never print, store or commit API keys or tokens.

## Clip specification

- Vertical 9:16, at least 720×1280 (1080×1920 if offered), 4 to 6 seconds, 24 or 30 fps, no audio needed.
- Prefer image-to-video from the matching still in `docs/site/gear-originals/` when the tool supports it, so the objects match the app's own photos. Otherwise use text-to-video with the prompt.
- One slow camera move only. Nothing else in the scene moves.

## Style line (append to every prompt)

> Clean studio product footage, soft diffused daylight, gentle contact shadow, seamless plain very light cool-grey background (#EEF1EF). Palette: pine green #0F5C4D, cool neutrals, a little warm amber and cream. Well-kept everyday gear, organised, calm, not tactical. Slow, steady camera, shallow movement. Strictly: no people, no hands, no brand logos, no real product labels, no readable text, no weapons, no disaster or doom imagery. Vertical 9:16.

## The six clips

| File name | Source still | Prompt (before the style line) |
|---|---|---|
| `broll-days.mp4` | `rack-hero.png` | A metal storage shelf neatly stocked with household emergency supplies: bottled water, pine-green jerricans, tins, a backpack, a first-aid box, a radio. Slow push-in from a wide view. |
| `broll-expiry.mp4` | `tins.png` | A stack of three unlabelled food tins with pine-green, cream and amber bands. Slow quarter orbit around the stack. |
| `broll-gobag.mp4` | `go-bag.png` | A packed pine-green backpack standing upright, plain woven fabric, simple straps. Slow push-in, slight rise. |
| `broll-scan.mp4` | `tins.png` | A single unlabelled food tin with pine-green and cream bands, seen from the front. Very slow push-in, the tin stays centred and still. |
| `broll-anepc.mp4` | `radio.png`, `first-aid.png` | A pine-green hand-crank radio and a white first-aid box with a pine-green cross, side by side. Slow sideways slide from left to right. |
| `broll-print.mp4` | `clipboard.png` | A pine-green clipboard holding a blank lined sheet, lying at a slight angle. Slow push-in from above. |

The privacy Reel has no photo and needs no clip.

## Checks on every clip

- No logos, labels, readable text or people anywhere in the frame. Regenerate if any appear.
- Objects keep their shape for the whole clip (no melting, no extra tins or straps appearing).
- Background stays plain and light.

## Output

- Save the clips outside the git repo (for example `~/Movies/myprepstock-broll/`). Do not commit media.
- Record for each clip: tool and version, model if reported, date, exact prompt, source still. Keep that as a `SOURCES.md` next to the clips, in the same format as `docs/site/gear-originals/SOURCES.md`.
- Confirm the tool's terms allow commercial use in ads, and note that in `SOURCES.md`.
- Hand the clips back to the cloud session that built the Reels (or to the owner), which cuts them into the opening shots and re-renders.
