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

// Curva de nitidez: soma (−1 a 1) à sharpness de todos os eventos ao longo do tempo.
function sharpnessCurve(points: [time: number, value: number][]): PatternEntry {
  return {
    ParameterCurve: {
      ParameterID: "HapticSharpnessControl",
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

// ── Hubby ─────────────────────────────────────────────────
// Uma curva de intensidade por padrão: ela multiplica TODOS os eventos
// (inclusive as batidas), então os pontos acompanham a linha do tempo inteira.

// Power on ("acordando"): um ronco grave que cresce como motor ligando,
// estoura numa pancada seca e volta com um segundo clique (botão físico).
export const POWER_ON = ahap([
  continuous(0, 0.3, 1, 0.05),
  transient(0.3, 1, 1),
  continuous(0.3, 0.16, 1, 0.45),
  transient(0.42, 0.85, 0.75),
  intensityCurve([
    [0, 0.05],
    [0.12, 0.25],
    [0.27, 0.85],
    [0.3, 1],
    [0.37, 0.35],
    [0.41, 0.35],
    [0.42, 1],
    [0.46, 0],
  ]),
]);

// Power off ("desligando"): pancada forte e um ronco que afunda e morre,
// ficando cada vez mais grave, como um aparelho desligando.
export const POWER_OFF = ahap([
  transient(0, 1, 0.85),
  continuous(0, 0.4, 1, 0.35),
  intensityCurve([
    [0, 1],
    [0.06, 0.75],
    [0.2, 0.35],
    [0.4, 0],
  ]),
  sharpnessCurve([
    [0, 0],
    [0.4, -0.35],
  ]),
]);

// Feito ("entendi e fiz"): três batidas subindo, cada vez mais fortes e
// nítidas, e a última abre num brilho que se apaga devagar.
export const DONE = ahap([
  transient(0, 0.45, 0.35),
  transient(0.08, 0.7, 0.6),
  transient(0.16, 1, 1),
  continuous(0.16, 0.32, 0.9, 0.6),
  intensityCurve([
    [0, 1],
    [0.16, 1],
    [0.22, 0.6],
    [0.48, 0],
  ]),
]);

// Não entendi / erro: duas pancadas graves e pesadas ("tum… tum"), a
// segunda mais fraca e arrastada, afundando no fim.
export const CONFUSED = ahap([
  transient(0, 1, 0.25),
  continuous(0, 0.12, 1, 0.08),
  transient(0.2, 0.85, 0.15),
  continuous(0.2, 0.26, 1, 0.05),
  intensityCurve([
    [0, 1],
    [0.12, 0.15],
    [0.2, 0.9],
    [0.3, 0.5],
    [0.46, 0],
  ]),
  sharpnessCurve([
    [0, 0],
    [0.2, 0],
    [0.46, -0.2],
  ]),
]);

// ── Hubby: carinho e socos (touchpad) ─────────────────────

// Soco: estalo seco na hora do impacto e o "tum" grave do corpo amassando,
// que some rápido.
export const PUNCH = ahap([
  transient(0, 1, 0.75),
  continuous(0, 0.1, 1, 0.1),
  transient(0.035, 0.75, 0.2),
  intensityCurve([
    [0, 1],
    [0.035, 0.9],
    [0.1, 0],
  ]),
]);

// Soco forte (vários seguidos): pancada máxima, corpo mais longo e um rebote
// (o Hubby balançando com o golpe).
export const PUNCH_HARD = ahap([
  transient(0, 1, 1),
  continuous(0, 0.2, 1, 0.05),
  transient(0.09, 0.8, 0.35),
  intensityCurve([
    [0, 1],
    [0.05, 0.6],
    [0.09, 0.9],
    [0.2, 0],
  ]),
]);

// Nocaute (ficou tonto): três batidas caindo e um "uóóóm" ondulado que
// afunda, como desenho animado vendo estrelinhas.
export const KNOCKOUT = ahap([
  transient(0, 1, 1),
  transient(0.16, 0.7, 0.5),
  transient(0.32, 0.45, 0.25),
  continuous(0, 0.9, 0.9, 0.3),
  intensityCurve([
    [0, 1],
    [0.1, 0.25],
    [0.2, 0.8],
    [0.32, 0.15],
    [0.44, 0.6],
    [0.56, 0.1],
    [0.68, 0.4],
    [0.8, 0.05],
    [0.9, 0],
  ]),
  sharpnessCurve([
    [0, 0],
    [0.9, -0.5],
  ]),
]);

// Ronronar (cada passada do carinho): um zumbido grave bem macio, com
// batidinhas rápidas por cima (o "rrrr"), que cresce e some.
export const PURR = ahap([
  continuous(0, 0.42, 0.5, 0),
  ...Array.from({ length: 9 }, (_, i) => transient(0.02 + i * 0.045, 0.4, 0.05)),
  intensityCurve([
    [0, 0.15],
    [0.14, 1],
    [0.28, 0.7],
    [0.42, 0],
  ]),
]);

// Carregando (carinho seguido): batidinha que fica mais forte e mais seca
// conforme carrega. `level` de 0 a 1; guardamos 6 degraus prontos.
export const CHARGE_TICKS = Array.from({ length: 6 }, (_, i) => {
  const level = i / 5;
  return ahap([transient(0, 0.25 + 0.75 * level, 0.2 + 0.7 * level)]);
});

// Super (3 s de carinho): um zumbido que sobe muito rápido, três estouros no
// máximo e um ronco grave longo que vai morrendo.
export const SUPER = ahap([
  continuous(0, 0.26, 1, 0.3),
  transient(0.26, 1, 1),
  transient(0.34, 1, 0.8),
  transient(0.42, 1, 0.6),
  continuous(0.26, 0.7, 1, 0.15),
  intensityCurve([
    [0, 0.2],
    [0.24, 1],
    [0.26, 1],
    [0.45, 0.85],
    [0.96, 0],
  ]),
  sharpnessCurve([
    [0, -0.2],
    [0.26, 0.3],
    [0.96, -0.3],
  ]),
]);

// Suspiro (fim do carinho): uma onda longa e macia que sobe e desce devagar.
export const SIGH = ahap([
  continuous(0, 0.7, 0.55, 0),
  intensityCurve([
    [0, 0],
    [0.25, 1],
    [0.7, 0],
  ]),
]);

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

// ── Onboarding ────────────────────────────────────────────

// Onda (flash da grade): pancada grave e um ronco que incha enquanto o anel
// abre e vai morrendo, cada vez mais grave, até chegar nas bordas.
export const WAVE = ahap([
  transient(0, 1, 0.35),
  continuous(0, 2, 1, 0.4),
  intensityCurve([
    [0, 1],
    [0.06, 0.3],
    [0.55, 0.95],
    [1.1, 0.45],
    [2, 0],
  ]),
  sharpnessCurve([
    [0, 0.15],
    [2, -0.35],
  ]),
]);

// Palavra: batida média e nítida pra cada palavra que aparece.
export const WORD = ahap([transient(0, 0.75, 0.65)]);
