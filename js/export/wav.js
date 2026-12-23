/** 16-bit stereo WAV. `repeats` writes the same audio several times in a row. */
export function encodeWav([left, right], sampleRate, repeats = 1) {
  const frames = left.length;
  const pcm = new Int16Array(frames * 2);
  const to16 = (x) => Math.round(Math.max(-1, Math.min(1, x)) * 32767);
  for (let i = 0; i < frames; i++) {
    pcm[i * 2] = to16(left[i]);
    pcm[i * 2 + 1] = to16(right[i]);
  }
  const size = pcm.byteLength * repeats;
  const header = new DataView(new ArrayBuffer(44));
  const tag = (at, s) => [...s].forEach((c, i) => header.setUint8(at + i, c.charCodeAt(0)));
  tag(0, 'RIFF'); header.setUint32(4, 36 + size, true); tag(8, 'WAVE');
  tag(12, 'fmt '); header.setUint32(16, 16, true);
  header.setUint16(20, 1, true); header.setUint16(22, 2, true);
  header.setUint32(24, sampleRate, true); header.setUint32(28, sampleRate * 4, true);
  header.setUint16(32, 4, true); header.setUint16(34, 16, true);
  tag(36, 'data'); header.setUint32(40, size, true);
  return new Blob([header, ...Array(repeats).fill(pcm)], { type: 'audio/wav' });
}

export const fileName = (title, ending) =>
  `${title.normalize('NFKD').replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'offbeat'}.${ending}`;

export function download(blob, name) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60000);
}
