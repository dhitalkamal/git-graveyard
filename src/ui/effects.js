// timing of every effect. pure parts are tested; the scene applies the numbers
export const RAISE_MS = 1350;
const BEAM_IN = 250;
const BEAM_OUT = 400;
const RISE_FROM = 250;
const RISE_MS = 900;
const PULSE_MS = 1200;

const clamp01 = (x) => Math.min(1, Math.max(0, x));
const ease = (t) => 1 - (1 - t) ** 3;

// beam opacity and rise progress at t ms after the raise answer
export function raisePlan(motion) {
  if (!motion) return { total: 0, at: () => ({ beam: 0, rise: 1, done: true }) };
  return {
    total: RAISE_MS,
    at(t) {
      if (t >= RAISE_MS) return { beam: 0, rise: 1, done: true };
      const beam = t < BEAM_IN ? clamp01(t / BEAM_IN) : t > RAISE_MS - BEAM_OUT ? clamp01((RAISE_MS - t) / BEAM_OUT) : 1;
      return { beam, rise: ease(clamp01((t - RISE_FROM) / RISE_MS)), done: false };
    },
  };
}

// glow of a dying stone; steady with reduced motion
export function pulseValue(t, motion) {
  return motion ? 0.55 + 0.35 * Math.sin((2 * Math.PI * t) / PULSE_MS) : 0.6;
}

// one frame loop. with motion off it never asks for a frame and draws once per change
export function createLoop({ frame, motionOn, onTick }) {
  const raises = new Map();
  let running = false;
  const busy = () => motionOn() || [...raises.values()].some((r) => !r.done);
  const step = (t) => {
    running = false;
    onTick(t, raises);
    for (const [id, r] of raises) if (r.done) raises.delete(id);
    if (busy()) {
      running = true;
      frame(step);
    }
  };
  const kick = () => {
    if (running) return;
    if (motionOn()) {
      running = true;
      frame(step);
    } else {
      step(performance.now());
    }
  };
  return {
    start: kick,
    // plan for one stone; the tick reads raises.get(id) with its start time
    run(id, plan, onDone) {
      raises.set(id, { plan, start: null, done: plan.total === 0, onDone });
      kick();
    },
  };
}
