import { reviveFailed } from './messages.js';

// the raise flow as a small state machine: idle, asking, sending, done, failed. pure
export function confirmText(g) {
  return {
    title: `Raise "${g.headline}"?`,
    body: `This makes a new branch starting with ${g.branchBase} and changes nothing else. HEAD, your files and the index stay as they are.`,
    yes: 'Raise',
    no: 'Cancel',
  };
}

export function createRaise({ send, onChange = () => {} }) {
  let st = { phase: 'idle', grave: null, answer: null, disabled: false };
  const set = (next) => {
    st = { ...st, ...next, disabled: (next.phase ?? st.phase) === 'sending' };
    onChange(st);
  };
  return {
    get: () => st,
    ask(grave) {
      if (st.phase === 'sending') return;
      set({ phase: 'asking', grave, answer: null });
    },
    cancel() {
      if (st.phase === 'asking') set({ phase: 'idle' });
    },
    key(k) {
      if (k === 'Escape') this.cancel();
    },
    async confirm() {
      if (st.phase !== 'asking') return null;
      const { grave } = st;
      set({ phase: 'sending' });
      const answer = await send(grave.id);
      set({ phase: answer.ok ? 'done' : 'failed', answer });
      return answer;
    },
    reset() {
      if (st.phase !== 'sending') set({ phase: 'idle', grave: null, answer: null });
    },
  };
}

// what the panel shows after the answer, or null before it
export function resultView({ phase, answer }) {
  if (phase === 'done') return { line: `raised on ${answer.body.branch}`, commands: answer.body.next ?? [], error: null };
  if (phase === 'failed') return { line: null, commands: [], error: reviveFailed(answer.status, answer.body?.error) };
  return null;
}
