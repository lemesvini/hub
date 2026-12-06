import { Text } from "@/components/text";
import { blockColors, colors } from "@/theme/colors";
import { Image, type ImageSource } from "expo-image";
import { SymbolView, type SFSymbol } from "expo-symbols";
import { useState } from "react";
import { View, type StyleProp, type ViewStyle } from "react-native";
import Animated, {
  interpolateColor,
  useAnimatedStyle,
  useDerivedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import type { ScrollDirection, SwipeDirection } from "./touchpad";

// Cima é sempre "voltar", então os botões só podem ficar nessas três bordas.
export type ActionSlot = "left" | "right" | "down";

/** Botão da moldura. Precisa de `icon`, `title` ou os dois. */
export type DeckButton = {
  /** Borda onde o botão aparece. Cada posição aceita um botão só. */
  position: ActionSlot;
  title?: string;
  icon?: SFSymbol;
  /** Fixa a cor do botão; sem ela, a cor é sorteada ao abrir. */
  color?: string;
  onPress: () => void;
};

/** Item do deck. Use `image` (png via require) ou `icon` (SF Symbol). */
export type DeckItem = {
  key: string;
  title?: string;
  image?: ImageSource | number;
  icon?: SFSymbol;
  /** Fundo do quadrado quando o item usa `icon`. */
  color?: string;
  /** Todos opcionais: de 0 a 3 botões, um por posição. */
  buttons?: DeckButton[];
};

type Slots = Partial<Record<ActionSlot, DeckButton>>;

// Organiza a lista de botões por posição. Se duas usarem a mesma, fica o primeiro.
function slotsOf(item: DeckItem | undefined): Slots {
  const slots: Slots = {};
  for (const button of item?.buttons ?? []) {
    if (slots[button.position]) {
      if (__DEV__) console.warn(`[deck] "${item?.key}" tem mais de um botão em "${button.position}"`);
      continue;
    }
    slots[button.position] = button;
  }
  return slots;
}

type Mode = "browse" | "actions";

type DeckOptions = {
  onBack?: () => void;
  /** Cor do botão selecionado. Sai do sorteio dos outros botões. */
  focusColor?: string;
};

// Espessura das barras que aparecem nas bordas.
const BAR = 44;
const SPRING = { damping: 18, stiffness: 220, mass: 0.8 };

/**
 * Máquina de estados do deck. Ligue `onSwipe`/`onTap` no <Touchpad>.
 *
 * browse:  ←/→ troca de item · segurar 1s e arrastar ←/→ passa rápido
 *          pelos itens · tap abre os botões · ↑ chama onBack
 * actions: ←/→/↓ foca o botão daquela borda · tap executa · ↑ fecha
 */
export function useActionDeck(items: DeckItem[], options?: DeckOptions) {
  const focusColor = options?.focusColor ?? colors.laranja;
  const [index, setIndex] = useState(0);
  const [mode, setMode] = useState<Mode>("browse");
  const [focused, setFocused] = useState<ActionSlot | null>(null);
  // Sorteada cada vez que os botões abrem; fica igual enquanto fecham.
  const [palette, setPalette] = useState<Palette>({});

  const item = items[index];
  const actions = slotsOf(item);

  function close() {
    setMode("browse");
    setFocused(null);
  }

  function onSwipe(direction: SwipeDirection) {
    if (direction === "up") {
      if (mode === "actions") close();
      else options?.onBack?.();
      return;
    }

    if (mode === "browse") {
      if (direction === "left") setIndex((i) => Math.min(i + 1, items.length - 1));
      if (direction === "right") setIndex((i) => Math.max(i - 1, 0));
      return;
    }

    if (actions[direction]) setFocused(direction);
  }

  // Um passo do scroll rápido. Só no browse; devolve se o item mudou.
  function onFastScroll(direction: ScrollDirection) {
    if (mode !== "browse") return false;
    const next = direction === "left" ? index + 1 : index - 1;
    if (next < 0 || next >= items.length) return false;
    setIndex(next);
    return true;
  }

  function onTap() {
    if (mode === "browse") {
      if (Object.keys(actions).length > 0) {
        setPalette(pickColors(actions, focusColor));
        setMode("actions");
      }
      return;
    }
    if (!focused) return;
    const action = actions[focused];
    close();
    action?.onPress();
  }

  return { index, item, mode, focused, palette, focusColor, onSwipe, onTap, onFastScroll };
}

type Palette = Partial<Record<ActionSlot, string>>;

// Uma cor de bloco diferente pra cada botão. Ficam fora do sorteio a cor de
// foco (pra seleção sempre se destacar) e as cores já fixadas em `color`.
function pickColors(actions: Slots, focusColor: string): Palette {
  const taken = [focusColor, ...Object.values(actions).map((a) => a?.color)];
  const pool = blockColors.filter((c) => !taken.includes(c));
  // Fisher–Yates
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }

  const palette: Palette = {};
  for (const slot of ["left", "right", "down"] as const) {
    const action = actions[slot];
    if (action) palette[slot] = action.color ?? pool.pop() ?? colors.areia;
  }
  return palette;
}

type ActionDeckProps = {
  deck: ReturnType<typeof useActionDeck>;
  style?: StyleProp<ViewStyle>;
};

/**
 * A tela preta fica parada; os botões aparecem por cima, como uma moldura
 * que acompanha as bordas arredondadas.
 *
 * A moldura é uma única View com borda de cor diferente em cada lado: com
 * borderRadius, o iOS corta cada canto na diagonal, no meio da curva — é isso
 * que divide o canto entre o botão do lado e o de baixo.
 */
export function ActionDeck({ deck, style }: ActionDeckProps) {
  const { item, mode, focused, palette, focusColor } = deck;
  const actions = slotsOf(item);
  const open = mode === "actions";

  const left = useSide(open, actions.left, focused === "left", palette.left);
  const right = useSide(open, actions.right, focused === "right", palette.right);
  const down = useSide(open, actions.down, focused === "down", palette.down);

  const frameStyle = useAnimatedStyle(() => ({
    // Borda de cima transparente, só pra o iOS cortar a ponta de cima dos
    // botões laterais na diagonal do canto, igual embaixo.
    borderTopWidth: left.width.value,
    borderLeftWidth: left.width.value,
    borderRightWidth: right.width.value,
    borderBottomWidth: down.width.value,
    borderLeftColor: interpolateColor(left.focus.value, [0, 1], [left.base, focusColor]),
    borderRightColor: interpolateColor(right.focus.value, [0, 1], [right.base, focusColor]),
    borderBottomColor: interpolateColor(down.focus.value, [0, 1], [down.base, focusColor]),
  }));

  return (
    <View
      style={[
        {
          backgroundColor: "#000",
          borderRadius: RADIUS,
          overflow: "hidden",
          alignItems: "center",
          justifyContent: "center",
        },
        style,
      ]}>
      {item && <ItemView item={item} />}

      {/* {open && !focused && (
        <Text
          style={{
            position: "absolute",
            bottom: (actions.down ? GAP + BAR : 0) + 20,
            color: "#fff",
            opacity: 0.5,
            fontSize: 12,
          }}>
          Deslize para escolher
        </Text>
      )} */}

      <Animated.View
        pointerEvents="none"
        style={[
          {
            position: "absolute",
            top: GAP,
            left: GAP,
            right: GAP,
            bottom: GAP,
            // Raio concêntrico: a moldura fica a GAP da borda em toda a volta.
            borderRadius: RADIUS - GAP,
            borderTopColor: "transparent",
          },
          frameStyle,
        ]}
      />

      {/* Faixas pretas na diagonal dos cantos, separando os botões. Ficam
          mesmo quando falta o vizinho, pra o botão ter sempre o mesmo corte. */}
      {actions.left && <Seam corner="topLeft" open={open} />}
      {actions.right && <Seam corner="topRight" open={open} />}
      {(actions.left || actions.down) && <Seam corner="bottomLeft" open={open} />}
      {(actions.right || actions.down) && <Seam corner="bottomRight" open={open} />}

      <ButtonLabel slot="left" action={actions.left} side={left} />
      <ButtonLabel slot="right" action={actions.right} side={right} />
      <ButtonLabel slot="down" action={actions.down} side={down} />
    </View>
  );
}

const RADIUS = 50;
// Espaço preto entre a moldura e a borda do deck, e entre um botão e outro.
const GAP = 6;
// Cabe entre as barras laterais abertas (2 × (GAP + BAR)) no iPhone em retrato.
const TILE = 200;

function ItemView({ item }: { item: DeckItem }) {
  return (
    <View style={{ alignItems: "center", gap: 20 }}>
      <View
        style={{
          width: TILE,
          height: TILE,
          borderRadius: TILE * 0.26,
          borderCurve: "continuous",
          overflow: "hidden",
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: item.image ? undefined : (item.color ?? "#1C1C1E"),
        }}>
        {item.image ? (
          <Image source={item.image} style={{ width: "100%", height: "100%" }} contentFit="cover" />
        ) : item.icon ? (
          <SymbolView name={item.icon} size={TILE * 0.46} weight="medium" tintColor="#fff" />
        ) : null}
      </View>
      {/* Sem título, só o quadrado fica no layout e ele centraliza sozinho. */}
      {item.title && (
        <Text style={{ color: "#fff", fontSize: 20, fontWeight: "600" }}>{item.title}</Text>
      )}
    </View>
  );
}

const TRANSPARENT = "rgba(0,0,0,0)";

// Largura animada (0 → BAR) e progresso do foco (0 → 1) de um lado da moldura.
// Lado sem botão abre com a mesma largura, só que transparente: assim o iOS
// corta todos os cantos na diagonal e cada botão tem sempre o mesmo formato,
// em vez de contornar o canto quando falta o vizinho.
function useSide(
  open: boolean,
  action: DeckButton | undefined,
  focused: boolean,
  color: string | undefined,
) {
  const widthTo = open ? BAR : 0;
  const focusTo = focused ? 1 : 0;
  const width = useDerivedValue(() => withSpring(widthTo, SPRING), [widthTo]);
  const focus = useDerivedValue(() => withTiming(focusTo, { duration: 160 }), [focusTo]);
  return { width, focus, base: action ? (color ?? colors.areia) : TRANSPARENT };
}

type Side = ReturnType<typeof useSide>;

// Comprimento da faixa girada nos botões laterais. Só precisa caber o texto;
// o que passar do botão é cortado pelo overflow do deck.
const SIDE_LABEL_LENGTH = 400;

/**
 * Ícone e/ou título do botão. Nos laterais, o conteúdo gira 90° com o topo
 * das letras virado pra borda do deck: -90° na esquerda, +90° na direita
 * (lê de baixo pra cima na esquerda, de cima pra baixo na direita).
 * Só ícone (sem título) não gira.
 */
function ButtonLabel({ slot, action, side }: { slot: ActionSlot; action?: DeckButton; side: Side }) {
  const animated = useAnimatedStyle(() => ({ opacity: side.width.value / BAR }));
  if (!action || (!action.icon && !action.title)) return null;

  const box: ViewStyle =
    slot === "down"
      ? { left: GAP + BAR, right: GAP + BAR, bottom: GAP, height: BAR }
      : { top: GAP + BAR, bottom: GAP + BAR, width: BAR, [slot]: GAP };

  const content = (
    <>
      {action.icon && (
        <SymbolView name={action.icon} size={16} weight="semibold" tintColor={colors.tinta} />
      )}
      {action.title && (
        <Text numberOfLines={1} style={{ color: colors.tinta, fontSize: 12, fontWeight: "600" }}>
          {action.title}
        </Text>
      )}
    </>
  );

  const rotated = slot !== "down" && !!action.title;

  return (
    <Animated.View
      pointerEvents="none"
      style={[{ position: "absolute", alignItems: "center", justifyContent: "center" }, box, animated]}>
      {rotated ? (
        <View
          style={{
            position: "absolute",
            top: "50%",
            marginTop: -BAR / 2,
            left: (BAR - SIDE_LABEL_LENGTH) / 2,
            width: SIDE_LABEL_LENGTH,
            height: BAR,
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "center",
            gap: 6,
            transform: [{ rotate: slot === "left" ? "-90deg" : "90deg" }],
          }}>
          {content}
        </View>
      ) : (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>{content}</View>
      )}
    </Animated.View>
  );
}

type Corner = "topLeft" | "topRight" | "bottomLeft" | "bottomRight";

// Faixa preta de largura GAP na diagonal do canto: do canto externo da moldura
// até o interno, a mesma linha em que o iOS troca a cor da borda. É mais
// comprida que o necessário; o que sobra cai no preto ou é cortado pelo
// overflow do deck.
function Seam({ corner, open }: { corner: Corner; open: boolean }) {
  const length = (BAR + 2 * GAP) * Math.SQRT2;
  const opacityTo = open ? 1 : 0;
  const opacity = useDerivedValue(() => withTiming(opacityTo, { duration: 160 }), [opacityTo]);
  const animated = useAnimatedStyle(() => ({ opacity: opacity.value }));

  const top = corner.startsWith("top");
  const left = corner.endsWith("Left");
  // Centro da diagonal, a GAP + BAR/2 das duas bordas do canto.
  const center = GAP + BAR / 2;
  // ↘ nos cantos topLeft/bottomRight, ↗ nos outros dois.
  const rotate = top === left ? "45deg" : "-45deg";

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        {
          position: "absolute",
          [top ? "top" : "bottom"]: center - GAP / 2,
          [left ? "left" : "right"]: center - length / 2,
          width: length,
          height: GAP,
          backgroundColor: "#000",
          transform: [{ rotate }],
        },
        animated,
      ]}
    />
  );
}
