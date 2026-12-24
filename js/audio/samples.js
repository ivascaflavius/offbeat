// The person's own sounds. Files are kept on the device; projects only refer to them by id.
import { loadRecord, saveRecord } from '../state/storage.js';

const MAX_BYTES = 12 * 1024 * 1024;
const MAX_SECONDS = 60;
const recordId = (id) => `sample:${id}`;

async function fingerprint(bytes) {
  const hash = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(hash)].slice(0, 8).map((b) => b.toString(16).padStart(2, '0')).join('');
}

class SampleBank {
  #buffers = new Map();

  /** The sound on a row of the samples track, or undefined while it is loading or missing. */
  at(project, pitch) {
    const sample = project.samples?.find((s) => s.pitch === pitch);
    return sample && this.#buffers.get(sample.id);
  }

  async #decode(bytes) {
    // decodeAudioData takes the bytes away, so it gets a copy.
    return new OfflineAudioContext(2, 1, 44100).decodeAudioData(bytes.slice(0));
  }

  /** Read an audio file. Returns { id, name, seconds }, or throws an Error to show. */
  async add(file) {
    if (file.size > MAX_BYTES) throw new Error(`${file.name} is too big. Use a file under 12 MB.`);
    const bytes = await file.arrayBuffer();
    let buffer;
    try { buffer = await this.#decode(bytes); } catch { throw new Error(`${file.name} is not a sound this browser can read. Try WAV or MP3.`); }
    if (buffer.duration > MAX_SECONDS) throw new Error(`${file.name} is longer than a minute. Cut out the part you want first.`);
    return this.#keep(bytes, buffer, file.name.replace(/\.[^.]+$/, '').slice(0, 40) || 'Sound');
  }

  async #keep(bytes, buffer, name) {
    const id = await fingerprint(bytes);
    this.#buffers.set(id, buffer);
    await saveRecord(recordId(id), { bytes });
    return { id, name, seconds: buffer.duration };
  }

  /** Make a project's sounds ready. Returns the names of any that are not on this device. */
  async load(project) {
    const missing = [];
    for (const { id, name } of project.samples ?? []) {
      if (this.#buffers.has(id)) continue;
      try {
        const { bytes } = await loadRecord(recordId(id));
        this.#buffers.set(id, await this.#decode(bytes));
      } catch { missing.push(name); }
    }
    return missing;
  }

  /** The sounds of a project as text, for a project file: { id: base64 }. */
  async pack(project) {
    const out = {};
    for (const { id } of project.samples ?? []) {
      const record = await loadRecord(recordId(id)).catch(() => null);
      if (!record) continue;
      const bytes = new Uint8Array(record.bytes);
      let text = '';
      for (let i = 0; i < bytes.length; i += 32768) text += String.fromCharCode(...bytes.subarray(i, i + 32768));
      out[id] = btoa(text);
    }
    return out;
  }

  /** Take in the sounds that came with a project file. The id must match the content. */
  async unpack(data, project) {
    for (const { id } of project.samples) {
      if (typeof data?.[id] !== 'string' || data[id].length > MAX_BYTES * 1.4) continue;
      try {
        const bytes = Uint8Array.from(atob(data[id]), (c) => c.charCodeAt(0)).buffer;
        if (await fingerprint(bytes) !== id) continue;
        await this.#keep(bytes, await this.#decode(bytes), '');
      } catch { /* a damaged sound is reported as missing */ }
    }
  }
}

export const samples = new SampleBank();
