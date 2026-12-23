# Offbeat

Make trance loops in the browser, even if you have never made music before. Offbeat aims to take a beginner from a first beat to a finished track, then on to GarageBand, FL Studio or another DAW.

**Play:** https://ivascaflavius.github.io/offbeat/ (once GitHub Pages is turned on for this repo)

## What works now

This is phase 1 of the [build spec](spec/offbeat-spec.md): one loop of 1, 2, 4 or 8 bars.

- Five tracks: drums, offbeat bass, pluck, pad and a supersaw lead
- Beat grid and piano roll for touch and mouse
- Master volume, undo, autosave and WAV export

The timeline, mixer, lessons and DAW export come in later phases.

## Run it locally

There is nothing to install or build. The page uses JavaScript modules, so it needs a local server:

```
python3 -m http.server 8000
```

Then open http://localhost:8000. The automatic checks are at http://localhost:8000/tests/.

## How it is organised

| Folder | Contents |
| --- | --- |
| `data/` | Instrument settings and the starter loop. Change the sounds here. |
| `js/state/` | Project format, undo, autosave |
| `js/audio/` | Synth, drums, mixer, playback and rendering |
| `js/editor/` | Beat grid, piano roll and track lanes |
| `js/export/` | WAV files |
| `tests/` | Checks that run in the browser |

All sounds are generated in code. There are no samples or runtime libraries.

## Licence

[MIT](LICENSE). The Lexend font has its own [licence](fonts/LEXEND-LICENSE.txt) (SIL Open Font License).
