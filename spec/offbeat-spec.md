# Offbeat spec

How the app works and why. Change it together with the code.

## What Offbeat is

Offbeat is a free browser app that takes someone with no practice from a first beat to a finished track, then hands that track to GarageBand, FL Studio or another DAW. It is a vanilla HTML, CSS and JavaScript site on GitHub Pages, with trance as its first genre.

**Who it is for:** people who want to make music, have no solid sense of rhythm yet, and find a full DAW overwhelming.

**Success looks like this:**

- A complete beginner has a loop they like within 5 minutes.
- A learner finishes a trance track of about 2 minutes by the end of the path.
- That track opens in a real DAW, and the learner recognises what they see.

### Design rules

1. **Sound first.** One tap on Play starts a good loop. Nobody meets an empty project unless they ask for one.
2. **One new idea at a time.** A control appears when a lesson introduces it.
3. **Real words.** Use DAW terms with a plain explanation beside them, such as “Reverb: how big the room sounds”.
4. **Help fades.** Scale lock and timing help start on, and the learner turns them down.
5. **Nothing is locked.** Studio is open from the first visit.
6. **Every mistake is reversible.** Undo covers every edit.

### Outside the scope

Accounts, cloud saves, live collaboration, VST plugins, vocal recording and mastering tools. These are reasons to move to a DAW, so Offbeat does not imitate them.

## Learn, Make, Move

The learning curve stays flat because all three parts use the same editor and the same project. A lesson is the Studio with most of it hidden, so nothing has to be relearned.

1. **Learn:** short lessons build one real track, layer by layer.
2. **Make:** the full Studio, for the learner’s own songs.
3. **Move:** an export pack and a guided rebuild in the chosen DAW.

### How help fades

| Where | What is visible | Notes | Timing |
| --- | --- | --- | --- |
| First lessons | Beat grid, Play, tempo | Drums only | On the grid |
| Groove lessons | Adds bass, chords and melody | Only notes in the key | On the grid |
| Sound lessons | Adds the sound controls | Only notes in the key | On the grid |
| Song lessons | Adds the timeline, curves and mixer | Only notes in the key | On the grid |
| Studio | Everything | “In key” can be switched off | Timing help from 0 to 100% when playing live |

In the Studio, a **Simple / Full** switch does the same job. Simple hides Sound, Curves and a few block tools, and Full shows everything. Switching never changes the project. **More** in the tab bar opens Full.

## Screens and controls

| Screen | Purpose |
| --- | --- |
| Home | A large Play button on a ready loop, then Learn, Songs, New loop and About |
| Learn | The path, with the next lesson highlighted |
| Rhythm trainer | Tapping in time |
| Studio | Timeline, beat grid, piano roll, sound, curves and mixer |
| Move your song | The export pack and a guide for the chosen app |

Songs, sharing, export and the other choices are dialogs on top of a screen. Back closes the dialog, then returns to the screen before. On Home it leaves as usual.

### Layout

- **Phone:** the timeline on top, one panel below it, and tabs at the bottom. The transport bar stays visible.
- **Phone on its side:** timeline and panel next to each other.
- **Tablet and computer:** the same parts with more room. Extra width shows more bars, not larger controls.
- **Dialogs:** the title and the closing button stay in view while the middle scrolls.

Every screen fits from 320 × 568 to 2560 × 1080.

### Editing gestures

Everything works by touch or mouse. No action depends on a keyboard, a right-click or hover. Computers also get shortcuts, listed in the song menu: Space plays, and undo, copy, paste, duplicate, delete, zoom and the tabs have the usual keys.

| Action | Touch | Mouse |
| --- | --- | --- |
| Add a note or step | Tap an empty cell | Click an empty cell |
| Hear and select | Tap a note | Click a note |
| Move | Drag a note or block | Same |
| Resize | Drag its right edge | Same |
| Select several | Select button, then drag a box | Same |
| Copy, paste, duplicate, delete | Buttons on the selection bar | Same |
| Zoom | Pinch or zoom buttons | Wheel or zoom buttons |
| Scroll | Two fingers, or the ruler | Wheel or the ruler |

Touch targets are at least 44 px. Notes drawn smaller than that get a larger invisible hit area, and the editor zooms in on phones so a row is never too thin to hit.

### Look

True black background for OLED screens, one colour per instrument type, and strong contrast. Colours are always paired with a label or icon. The reduced-motion setting is respected.

## Learn: the trance path

Sixteen lessons of 2–5 minutes build one original trance track at 136 BPM in A minor. Each lesson keeps its result, so the learner finishes with a song and not a set of exercises.

| # | Lesson | What the learner does | Idea learned |
| --- | --- | --- | --- |
| 1 | Four on the floor | Places kicks on steps 1, 5, 9 and 13 | Beat, bar, tempo |
| 2 | Clap and hats | Claps on 5 and 13, open hats on 3, 7, 11 and 15 | Backbeat, off-beat |
| 3 | Make it yours | Changes the beat and compares versions | Variation |
| 4 | The offbeat bass | Puts bass notes between the kicks | Why trance rolls |
| 5 | Four chords | Orders A minor, F, C and G | Key, minor and major |
| 6 | Bass follows chords | Moves the bass to each chord’s root | Root note |
| 7 | A pluck pattern | Builds an arpeggio from chord notes | Arpeggio |
| 8 | A tune to remember | Writes a short phrase and an answer | Repetition, tension |
| 9 | Build a supersaw | Goes from 1 saw to 7, then adds detune and width | Oscillator, detune |
| 10 | Open the filter | Sweeps the lead from dark to bright | Low-pass filter |
| 11 | Space and echo | Adds reverb and delay, then removes the excess | Effects, mud |
| 12 | Make it pump | Ducks the pads and bass under the kick | Sidechain |
| 13 | Lay out the song | Turns loops into sections | Arrangement |
| 14 | Breakdown and build | Adds a filter curve, riser and snare roll | Automation, energy |
| 15 | Balance it | Sets levels and pan from the kick up | Mixing basics |
| 16 | Take it with you | Exports the pack and starts the DAW guide | Stems, MIDI |

Lesson 13 uses a 64-bar layout, about 1:53 at 136 BPM: intro 8, groove 8, breakdown 16, build 8, drop 16, outro 8. The sample trance song shows the longer version of the same shape.

### How a lesson runs

1. Hear the result first.
2. Do one small action, with the control highlighted.
3. Hear the difference with a before / after button.
4. Change something freely, then keep it.

- Text is at most two short sentences per step.
- Checks accept any musically valid answer, not one exact pattern.
- After two failed tries, offer a hint, then a “Show me” button.
- Any lesson can be skipped or repeated. A skipped lesson adds its finished layer to the track.
- The **Why does this work?** button explains the current loop in plain words.

### Rhythm trainer

The trainer teaches timing by tapping along and showing whether each tap was early, on time or late.

- **Calibration first.** The learner taps to 16 clicks. The first 4 are ignored, and the median offset of the rest is stored for that audio output. “Changed headphones?” repeats it.
- **Scoring.** Within 40 ms is on time, within 80 ms is close. The result shows a tendency, such as “usually 25 ms early”, never a fail screen.
- **Levels.** Steady pulse, clap on 2 and 4, off-beats, eighth notes, simple syncopation, then sixteenth notes. Each starts at 90 BPM and works up to 136.
- **Fading clicks.** Later rounds mute the click for a bar, so the learner has to hold the beat alone.

## Make: the Studio

The Studio can produce a complete 5–6 minute track without outside tools.

### Timeline

- Up to 16 tracks and 256 bars, in 4/4, with one tempo per song from 60 to 180 BPM
- Blocks hold patterns. Editing a pattern updates every copy, and **Make unique** separates one.
- Move, copy, paste, duplicate, split, loop, resize and delete blocks
- Named section markers, such as Breakdown and Drop, that move with their blocks
- Loop region and play from here

### Beat grid and piano roll

- Patterns of 1 to 8 bars
- Beat grid with loud and soft hits, and 1 to 4 hits inside one step for rolls
- Piano roll with drag to move and stretch, and selection of several notes. Zooming in or out changes the grid from beats to 32nd notes.
- “In key” shows only notes of the song’s key. Chord stamps add three notes, and Arpeggio turns a chord into a run.
- Swing for the whole song, applied when playing and exporting. The notes themselves stay on the grid.
- **Play live** records from on-screen pads or a MIDI keyboard, with a metronome and a timing help slider, and uses the measured delay

### Sound and mix

- Up to ten controls for each synth, with 3–5 presets: Filter, Resonance, Attack, Release, Detune, Reverb, Echo and Pump, and for the supersaw also Saws and Width
- Mixer with volume, pan, mute, solo and level meters
- Automation curves for volume, filter, reverb and echo, drawn in the Curves tab
- A limiter on the master, always on, so nothing clips harshly
- Master volume in the transport bar, remembered on the device and never applied to exports
- **Freeze** turns a heavy track into audio, and Unfreeze restores it. A frozen track can still be edited: changed parts play live until they are ready again

### Getting unstuck

**Give me an idea** offers three variations of the selected pattern that stay in key. They come from a seeded generator, so the same seed gives the same result. Each can be heard in the song before keeping it, and nothing changes until then.

### Own samples

A “My samples” track plays sound files chosen from the device or dropped on the page. Each gets its own row. A sample can be 12 MB and one minute long, and a song can have 24. They stay on the device and travel inside the project file, but not in a share link.

### Sample songs

Five original songs ship as normal projects that can be opened, soloed, taken apart and remixed: uplifting trance, progressive trance, house, lo-fi and hip-hop. Each has short notes on its layers. Opening one makes a copy.

## Sounds and audio engine

All built-in sounds are generated with the Web Audio API. That keeps the site small, avoids sample licences and suits trance, which is mostly synthesised.

### Built-in sounds

| Group | Sounds | Method |
| --- | --- | --- |
| Drum kits | Trance, house, hip-hop, lo-fi | Oscillators and noise, rendered once per kit |
| Bass | Offbeat bass, sub, acid | Saw, sine or square with filter |
| Synths | Supersaw lead, pluck, warm pad | Up to 7 detuned saws per voice |
| Keys | Piano, electric piano, bells | Additive synthesis and FM |
| Other | Guitar, strings | Plucked-string model, layered saws |
| Transitions | Riser, downlifter, crash, impact, snare roll | Filtered noise and pitch sweeps |

Generated piano and guitar sound stylised, not realistic, and that is accepted. 

### Signal path

```
voice → filter → envelope → track volume and pan → Pump → master → limiter → output
                                  └→ shared reverb and echo → Pump ┘
```

Pump is a gain curve triggered by the kick pattern, not a real compressor. It is predictable, light on the processor and easy to draw on screen.

### Timing

- Schedule every note against `AudioContext.currentTime`. Never play a note directly from a timer.
- A Web Worker wakes the scheduler every 25 ms, and it queues the next 150 ms of notes.
- Edits made during playback are heard at the next unscheduled step. Restart is never required.
- The playhead is drawn from the audio clock, minus the reported output latency.

### One engine for playback and export

The audio graph is built by functions that take a context as an argument. Playback passes an `AudioContext`, and export and Freeze pass an `OfflineAudioContext`. This keeps the exported file the same as what was heard.

### Performance

- Cap voices at 48 on phones and 96 on desktop. When full, fade out the quietest releasing voice over 5 ms.
- Ramp every gain change to prevent clicks.
- If playback falls behind, suggest freezing the heaviest track.
- After 45 silent seconds the audio context is suspended, because an open one uses power. The next sound wakes it.

## Move: into a real DAW

The learner leaves with their own song, already split into parts, and a guide that uses it. Rebuilding something familiar is easier than starting with an empty project.

### Exports

| Export | Contents | Use |
| --- | --- | --- |
| Song | One stereo WAV, 16-bit, 44.1 kHz | Sharing |
| Move pack | ZIP with stems, MIDI and a notes file | Continuing in a DAW |
| Project | One `.offbeat.json` file | Backup, or moving between devices |

- **Stems:** one WAV per track, all starting at bar 1 and equal in length, so they line up when dropped in. They come with or without effects.
- **MIDI:** a standard type 1 file with tempo, track names, notes and velocities.
- **Notes file:** BPM, key, chords, section positions by bar, and the knob settings of each sound.

MIDI carries notes, not sounds. The app says this before export, because hearing the wrong instruments is the first surprise people meet.

### The same thing, elsewhere

| Offbeat | GarageBand | FL Studio |
| --- | --- | --- |
| Beat grid | Step Sequencer | Channel Rack |
| Piano roll | Piano Roll | Piano roll |
| Timeline | Tracks area | Playlist |
| Block | Region | Pattern clip |
| Mixer | Track controls | Mixer |
| Automation curve | Automation | Automation clip |

### Guided rebuild

Each guide is a checklist to follow beside the DAW, with the learner’s own BPM, key and track names filled in:

1. Set the tempo and import the stems.
2. Import the MIDI and choose an instrument for each track.
3. Replace one stem at a time with its MIDI version.
4. Rebuild Pump and the filter sweep with the DAW’s own tools.
5. Add one thing Offbeat cannot do.

The first guides cover GarageBand on Mac, GarageBand on iPhone and iPad, FL Studio, and a general one for any DAW. All of them use stems and MIDI: GarageBand on iPhone and iPad imports multitrack MIDI as Keyboard tracks, as long as the song section is set to Automatic. Menu names change between versions, so check them now and then.

## Technical design

Offbeat is a static site of native ES modules with no framework, build step, backend or runtime dependency. All paths are relative, so it works from `/offbeat/` on GitHub Pages.

```
offbeat/
  index.html      every screen and dialog
  css/            colours and font, then layout
  js/
    app.js        start-up, and the Studio
    state/        project, arranging, undo, storage, share links
    audio/        engine, synths, drums, transitions, mixer, rendering
    editor/       timeline, beat grid, piano roll, curves
    learn/        lessons and rhythm trainer
    export/       WAV, MIDI, ZIP, notes file
    music/        scales, chords, ideas, explanations
    ui/           screens, panels, dialogs
  data/           instruments, presets, songs, lessons, guides
  art/            cover
  icons/
  tests/          logic, and browser/ for the real page
  sw.js           offline copy
  manifest.webmanifest
```

### Project format

Time is stored in whole ticks, 96 per quarter note, so a sixteenth is 24 ticks and a bar is 384. Seconds are only calculated when scheduling.

```json
{
  "format": "offbeat",
  "version": 1,
  "title": "First sunrise",
  "bpm": 136,
  "swing": 0,
  "key": { "root": "A", "scale": "minor" },
  "loop": { "start": 0, "length": 1536, "on": true },
  "tracks": [
    { "id": "bass", "name": "Bass", "instrument": "offbeat-bass",
      "params": { "filter": 0.4, "pump": 0.7 },
      "volume": 0.8, "pan": 0, "mute": false, "solo": false, "note": "", "frozen": false }
  ],
  "patterns": [
    { "id": "bass-1", "track": "bass", "length": 384,
      "notes": [{ "pitch": 45, "start": 48, "length": 36, "velocity": 0.9 }] }
  ],
  "blocks": [{ "id": "b1", "track": "bass", "pattern": "bass-1", "start": 0, "length": 1536, "offset": 0 }],
  "automation": [{ "track": "bass", "param": "filter", "points": [{ "tick": 0, "value": 0.2 }] }],
  "sections": [{ "name": "Intro", "start": 0 }],
  "samples": [{ "id": "32afd698cc24e969", "name": "my hit", "pitch": 72, "seconds": 0.5 }]
}
```

- Projects are never changed in place. Every edit makes a new one, which is what makes undo exact. A drag counts as one step.
- Check opened files before loading: format, version, value ranges and size. Show names as text, never as HTML.
- A new format version must include an upgrade from the previous one.

### Storage and sharing

- Save projects in IndexedDB, one second after the last edit, and ask the browser for persistent storage.
- Browsers can clear site data, Safari in particular. About says so and recommends project files.
- A share link holds the compressed song after `#`, which never reaches a server. If the link passes 8,000 characters, the project file is offered instead. An opened link becomes a new song, and is checked like any file from a stranger.
- A project file includes the song’s own samples. Samples that no song uses are deleted with the last song that did.
- Every key and cache name starts with `offbeat`, because all sites of one GitHub account share their storage.

### Browser behaviour

- Audio starts only after a tap, so Home opens with a Play button.
- Resume audio after calls, locked screens and switched outputs. Stop playback when a phone hides the page.
- Support current Chrome, Edge, Firefox and Safari. Features a browser lacks, such as MIDI keyboards in Safari, are hidden.
- Keep the screen lit while music plays, in lessons and in the rhythm trainer, until 15 minutes pass without a touch.
- Request the playback audio session where supported, so an iPhone’s silent switch does not mute the app.

## Publishing and updates

- **One build at a time.** The service worker saves every file of a build together and serves only those, so files of two versions never mix. After the first visit the app opens and plays offline.
- **Updates wait.** A new build downloads in the background. An Update button then appears on Home, never in the middle of a song. If Offbeat is open in another tab, it asks to close that one first.
- **Installing** is offered on Home where the browser allows it. iPhones and iPads get the steps instead.
- **GitHub Actions** runs the logic and browser tests on every push, and publishes `main` only if they pass. It stamps the commit into `sw.js`, which is how open copies notice a new build.
- `APP_VERSION` in `js/version.js` is what people see in About. It rises for a release worth a number.

## Tests

| Command | What it checks |
| --- | --- |
| `npm test` | Lessons, rhythm scoring, chords, ideas, the sample songs, MIDI, ZIP, share links, and that the offline list and version numbers are complete |
| `npm run test:browser` | Rendered sound and timing, all sixteen lessons, saving, share links, Back, offline use, updating, and every screen at ten sizes |

These need a person, a real device or another app, and are worth repeating after a change that touches them:

- A 10-minute loop on a phone has no clicks or dropped notes, and “Long Way Up” plays to the end
- A 5-minute song exports on a phone and a tablet
- Installing, the silent switch, calls and Bluetooth headphones behave on an iPhone and on Android
- The pack opens in GarageBand and FL Studio, and the guide matches their menus
- Someone who has never used a DAW finishes lesson 1 without help, and has a loop they like within 5 minutes
- New or changed sounds are pleasant on headphones and on a phone speaker

## Risks and decisions

The biggest risk is sound quality. Code can check timing and notes, but only a person can judge whether a kick or supersaw is good.

| Risk | Response |
| --- | --- |
| Generated sounds feel thin | Tune them by ear, in `data/instruments.js` and `js/audio/` |
| Piano roll is awkward on a phone | Tall rows, pinch to zoom, and only notes in the key |
| Supersaws overload a phone | Voice cap, then Freeze |
| Bluetooth delay makes good taps look late | Calibrate per output, and suggest wired audio or speakers |
| Long exports run out of memory on tablets | Render stems one at a time and release each before the next |
| Studio grows and hides the lessons | Simple view by default, and new features go in Full |

### Decisions

- **Name:** Offbeat. Some games and sites use the word, but no DAW was found using it.
- **Language:** English only. Romanian may come later.
- **Piano and guitar:** stylised, generated sounds. No samples.
- **Licence:** MIT for everything, sample songs included.
- **Look:** true black only. There is no light theme.
- **Sounds:** the trance kit, the first synths and “Long Way Up” were approved by ear.
