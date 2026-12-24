// A ZIP file without compression: audio hardly shrinks, and storing it is instant.
// Files go in as Blobs, so a large pack is never held in memory twice.

const TABLE = Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c;
});

export function crc32(bytes, before = 0) {
  let c = ~before;
  for (let i = 0; i < bytes.length; i++) c = TABLE[(c ^ bytes[i]) & 255] ^ (c >>> 8);
  return ~c >>> 0;
}

async function crcOf(blob) {
  let crc = 0;
  const size = 8 * 1024 * 1024;
  for (let at = 0; at < blob.size; at += size) {
    crc = crc32(new Uint8Array(await blob.slice(at, at + size).arrayBuffer()), crc);
  }
  return crc;
}

/** files: [{ name, blob }]. Names may contain folders and any letters. */
export async function makeZip(files, date = new Date()) {
  const time = (date.getHours() << 11) | (date.getMinutes() << 5) | (date.getSeconds() >> 1);
  const day = ((date.getFullYear() - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate();
  const parts = [];
  const directory = [];
  let offset = 0;
  for (const { name, blob } of files) {
    const path = new TextEncoder().encode(name);
    const shared = new DataView(new ArrayBuffer(26));
    shared.setUint16(0, 20, true);
    shared.setUint16(2, 0x0800, true); // names are UTF-8
    shared.setUint16(6, time, true);
    shared.setUint16(8, day, true);
    shared.setUint32(10, await crcOf(blob), true);
    shared.setUint32(14, blob.size, true);
    shared.setUint32(18, blob.size, true);
    shared.setUint16(22, path.length, true);

    parts.push(Uint8Array.of(0x50, 0x4b, 3, 4), shared.buffer, path, blob);
    const rest = new DataView(new ArrayBuffer(14));
    rest.setUint32(10, offset, true);
    directory.push(Uint8Array.of(0x50, 0x4b, 1, 2, 20, 0), shared.buffer, rest.buffer, path);
    offset += 30 + path.length + blob.size;
  }
  const listing = new Blob(directory);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, files.length, true);
  end.setUint16(10, files.length, true);
  end.setUint32(12, listing.size, true);
  end.setUint32(16, offset, true);
  return new Blob([...parts, listing, end.buffer], { type: 'application/zip' });
}
