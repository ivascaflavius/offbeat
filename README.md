![Offbeat: a loop drawn as a circle around a play button](art/cover.png)

# Offbeat

Learn to make music in your browser, from a first beat to a finished track, then take it to GarageBand, FL Studio or another music app.

## [▶ Play it now](https://ivascaflavius.github.io/offbeat/)

Nothing to download and no account. It works on phones, tablets and computers, and offline once it has loaded.

## What's in it

**Learn**

- Sixteen short lessons that build one real trance track, from four kicks to a full song
- A rhythm trainer that shows whether you tap early or late, and allows for your device's delay
- "Why does this work?", which explains whatever you are listening to

**Make**

- A beat grid, a piano roll and a song timeline, for touch and mouse
- Four drum kits and eleven instruments with presets, or your own sound files
- Notes that stay in key, chord stamps, and ideas when you are stuck
- A mixer, reverb, echo, Pump, risers and curves that change the sound over time
- Live recording from on-screen pads or a MIDI keyboard
- Five complete songs to take apart: uplifting trance, progressive trance, house, lo-fi and hip-hop

**Move**

- WAV export, and links that hold a whole song
- A pack with separate tracks, MIDI and a notes sheet, and step-by-step guides for GarageBand on Mac, GarageBand on iPhone and iPad, FL Studio and other apps

It opens in a Simple view. **More** shows everything.

## Good to know

- Songs stay on your device, in your browser. Clearing the site's data deletes them, so save a project file of the ones you care about.
- The instruments are generated in code. Piano and guitar sound stylised, not like recordings.
- It does not record vocals or run plugins. Those are good reasons to move to a full music app.
- MIDI keyboards need a browser that supports them, such as Chrome or Edge.

## Run it locally

There is nothing to build. The page uses JavaScript modules, so it needs a local server:

```
python3 -m http.server 8000
```

Then open http://localhost:8000. Add `?sw` to the address to try installing and offline use.

## Tests

```
npm test                          # logic, needs nothing installed
npm ci
npx playwright install chromium
npm run test:browser              # sound, lessons, offline use and ten screen sizes
```

`node tests/browser/pictures.js` draws the cover and the icons again.

## Publishing

Every push to `main` runs all the tests, then publishes to GitHub Pages if they pass. This needs **Settings > Pages > Source** set to **GitHub Actions**, once.

For a new release, change the version in `js/version.js`, `package.json` and `package-lock.json`. A new file in `js`, `data`, `css`, `fonts` or `icons` also goes into the list in `sw.js`. The tests fail if either is forgotten.

## How it is organised

| Folder | Contents |
| --- | --- |
| `data/` | Instruments, presets, songs, lessons and guides. Change the sounds here. |
| `js/state/` | Project format, arranging, undo, saving and share links |
| `js/audio/` | Synths, drums, mixer, playback, rendering and Freeze |
| `js/music/` | Scales, chords, ideas and explanations |
| `js/editor/` | Timeline, beat grid, piano roll and curves |
| `js/learn/` | Lessons, progress and the rhythm trainer |
| `js/export/` | WAV, MIDI, ZIP and the Move pack |
| `js/ui/` | Screens, panels and dialogs |

The [spec](spec/offbeat-spec.md) describes how it all works and why.

## Credits and licence

An idea by Flavius Ivașca, expanded and built using AI.

[MIT](LICENSE), sample songs included. The [Lexend](https://www.lexend.com) typeface is under the [SIL Open Font License](fonts/LEXEND-LICENSE.txt). GarageBand is a trademark of Apple Inc., and FL Studio of Image-Line. Offbeat is not connected with either.
