// Playing with a MIDI keyboard, where the browser allows it.
export const canUseMidi = () => 'requestMIDIAccess' in navigator;

/** handlers: { down(pitch, velocity, time), up(pitch, time), changed(names) }. Rejects if refused. */
export async function connectMidi({ down, up, changed }) {
  const access = await navigator.requestMIDIAccess();
  const listen = () => {
    const names = [];
    for (const input of access.inputs.values()) {
      if (input.state !== 'connected') continue;
      names.push(input.name);
      input.onmidimessage = ({ data, timeStamp }) => {
        const [status, pitch, velocity] = data;
        const kind = status & 0xf0;
        if (kind === 0x90 && velocity) down(pitch, velocity / 127, timeStamp);
        else if (kind === 0x80 || kind === 0x90) up(pitch, timeStamp);
      };
    }
    changed(names);
  };
  access.onstatechange = listen;
  listen();
}
