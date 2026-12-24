// Sharing a song as a link, and opening one that came in.
import { codeIn, fromCode, toLink } from '../state/share.js';
import { $, toast } from './dom.js';

export function setUpShare({ store, songs }) {
  $('menu-share').addEventListener('click', async () => {
    $('menu').close();
    const link = await toLink(store.project, location.href).catch(() => null);
    const hasSamples = store.project.samples.length > 0;
    $('share-link').value = link ?? '';
    $('share-field').hidden = $('share-copy').hidden = !link;
    $('share-send').hidden = !link || !navigator.share;
    $('share-note').textContent = !link
      ? 'This song is too long for a link. Save a project file and send that instead.'
      : `Whoever opens the link gets their own copy to change. The song is inside the link itself, and nothing is uploaded.${hasSamples ? ' Your own samples are not included, so send a project file if they matter.' : ''}`;
    $('share-file').classList.toggle('solid', !link);
    $('share').showModal();
  });
  $('share-copy').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText($('share-link').value);
      toast('Link copied.');
      $('share').close();
    } catch {
      $('share-link').select();
      toast('Copy the selected link.');
    }
  });
  $('share-send').addEventListener('click', () => {
    navigator.share({ title: store.project.title, url: $('share-link').value }).catch(() => {});
  });
  $('share-file').addEventListener('click', () => {
    $('share').close();
    songs.saveFile();
  });
}

/** A song in the address, or null. The address is cleaned, so a reload doesn't open it again. */
export async function songFromLink() {
  const code = codeIn(location.hash);
  if (!code) return null;
  history.replaceState(history.state, '', location.pathname + location.search);
  try {
    return await fromCode(code);
  } catch {
    toast('That link is damaged, so the song could not be opened.');
    return null;
  }
}
