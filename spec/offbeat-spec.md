# Offbeat build spec

Dec 23, 2026 · @Flavius Ivasca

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

| Stage | What is visible | Notes | Timing |
| --- | --- | --- | --- |
| 1. First loop | Beat grid, Play, tempo | Drums only | Always on the grid |
| 2. Groove | Adds bass, chords and melody | Only notes in the key | Full snap |
| 3. Sound | Adds instrument knobs and Pump | Only notes in the key | Snap strength slider |
| 4. Full track | Adds timeline, mixer and automation | All notes, key highlighted | Snap strength slider |
| 5. Move | Everything, plus export | All notes, highlight optional | Snap can be off |

In Studio, a **Simple / Full** switch does the same job. Simple shows the stage 2 controls, and Full shows everything. Switching never changes the project.

## Screens and controls

There are five screens, designed for a phone first and widened for tablet and desktop.

| Screen | Purpose |
| --- | --- |
| Home | A large Play button on a ready loop, then Continue, Learn, Make and Songs |
| Learn | The path, with the next lesson highlighted |
| Rhythm | The timing trainer |
| Studio | Timeline, beat grid, piano roll, sound panel and mixer |
| Songs | The learner’s projects and the sample songs |

### Layout

- **Phone:** one Studio panel at a time, with tabs at the bottom. The transport bar stays visible.
- **Tablet:** timeline above, selected editor below.
- **Desktop and ultrawide:** timeline, editor and sound panel together. Extra width shows more bars, not larger controls.

### Editing gestures

Everything works by touch or mouse. No action depends on a keyboard, a right-click or hover.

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

True black background for OLED screens, one colour per instrument type, and strong contrast. Colours are always paired with a label or icon. Animation follows the beat and respects the reduced-motion setting.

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

- **Calibration first.** The learner taps to 16 clicks. The first 4 are ignored, and the median offset of the rest is stored for that audio output. A “changed headphones?” button repeats it.
- **Scoring.** Within 40 ms is on time, within 80 ms is close. The result shows a tendency, such as “usually 25 ms early”, never a fail screen.
- **Levels.** Steady pulse, clap on 2 and 4, off-beats, eighth notes, simple syncopation, then sixteenth notes. Each starts at 90 BPM and works up to 136.
- **Fading clicks.** Later rounds mute the click for a bar, so the learner has to hold the beat alone.

## Make: the Studio

The Studio must be able to produce a complete 5–6 minute track without outside tools.

### Timeline

- Up to 16 tracks and 256 bars, in 4/4, with one tempo per song from 60 to 180 BPM
- Blocks hold patterns. Editing a pattern updates every copy, and **Make unique** separates one.
- Move, copy, paste, duplicate, split, loop, resize and delete blocks
- Named section markers, such as Breakdown and Drop, that move with their blocks
- Loop region, play from here, and a metronome

### Beat grid and piano roll

- Beat grid with 16 or 32 steps, step volume, swing and repeat hits for rolls
- Piano roll with multi-select, transpose, length, velocity and snap from 1/4 to 1/32
- Scale lock or scale highlight, chord stamps and an arpeggiator
- Live recording from on-screen pads, using the calibrated latency and the snap slider

### Sound and mix

- Eight knobs for each synth: Filter, Resonance, Attack, Release, Detune, Reverb, Echo and Pump
- Mixer with volume, pan, mute, solo and level meters
- Automation curves for volume, filter, reverb and echo, drawn in the Curves tab
- A limiter on the master, always on, so nothing clips harshly
- Master volume in the transport bar, remembered on the device and never applied to exports
- **Freeze** turns a heavy track into audio, and Unfreeze restores it. A frozen track can still be edited: changed parts play live until they are ready again

### Getting unstuck

**Give me an idea** offers three variations of the selected pattern that stay in key. They come from a seeded generator, so the same seed gives the same result. The original is kept until the learner picks one.

### Sample songs

Five original songs ship as normal projects that can be opened, soloed, taken apart and remixed: uplifting trance, progressive trance, house, lo-fi and hip-hop. Each has short notes on its layers. Opening one makes a copy.

## Sounds and audio engine

All built-in sounds are generated with the Web Audio API. That keeps the site small, avoids sample licences and suits trance, which is mostly synthesised.

### Built-in sounds

| Group | Sounds | Method |
| --- | --- | --- |
| Drum kits | Trance, house, hip-hop, lo-fi | Shaped oscillators and noise |
| Bass | Offbeat bass, sub, acid | Saw, sine or square with filter |
| Synths | Supersaw lead, pluck, warm pad | Up to 7 detuned saws per voice |
| Keys | Piano, electric piano, bells | FM and additive synthesis |
| Other | Guitar, strings | Plucked-string model, layered saws |
| Transitions | Riser, downlifter, crash, impact, snare roll | Filtered noise and pitch sweeps |

Generated piano and guitar sound stylised, not realistic, and that is accepted. Each instrument has 3–5 presets.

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

Build the audio graph with functions that take a context as an argument. Playback passes an `AudioContext`, and export and Freeze pass an `OfflineAudioContext`. This is what keeps the exported file the same as what was heard.

### Performance

- Cap voices at 48 on phones and 96 on desktop. When full, fade out the quietest releasing voice over 5 ms.
- Ramp every gain change to prevent clicks.
- If playback falls behind, suggest freezing the heaviest track.

## Move: into a real DAW

The learner leaves with their own song, already split into parts, and a guide that uses it. Rebuilding something familiar is easier than starting with an empty project.

### Exports

| Export | Contents | Use |
| --- | --- | --- |
| Song | One stereo WAV, 16-bit, 44.1 kHz | Sharing |
| Move pack | ZIP with stems, MIDI and a notes file | Continuing in a DAW |
| Project | One `.offbeat.json` file | Backup, or moving between devices |

- **Stems:** one WAV per track, all starting at bar 1 and equal in length, so they line up when dropped in. Offer them with or without effects.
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

The first guides cover GarageBand on Mac, GarageBand on iPhone and iPad, FL Studio, and a general one for any DAW. All of them use stems and MIDI: GarageBand on iPhone and iPad imports multitrack MIDI as Keyboard tracks, as long as the song section is set to Automatic. Check every menu name against the current version of each DAW before publishing its guide.

## Technical design

Offbeat is a static site of native ES modules with no framework, build step, backend or runtime dependency. All paths are relative, so it works from `/offbeat/` on GitHub Pages.

```
offbeat/
  index.html
  css/            tokens, layout, screens
  js/
    app.js        start-up and screen switching
    state/        project store, commands, undo, storage
    audio/        context, scheduler, voices, drums, effects, render
    editor/       timeline, beat grid, piano roll, mixer, sound panel
    learn/        lesson runner, checks, rhythm trainer
    export/       wav, midi, zip, notes file
    music/        scales, chords, idea generator
  data/           lessons, presets, sample songs, DAW guides
  tests/          browser test page for music, timing and export code
  sw.js           offline cache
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
  "tracks": [
    { "id": "t1", "name": "Bass", "instrument": "offbeat-bass",
      "params": { "filter": 0.4, "pump": 0.7 },
      "volume": 0.8, "pan": 0, "mute": false, "solo": false }
  ],
  "patterns": [
    { "id": "p1", "length": 384,
      "notes": [{ "pitch": 45, "start": 48, "length": 36, "velocity": 0.9 }] }
  ],
  "blocks": [{ "track": "t1", "pattern": "p1", "start": 0, "length": 1536 }],
  "automation": [],
  "sections": [{ "name": "Intro", "start": 0 }]
}
```

- Every change goes through a command that can be undone. A drag counts as one step.
- Check opened files before loading: format, version, value ranges and size. Show names as text, never as HTML.
- A new format version must include an upgrade from the previous one.

### Storage and sharing

- Save projects in IndexedDB, one second after the last edit, and ask the browser for persistent storage.
- Browsers can clear site data, Safari in particular. Remind the learner to download a project file after a long session.
- Share small songs as compressed project data after `#` in the link. If the link passes 8,000 characters, offer the file.
- Imported samples stay on the device, and are included in the project file on request.

### Browser behaviour

- Audio starts only after a tap, so Home opens with a Play button.
- Resume audio after calls, locked screens and switched outputs. Stop playback when a phone hides the page.
- Support current Chrome, Edge, Firefox and Safari. Hide features a browser lacks, such as MIDI keyboards in Safari.
- Request the playback audio session where supported, so an iPhone’s silent switch does not mute the app.

## Build phases

Each phase ends with something usable. Do not start the next one until its checks pass, even if all phases are built in one run.

### Phase 1: A loop that sounds good

Audio engine, trance kit, offbeat bass, supersaw, pluck, pad, beat grid, piano roll, master volume, undo, autosave and WAV export of a loop.

- [ ] A 10-minute loop on a phone has no drift, clicks or dropped notes
- [x] Rendered note starts are within 1 ms of their calculated time
- [ ] The exported loop sounds the same as playback
- [ ] A beat and bassline can be made on a phone without zooming the page
- [x] **Listening check:** the kick, bass and supersaw sound good on headphones

### Phase 2: A full track

Timeline, patterns, sections, mixer, effects, Pump, automation, transition sounds, Freeze, project files and the uplifting trance sample song.

- [ ] The sample song plays from start to end on a phone without dropouts
- [ ] A 5-minute song exports on phone, tablet and laptop
- [x] Undo and redo return exactly the same project data
- [x] A saved project file reopens unchanged in another browser
- [x] **Listening check:** the drop feels bigger than the breakdown

### Phase 3: Learn

Home, Learn and Rhythm screens, lesson runner, all 16 lessons, rhythm trainer, fading help and the “Why does this work?” explanations. Also the Studio tools the lessons rely on: chord stamps, arpeggios, a metronome, and live recording from on-screen pads with a snap strength slider.

- [x] Every lesson can be completed, skipped, repeated and resumed
- [x] Every lesson's finished layer passes that lesson's own checks
- [x] Even taps score as steady after calibration, whatever the delay
- [ ] Someone who has never used a DAW finishes lesson 1 without help
- [ ] That person has a loop they like within 5 minutes

### Phase 4: Move

Stems, MIDI, notes file, Move pack and the four DAW guides. Lesson 16 exports the pack and opens a guide.

- [x] Stems all start at bar 1 and have the same length
- [x] The MIDI file has the right tempo, names and notes
- [ ] The pack opens correctly in GarageBand and FL Studio
- [ ] A learner rebuilds their track by following the guide

### Phase 5: More to play with

The other four sample songs, remaining instruments and kits, presets, own samples, share links, idea generator, swing, drum rolls, MIDI keyboards and optional desktop shortcuts.

- [ ] A share link reopens the same song on another device
- [ ] An imported sample survives closing the browser and moving in a project file

### Phase 6: Release

What a published app needs, following the responsive web app guide.

- **Install and offline:** a manifest, PNG icons, a service worker that saves one whole build at a time, and an Update button that appears on Home only, never in the middle of a song
- **On a phone:** Back closes a dialog or returns to the screen before instead of leaving; the screen stays lit while music plays or a lesson is open; audio sleeps when idle
- **About screen:** how it was made, source code, privacy, credits, licence and version
- **Sharing:** cover art and link previews
- **Publishing:** GitHub Actions runs unit and browser tests on every push, and publishes `main` to GitHub Pages only if they pass
- **Clean-up:** this document is rewritten to describe the finished app

- [ ] Every screen works at ten sizes, from 320 × 568 to 2560 × 1080, with no cut-off, covered or undersized buttons
- [ ] The installed app opens and plays with no connection
- [ ] A new version waits for the Update button, and never mixes with old files
- [ ] The published site passes its tests before it goes live

**If time runs short,** cut from phase 5 first. Keep the lessons, the rhythm trainer and the Move pack, because they are what makes Offbeat different.

## Risks and decisions

The biggest risk is sound quality. Code can check timing and notes, but only a person can judge whether a kick or supersaw is good.

| Risk | Response |
| --- | --- |
| Generated sounds feel thin | Tune the phase 1 sounds by ear before building more |
| Piano roll is awkward on a phone | Test it on a real phone in phase 1 |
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
- **Sounds:** the drum kit, synths and “Long Way Up” were approved by ear after phase 2.
