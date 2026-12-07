import { beatPattern, playHaptic } from "../../../modules/touch-haptics";
import { HAPTIC_TRACK, LOOP_SECONDS } from "./haptic-track";

// "Música" dos créditos só em vibração, em loop. O tempo vem do relógio
// (não de somar intervalos), então o ritmo não escorrega com timers atrasados.

const patterns = HAPTIC_TRACK.map(([, intensity, sharpness, sustain, body]) =>
  beatPattern(intensity, sharpness, sustain, body),
);

const POLL_MS = 12;
// JS travou mais que isso: pula o que ficou pra trás em vez de disparar tudo junto.
const MAX_STEP_S = 0.4;

let poll: ReturnType<typeof setInterval> | null = null;
let startedAt = 0;
let last = -1;

function fire(from: number, to: number) {
  HAPTIC_TRACK.forEach(([t], i) => {
    if (t > from && t <= to) playHaptic(patterns[i]);
  });
}

function tick() {
  const now = ((performance.now() - startedAt) / 1000) % LOOP_SECONDS;
  if (now >= last) {
    if (last < 0 || now - last <= MAX_STEP_S) fire(last, now);
  } else if (LOOP_SECONDS - last + now <= MAX_STEP_S) {
    // Deu a volta no loop.
    fire(last, LOOP_SECONDS);
    fire(-1, now);
  }
  last = now;
}

export function startHaptics() {
  stopHaptics();
  startedAt = performance.now();
  last = -1;
  tick();
  poll = setInterval(tick, POLL_MS);
}

export function stopHaptics() {
  if (poll) clearInterval(poll);
  poll = null;
}
