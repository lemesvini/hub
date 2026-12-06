import { requireOptionalNativeModule } from "expo";
import { useEffect, useState } from "react";

export type IslandSide = "left" | "right";

type ScreenOrientationApi = typeof import("expo-screen-orientation");

// Carrega o módulo só se o binário tiver o nativo. Num build antigo (sem
// expo-screen-orientation compilado) o player segue funcionando, com recuo
// nos dois lados, em vez de quebrar o app inteiro na importação.
const ScreenOrientation: ScreenOrientationApi | null = requireOptionalNativeModule("ExpoScreenOrientation")
  ? // eslint-disable-next-line @typescript-eslint/no-require-imports -- import condicional, ver acima
    (require("expo-screen-orientation") as ScreenOrientationApi)
  : null;

/**
 * Lado em que a Dynamic Island está, em paisagem. Os insets do iOS são
 * simétricos em paisagem (59 pt dos dois lados), então só a orientação diz
 * qual lado tem o hardware de fato. `null` em retrato, enquanto não sabe ou
 * sem o módulo nativo.
 */
export function useIslandSide(): IslandSide | null {
  const [side, setSide] = useState<IslandSide | null>(null);

  useEffect(() => {
    if (!ScreenOrientation) return;
    let alive = true;
    void ScreenOrientation.getOrientationAsync().then((o) => {
      if (alive) setSide(sideOf(o));
    });
    const sub = ScreenOrientation.addOrientationChangeListener((e) => setSide(sideOf(e.orientationInfo.orientation)));
    return () => {
      alive = false;
      sub.remove();
    };
  }, []);

  return side;
}

// São as orientações de interface do iOS: LANDSCAPE_LEFT (3) é a tela com o
// botão home (a base do aparelho) à esquerda, ou seja, o topo, onde fica a
// ilha, à direita. LANDSCAPE_RIGHT (4) é o contrário.
function sideOf(orientation: number): IslandSide | null {
  if (orientation === 3) return "right";
  if (orientation === 4) return "left";
  return null;
}
