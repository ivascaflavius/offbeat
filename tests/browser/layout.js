// The screen sizes the app must fit, and what counts as not fitting.
export const SIZES = [
  { width: 320, height: 568, touch: true }, // the smallest phone still around
  { width: 360, height: 640, touch: true },
  { width: 390, height: 844, touch: true },
  { width: 780, height: 360, touch: true }, // a phone on its side
  { width: 744, height: 1133, touch: true }, // a tablet
  { width: 1133, height: 744, touch: true },
  { width: 1366, height: 650, touch: false }, // a small laptop, less the browser's own bars
  { width: 1440, height: 800, touch: false },
  { width: 1920, height: 960, touch: false },
  { width: 2560, height: 1080, touch: false },
];

/** Runs inside the page. Lists buttons that are cut off, covered or too small to tap. */
export function problems({ touch }) {
  const list = [];
  const dialog = document.querySelector('dialog[open]');
  const root = dialog ?? document.querySelector('.screen.active');
  if (document.documentElement.scrollWidth > innerWidth) list.push(`page is ${document.documentElement.scrollWidth} px wide`);
  const scrollers = [...root.querySelectorAll('*'), root].filter((el) => {
    const style = getComputedStyle(el);
    return (/auto|scroll/.test(style.overflowY) && el.scrollHeight > el.clientHeight + 1)
      || (/auto|scroll/.test(style.overflowX) && el.scrollWidth > el.clientWidth + 1);
  });
  const starts = scrollers.map((el) => [el, el.scrollTop, el.scrollLeft]);
  for (const el of root.querySelectorAll('button, a, select, input')) {
    if (!el.offsetParent || el.closest('[hidden]') || getComputedStyle(el).visibility === 'hidden') continue;
    const name = el.id ? `#${el.id}` : `"${(el.textContent || el.getAttribute('aria-label') || el.type).trim().slice(0, 24)}"`;
    if (scrollers.some((s) => s.contains(el))) el.scrollIntoView({ block: 'center', inline: 'center' });
    // Track names scroll with the timeline's own canvas, so some are meant to be out of sight.
    if (el.closest('.lane-head')) continue;
    const box = el.getBoundingClientRect();
    if (box.left < -1 || box.right > innerWidth + 1 || box.top < -1 || box.bottom > innerHeight + 1) {
      list.push(`${name} is off the screen (${[box.left, box.top, box.right, box.bottom].map(Math.round)})`);
      continue;
    }
    if (touch && el.matches('button') && (box.width < 43.5 || box.height < 43.5)) {
      list.push(`${name} is only ${Math.round(box.width)} x ${Math.round(box.height)}`);
    }
    if (el.matches('button') && el.scrollWidth > el.clientWidth + 2 && getComputedStyle(el).textOverflow !== 'ellipsis' && !el.querySelector('span')) {
      list.push(`${name} has words that don't fit`);
    }
    if (el.disabled) continue;
    const top = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
    if (top && top !== el && !el.contains(top) && !top.contains(el) && !top.closest('.toast')) {
      list.push(`${name} is covered by ${top.id || top.className?.baseVal || top.className || top.tagName}`);
    }
  }
  for (const [el, y, x] of starts) el.scrollTo(x, y);
  return list;
}
