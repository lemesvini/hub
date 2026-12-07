// Padrões de vibração no formato AHAP (Apple Haptic and Audio Pattern).
// Tudo aqui é ajustável com Fast Refresh, sem recompilar o app.
//
// intensity: força (0–1). sharpness: 0 = grave/abafado, 1 = seco/nítido.
// Curvas de "HapticIntensityControl" multiplicam a intensidade ao longo do tempo.

type Param = { ParameterID: string; ParameterValue: number };
type PatternEntry =
  | {
      Event: {
        Time: number;
        EventType: "HapticTransient" | "HapticContinuous";
        EventDuration?: number;
        EventParameters: Param[];
      };
    }
  | {
      ParameterCurve: {
        ParameterID: string;
        Time: number;
        ParameterCurveControlPoints: { Time: number; ParameterValue: number }[];
      };
    };

function params(intensity: number, sharpness: number): Param[] {
  return [
    { ParameterID: "HapticIntensity", ParameterValue: intensity },
    { ParameterID: "HapticSharpness", ParameterValue: sharpness },
  ];
}

function transient(time: number, intensity: number, sharpness: number): PatternEntry {
  return { Event: { Time: time, EventType: "HapticTransient", EventParameters: params(intensity, sharpness) } };
}

function continuous(
  time: number,
  duration: number,
  intensity: number,
  sharpness: number,
): PatternEntry {
  return {
    Event: {
      Time: time,
      EventType: "HapticContinuous",
      EventDuration: duration,
      EventParameters: params(intensity, sharpness),
    },
  };
}

function intensityCurve(points: [time: number, value: number][]): PatternEntry {
  return {
    ParameterCurve: {
      ParameterID: "HapticIntensityControl",
      Time: 0,
      ParameterCurveControlPoints: points.map(([Time, ParameterValue]) => ({ Time, ParameterValue })),
    },
  };
}

function ahap(entries: PatternEntry[]): string {
  return JSON.stringify({ Version: 1, Pattern: entries });
}

// Select: pancada no máximo (seca) + um "corpo" curto e grave que some rápido.
export const SELECT = ahap([
  transient(0, 1, 1),
  continuous(0, 0.08, 1, 0.3),
  intensityCurve([
    [0, 1],
    [0.08, 0],
  ]),
]);

// Hold: entrou no scroll rápido. Zumbido grave que cresce e fecha num clique
// seco — bem diferente do Select, pra não confundir com tap.
export const HOLD = ahap([
  continuous(0, 0.14, 1, 0.15),
  intensityCurve([
    [0, 0.15],
    [0.14, 0.8],
  ]),
  transient(0.14, 1, 0.8),
]);

// Tick: batidinha curta e seca, pra cada item que passa no scroll rápido.
export const TICK = ahap([transient(0, 0.45, 1)]);

// Beat: batida avulsa com força e nitidez livres (trilhas sincronizadas com música).
// `sustain` > 0 adiciona um corpo contínuo (força `body`) que segura quase
// cheio, como uma nota tocada, e solta só no finzinho.
export function beat(intensity: number, sharpness: number, sustain = 0, body = intensity): string {
  const entries = [transient(0, intensity, sharpness)];
  if (sustain > 0 && body > 0) {
    entries.push(
      continuous(0, sustain, body, sharpness),
      intensityCurve([
        [0, 1],
        [sustain * 0.75, 0.85],
        [sustain, 0],
      ]),
    );
  }
  return ahap(entries);
}

// Swipe: vibração contínua em ease out — cai rápido no começo e tem uma cauda longa.
export const SWIPE = ahap([
  transient(0, 0.5, 0.4),
  continuous(0, 0.28, 0.75, 0.35),
  intensityCurve([
    [0, 1],
    [0.04, 0.6],
    [0.1, 0.32],
    [0.18, 0.12],
    [0.28, 0],
  ]),
]);
