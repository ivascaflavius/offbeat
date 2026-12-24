# Offbeat

Make trance loops in the browser, even if you have never made music before. Offbeat aims to take a beginner from a first beat to a finished track, then on to GarageBand, FL Studio or another DAW.

**Play:** https://ivascaflavius.github.io/offbeat/ (once GitHub Pages is turned on for this repo)

## What works now

Phases 1 to 5 of the [build spec](spec/offbeat-spec.md):

- **Learn:** sixteen short lessons that build one real trance track
- **Rhythm trainer:** tap along and see whether you are early or late, with your device's delay taken into account
- **Play live:** record from on-screen pads, with as much timing help as you want
- **Notes:** beat grid and piano roll for touch and mouse, with scale lock
- **Song:** a timeline of blocks that share patterns, named sections, a loop region, up to 16 tracks and 256 bars
- **Sound:** eight plainly explained controls for each synth, and Freeze for slower devices
- **Curves:** filter, volume, reverb and echo that change through the song
- **Mixer:** volume, pan, mute, solo and level meters
- **Transitions:** risers, snare rolls, reverse crashes, impacts and downlifters
- **Files:** autosave, several songs, project files, and WAV export of a loop or the whole song
- **Move to another app:** a pack with stems, MIDI and a notes sheet, and a step-by-step guide for GarageBand, FL Studio and others
- **Sounds:** four drum kits, thirteen instruments with presets, and your own sound files
- **Ideas and sharing:** variations of any pattern, songs that travel inside a link, swing, MIDI keyboards and keyboard shortcuts
- **Sample songs:** five complete tracks in trance, house, lo-fi and hip-hop, to take apart

It opens in a Simple view. **More** shows everything.

## Run it locally

There is nothing to install or build. The page uses JavaScript modules, so it needs a local server:

```
python3 -m http.server 8000
```

Then open http://localhost:8000. The logic checks run with `npm test`, and the sound checks at http://localhost:8000/tests/.

## How it is organised

| Folder | Contents |
| --- | --- |
| `data/` | Instrument settings, the starter loop, the sample songs and the lessons. Change the sounds here. |
| `js/state/` | Project format, arranging, undo, autosave |
| `js/audio/` | Synth, drums, transitions, mixer, playback, rendering and Freeze |
| `js/editor/` | Timeline, beat grid, piano roll and curves |
| `js/ui/` | Panels and dialogs |
| `js/learn/` | Lessons, progress and the rhythm trainer |
| `js/export/` | WAV, MIDI, ZIP and the Move pack |
| `tests/` | Checks that run in the browser |

All sounds are generated in code. There are no samples or runtime libraries.

## Licence

[MIT](LICENSE). The Lexend font has its own [licence](fonts/LEXEND-LICENSE.txt) (SIL Open Font License).
