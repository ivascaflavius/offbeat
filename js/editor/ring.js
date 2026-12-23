// The home screen picture: the whole loop bent into a circle, one ring per track.
import { INSTRUMENTS } from '../../data/instruments.js';
import { BEAT, songEnd, songNotes } from '../state/project.js';

export function drawRing(canvas, project) {
  const size = canvas.clientWidth;
  if (!size) return;
  const ratio = devicePixelRatio || 1;
  canvas.width = canvas.height = Math.round(size * ratio);
  const g = canvas.getContext('2d');
  g.scale(ratio, ratio);
  g.translate(size / 2, size / 2);
  g.rotate(-Math.PI / 2);

  const length = songEnd(project) || 1;
  const turn = (tick) => (tick / length) * Math.PI * 2;
  const outer = size / 2 - 3;
  const inner = size * 0.21;
  const band = (outer - inner) / project.tracks.length;

  project.tracks.forEach((track, i) => {
    const preset = INSTRUMENTS[track.instrument];
    const from = outer - band * (i + 1);
    let notes = songNotes(project, track.id);
    if (preset.kind === 'drums') notes = notes.filter((n) => [36, 39, 46].includes(n.pitch));
    const pitches = [...new Set(notes.map((n) => n.pitch))].sort((a, b) => a - b);
    const thick = Math.max(1.5, Math.min(size * 0.0085, (band * 0.7) / Math.max(4, pitches.length)));
    const dense = notes.length > 300;
    g.lineWidth = 1;
    g.strokeStyle = '#221d36';
    g.beginPath();
    g.arc(0, 0, from, 0, Math.PI * 2);
    g.stroke();

    g.strokeStyle = preset.color;
    g.lineWidth = thick;
    for (const n of notes) {
      const place = pitches.length < 2 ? 0.5 : pitches.indexOf(n.pitch) / (pitches.length - 1);
      const r = from + band * (0.18 + 0.64 * place);
      const long = preset.kind === 'drums' ? BEAT / 7 : n.length * 0.86;
      g.globalAlpha = dense ? 0.5 : 0.35 + 0.65 * n.velocity;
      g.beginPath();
      g.arc(0, 0, r, turn(n.start), turn(n.start + long));
      g.stroke();
    }
    g.globalAlpha = 1;
  });
}
