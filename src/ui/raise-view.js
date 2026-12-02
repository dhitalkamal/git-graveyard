import { confirmText, createRaise } from './confirm.js';
import { raiseGrave } from './api.js';

const el = (tag, text, cls) => {
  const e = document.createElement(tag);
  if (text !== undefined) e.textContent = text;
  if (cls) e.className = cls;
  return e;
};

// the Revive button, the in-page confirm and what follows a raise
export function raiseControls(store, { dialog, onRaised = async () => {}, renderResult = () => [] }) {
  let opener = null;
  const box = el('div', undefined, 'box');
  dialog.setAttribute('role', 'dialog');
  dialog.setAttribute('aria-modal', 'true');
  dialog.append(box);
  let actions = null;
  let grave = null;

  const raise = createRaise({ send: raiseGrave, onChange: () => draw() });

  function drawDialog(st) {
    dialog.hidden = st.phase !== 'asking' && st.phase !== 'sending';
    if (dialog.hidden) return;
    const t = confirmText(st.grave);
    const title = el('h2', t.title);
    title.id = 'confirm-title';
    dialog.setAttribute('aria-labelledby', 'confirm-title');
    const yes = el('button', st.phase === 'sending' ? 'Raising' : t.yes);
    const no = el('button', t.no);
    yes.type = 'button';
    no.type = 'button';
    yes.disabled = st.disabled;
    no.disabled = st.disabled;
    yes.addEventListener('click', async () => {
      const answer = await raise.confirm();
      if (answer?.ok) await onRaised(st.grave, answer.body);
    });
    no.addEventListener('click', () => raise.cancel());
    box.replaceChildren(title, el('p', t.body), yes, ' ', no);
    if (st.phase === 'asking') yes.focus();
  }

  function draw() {
    const st = raise.get();
    drawDialog(st);
    if (!actions || !grave) return;
    const b = el('button', grave.raisedOn ? 'Raised' : 'Revive', 'revive');
    b.type = 'button';
    const rising = st.phase === 'done' && st.grave?.id === grave.id;
    b.disabled = st.disabled || rising || Boolean(grave.raisedOn);
    b.addEventListener('click', () => {
      opener = true;
      raise.ask(grave);
    });
    const shown = st.grave && st.grave.id === grave.id ? renderResult(st, grave) : [];
    actions.replaceChildren(b, ...shown);
    // the dialog closed: focus goes back to the button that opened it
    if (opener && dialog.hidden) {
      opener = null;
      b.focus();
    }
  }

  // escape and a click on the backdrop cancel; tab stays inside the dialog
  dialog.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape') {
      ev.stopPropagation();
      raise.key('Escape');
    }
    if (ev.key === 'Tab') {
      const bs = [...dialog.querySelectorAll('button:not([disabled])')];
      if (!bs.length) return;
      const i = bs.indexOf(document.activeElement);
      ev.preventDefault();
      bs[(i + (ev.shiftKey ? bs.length - 1 : 1)) % bs.length].focus();
    }
  });
  dialog.addEventListener('click', (ev) => {
    if (ev.target === dialog) raise.cancel();
  });

  return {
    // panel hook: called with the shown grave and its actions box
    actions(g, box2) {
      if (grave?.id !== g.id) raise.reset();
      grave = g;
      actions = box2;
      draw();
    },
  };
}
