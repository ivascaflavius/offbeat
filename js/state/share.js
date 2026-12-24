// Songs as links. The whole project is squeezed into the part of the address after #, which never
// leaves the browser: the server only sees that somebody opened the page.

const LONGEST = 8000; // longer links get cut off by some chat apps
const MAX_TEXT = 4 * 1024 * 1024;

const squeeze = async (bytes, stream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());

/** Notes as short lists, without the names of their parts. */
function shorten(project) {
  return {
    ...project,
    patterns: project.patterns.map((p) => {
      let last = 0;
      return {
        ...p,
        notes: p.notes.map((n) => {
          const step = n.start - last;
          last = n.start;
          return [step, n.pitch, n.length, Math.round(n.velocity * 100)];
        }),
      };
    }),
  };
}

function restore(raw) {
  return {
    ...raw,
    patterns: raw.patterns.map((p) => {
      let start = 0;
      return {
        ...p,
        notes: p.notes.map(([step, pitch, length, velocity]) => ({ start: (start += step), pitch, length, velocity: velocity / 100 })),
      };
    }),
  };
}

export async function toCode(project) {
  const bytes = await squeeze(new TextEncoder().encode(JSON.stringify(shorten(project))), new CompressionStream('deflate-raw'));
  let text = '';
  for (const b of bytes) text += String.fromCharCode(b);
  return btoa(text).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

/** The raw project in a code. Whoever calls this must check it, like any file from a stranger. */
export async function fromCode(code) {
  const bytes = Uint8Array.from(atob(code.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0));
  const reader = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
  const parts = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > MAX_TEXT) throw new Error('This link holds too much to be a song.');
    parts.push(value);
  }
  return restore(JSON.parse(await new Blob(parts).text()));
}

/** A link to a song, or null when it would be too long. */
export async function toLink(project, page) {
  const link = `${page.split('#')[0]}#song=${await toCode(project)}`;
  return link.length > LONGEST ? null : link;
}

export const codeIn = (hash) => /^#song=([\w-]+)$/.exec(hash)?.[1] ?? null;
