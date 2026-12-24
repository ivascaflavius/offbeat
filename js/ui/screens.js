// Which screen is open, and what the Back button does.
//
// On Android, Back would leave the page in the middle of a song. While there is something to go
// back to, one extra history entry sits on top; Back uses it up, and the app closes a dialog or
// returns to the screen before. On Home there is no extra entry, so Back leaves as usual.

/** What Back should do. Pure, so every case can be tested. */
export function backAction({ screen, dialog }) {
  if (dialog) return 'close-dialog';
  return screen === 'home' ? 'leave' : 'go-back';
}

export function createScreens({ onBack, onShow = () => {}, history = window.history, target = window, root = document }) {
  let screen = 'home';
  let guarded = false;
  let removing = false;
  const openDialog = () => root.querySelector('dialog[open]');
  const where = () => ({ screen, dialog: Boolean(openDialog()) });

  function refresh() {
    if (removing) return; // popstate comes back here
    const wanted = backAction(where()) !== 'leave';
    if (wanted && !guarded) {
      history.pushState({ guard: true }, '');
      guarded = true;
    } else if (!wanted && guarded) {
      removing = true;
      history.back();
    }
  }

  target.addEventListener('popstate', () => {
    guarded = false;
    if (removing) removing = false;
    else {
      const action = backAction(where());
      if (action === 'close-dialog') openDialog().close();
      else if (action === 'go-back') onBack(screen);
    }
    refresh();
  });
  for (const dialog of root.querySelectorAll('dialog')) {
    new MutationObserver(refresh).observe(dialog, { attributeFilter: ['open'] });
  }

  return {
    get current() { return screen; },
    show(next) {
      screen = next;
      for (const el of root.querySelectorAll('.screen')) el.classList.toggle('active', el.id === next);
      refresh();
      onShow();
    },
  };
}
