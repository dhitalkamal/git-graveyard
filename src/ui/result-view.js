import { resultView } from './confirm.js';

const el = (tag, text, cls) => {
  const e = document.createElement(tag);
  if (text !== undefined) e.textContent = text;
  if (cls) e.className = cls;
  return e;
};

async function copy(text, button, status) {
  try {
    await navigator.clipboard.writeText(text);
    status.textContent = `copied: ${text}`;
  } catch {
    const range = document.createRange();
    range.selectNodeContents(button);
    getSelection().removeAllRanges();
    getSelection().addRange(range);
    status.textContent = 'selected. Press Ctrl-C or Cmd-C to copy.';
  }
  setTimeout(() => { status.textContent = ''; }, 1500);
}

// the raise answer under the Revive button: the branch and the next commands, or the error
export function renderResult(st, grave) {
  const v = resultView(st);
  if (!v) return [];
  if (v.error) return [el('p', v.error, 'error')];
  // the commands show once the rise has ended and the grave is marked raised
  if (!grave.raisedOn) return [];
  const status = el('p', '', 'muted');
  status.setAttribute('aria-live', 'polite');
  const cmds = v.commands.map((c) => {
    const b = el('button', c, 'cmd');
    b.type = 'button';
    b.setAttribute('aria-label', `copy ${c}`);
    b.addEventListener('click', () => copy(c, b, status));
    return b;
  });
  return [el('p', v.line, 'raised'), el('p', 'next, click to copy:', 'muted'), ...cmds, status];
}
