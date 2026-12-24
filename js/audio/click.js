/** One metronome click. Strong ones, on the first beat of a bar, are higher. */
export function playClick(ctx, output, time, strong) {
  const osc = ctx.createOscillator();
  osc.frequency.value = strong ? 1760 : 1175;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0, time);
  gain.gain.linearRampToValueAtTime(strong ? 0.4 : 0.28, time + 0.001);
  gain.gain.setTargetAtTime(0, time + 0.004, 0.012);
  osc.connect(gain).connect(output);
  osc.start(time);
  osc.stop(time + 0.1);
  osc.onended = () => gain.disconnect();
  return osc;
}
