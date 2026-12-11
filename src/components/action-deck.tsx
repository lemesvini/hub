import { Text } from "@/components/text";
import { blockColors, colors } from "@/theme/colors";
import { Image, type ImageSource } from "expo-image";
import { SymbolView, type SFSymbol } from "expo-symbols";
import { useEffect, useLayoutEffect, useRef, useState, type ComponentType } from "react";
import { Pressable, View, type StyleProp, type TextStyle, type ViewStyle } from "react-native";
import Animated, {
  Easing,
  interpolateColor,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
  type SharedValue,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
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

/** Texto simples ou um componente próprio (logo, status ao vivo etc.). */
export type DeckText = string | ComponentType;

/** Item do deck. Use `image` (png/gif via require) ou `icon` (SF Symbol). */
export type DeckItem = {
  key: string;
  /** Fica no topo do deck, acima da imagem. */
  title?: DeckText;
  /** Fica embaixo, logo acima do botão de baixo. */
  description?: DeckText;
  image?: ImageSource | number;
  /** Aumenta (ou diminui) o quadrado da imagem/ícone. Padrão 1. */
  imageScale?: number;
  /** Desloca a imagem/ícone na vertical (pt, positivo = pra baixo). */
  imageOffsetY?: number;
  icon?: SFSymbol;
  /** Conteúdo próprio no lugar da imagem, sem o quadrado de fundo (ex.: olhos do Hubby). */
  content?: ComponentType;
  /** Fundo do quadrado quando o item usa `icon`. */
  color?: string;
  /** Todos opcionais: de 0 a 3 botões, um por posição. */
  buttons?: DeckButton[];
  /** Item sem botões: o toque chama isso direto (ex.: abrir os minigames). */
  onPress?: () => void;
  /** Ao tocar, o conteúdo do item sobe até sumir antes de chamar `onPress`. */
  liftOnPress?: boolean;
  /** Toque direto na tela do deck (não no touchpad), com os botões fechados. */
  onDeckPress?: () => void;
  /** Camada de toques própria por cima da tela do deck (ex.: carinho no Hubby), com os botões fechados. */
  overlay?: ComponentType;
  /** Toque na faixa da `description` (ex.: caixa de texto do Hubby). Sem isso, vale o `onDeckPress`. */
  onDescriptionPress?: () => void;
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
// Quanto o botão selecionado engrossa: um "zoom" pra destacar além da cor.
const FOCUS_GROW = 10;
export const SPRING = { damping: 18, stiffness: 220, mass: 0.8 };

// Tempo da animação de clique antes de fechar e executar o botão.
const PRESS_MS = 220;

/**
 * Máquina de estados do deck. Ligue `onSwipe`/`onTap` no <Touchpad>.
 *
 * browse:  ←/→ troca de item · segurar e arrastar passa rápido (→ avança, um item a cada 28 pt)
 *          pelos itens · tap abre os botões · ↑ chama onBack
 * actions: ←/→/↓ foca o botão daquela borda (lado sem botão tira o foco) ·
 *          tap executa o focado, ou fecha se nada estiver focado · ↑ fecha
 */
export function useActionDeck(items: DeckItem[], options?: DeckOptions) {
  const focusColor = options?.focusColor ?? colors.laranja;
  // Guarda a chave, não a posição: se a ordem mudar, o deck fica no mesmo item.
  const [currentKey, setCurrentKey] = useState(items[0]?.key);
  const [mode, setMode] = useState<Mode>("browse");
  const [focused, setFocused] = useState<ActionSlot | null>(null);
  // Botão no meio da animação de clique; enquanto isso, ignora gestos.
  const [pressed, setPressed] = useState<ActionSlot | null>(null);
  const pressTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Sorteada cada vez que os botões abrem; fica igual enquanto fecham.
  const [palette, setPalette] = useState<Palette>({});
  // Item subindo pra fora antes do onPress (liftOnPress); ignora gestos.
  const [lifting, setLifting] = useState<string | null>(null);
  // Item que subiu e ainda não voltou: quando o deck aparecer de novo (o
  // onPress tirou ele da tela), o conteúdo desce de volta pro lugar.
  const [landing, setLanding] = useState<string | null>(null);
  const busy = !!lifting || !!landing;

  useEffect(() => () => clearTimeout(pressTimer.current ?? undefined), []);

  const index = indexOfKey(currentKey);
  const item = items[index];
  const actions = slotsOf(item);

  function indexOfKey(key: string | undefined) {
    return Math.max(0, items.findIndex((i) => i.key === key));
  }

  function step(by: 1 | -1) {
    setCurrentKey((key) => items[indexOfKey(key) + by]?.key ?? key);
  }

  function close() {
    setMode("browse");
    setFocused(null);
  }

  function onSwipe(direction: SwipeDirection) {
    if (pressed || busy) return;
    if (direction === "up") {
      if (mode === "actions") close();
      else options?.onBack?.();
      return;
    }

    if (mode === "browse") {
      if (direction === "left") step(1);
      if (direction === "right") step(-1);
      return;
    }

    // Lado sem botão tira o foco, em vez de deixar o oposto selecionado.
    setFocused(actions[direction] ? direction : null);
  }

  // Um passo do scroll rápido. Só no browse; devolve se o item mudou.
  // Ao contrário do swipe: arrastar pra direita avança.
  function onFastScroll(direction: ScrollDirection) {
    if (mode !== "browse" || busy) return false;
    const next = direction === "right" ? index + 1 : index - 1;
    if (next < 0 || next >= items.length) return false;
    setCurrentKey(items[next].key);
    return true;
  }

  function onTap() {
    if (pressed || busy) return;
    if (mode === "browse") {
      if (Object.keys(actions).length > 0) {
        setPalette(pickColors(actions, focusColor));
        setMode("actions");
      } else if (item?.liftOnPress && item.onPress) {
        setLifting(item.key);
      } else {
        item?.onPress?.();
      }
      return;
    }
    if (!focused) {
      close();
      return;
    }
    // Anima o clique primeiro e só depois executa: várias ações navegam e
    // tirariam o deck da tela antes da animação aparecer.
    const action = actions[focused];
    setPressed(focused);
    pressTimer.current = setTimeout(() => {
      pressTimer.current = null;
      setPressed(null);
      close();
      action?.onPress();
    }, PRESS_MS);
  }

  // Fim da subida: chama o onPress do item (no mesmo render, o deck costuma sair da tela).
  function onLifted() {
    const lifted = items.find((i) => i.key === lifting);
    setLifting(null);
    setLanding(lifting);
    lifted?.onPress?.();
  }

  function onLanded() {
    setLanding(null);
  }

  /**
   * Quando o deck voltar à tela, o conteúdo do item atual desce de cima até o
   * lugar (mesma animação da volta do liftOnPress). Chame antes do deck montar.
   */
  function land() {
    if (item) setLanding(item.key);
  }

  return {
    items,
    index,
    item,
    mode,
    focused,
    pressed,
    palette,
    focusColor,
    lifting,
    onLifted,
    landing,
    onLanded,
    land,
    onSwipe,
    onTap,
    onFastScroll,
  };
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
  /** Distância do título ao topo do deck. */
  titleTop?: number;
};

/**
 * A tela preta fica parada; os botões aparecem por cima, como uma moldura
 * que acompanha as bordas arredondadas.
 *
 * A moldura é uma única View com borda de cor diferente em cada lado: com
 * borderRadius, o iOS corta cada canto na diagonal, no meio da curva — é isso
 * que divide o canto entre o botão do lado e o de baixo.
 */
export function ActionDeck({ deck, style, titleTop = TITLE_TOP }: ActionDeckProps) {
  const { items, index, item, mode, focused, pressed, palette, focusColor, lifting, onLifted, landing, onLanded } = deck;
  const actions = slotsOf(item);
  const open = mode === "actions";
  // Largura de uma página do carrossel; só se sabe depois do primeiro layout.
  const [size, setSize] = useState({ width: 0, height: 0 });

  const openTo = open ? BAR : 0;
  const openWidth = useDerivedValue<number>(() => withSpring(openTo, SPRING), [openTo]);

  const left = useSide(openWidth, actions.left, focused === "left", pressed === "left", palette.left);
  const right = useSide(openWidth, actions.right, focused === "right", pressed === "right", palette.right);
  const down = useSide(openWidth, actions.down, focused === "down", pressed === "down", palette.down);

  const frameStyle = useAnimatedStyle(() => ({
    // Borda de cima transparente, só pra o iOS cortar a ponta de cima dos
    // botões laterais na diagonal do canto, igual embaixo.
    borderTopWidth: openWidth.value,
    borderLeftWidth: left.width.value,
    borderRightWidth: right.width.value,
    borderBottomWidth: down.width.value,
    borderLeftColor: sideColor(left, focusColor),
    borderRightColor: sideColor(right, focusColor),
    borderBottomColor: sideColor(down, focusColor),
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
      ]}
      onLayout={(e) => setSize(e.nativeEvent.layout)}>
      {size.width > 0 && (
        <Carousel
          items={items}
          index={index}
          width={size.width}
          height={size.height}
          titleTop={titleTop}
          lifting={lifting}
          onLifted={onLifted}
          landing={landing}
          onLanded={onLanded}
        />
      )}

      {/* Toque direto na tela: só no item que pede, com os botões fechados. */}
      {!open && !pressed && !lifting && !landing && item?.onDeckPress && (
        <Pressable style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} onPress={() => item.onDeckPress?.()} />
      )}
      {!open && !pressed && !lifting && !landing && item?.overlay && <item.overlay />}
      {!open && !pressed && !lifting && !landing && item?.onDescriptionPress && (
        <Pressable
          style={{
            position: "absolute",
            left: 0,
            right: 0,
            bottom: DESCRIPTION_BOTTOM - DESCRIPTION_HIT,
            height: DESCRIPTION_HIT_HEIGHT,
          }}
          onPress={() => item.onDescriptionPress?.()}
        />
      )}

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
      {actions.left && <Seam corner="topLeft" open={open} h={left.width} v={openWidth} />}
      {actions.right && <Seam corner="topRight" open={open} h={right.width} v={openWidth} />}
      {(actions.left || actions.down) && (
        <Seam corner="bottomLeft" open={open} h={left.width} v={down.width} />
      )}
      {(actions.right || actions.down) && (
        <Seam corner="bottomRight" open={open} h={right.width} v={down.width} />
      )}

      <ButtonLabel slot="left" action={actions.left} side={left} />
      <ButtonLabel slot="right" action={actions.right} side={right} />
      <ButtonLabel slot="down" action={actions.down} side={down} />
    </View>
  );
}

const RADIUS = 50;
// Espaço preto entre a moldura e a borda do deck, e entre um botão e outro.
const GAP = 6;
// Cabe entre as barras laterais abertas (2 × (GAP + BAR)) no iPhone em retrato:
// 385 de largura − 100 das barras = 285.
const TILE = 240;

// Título e descrição ficam por cima, presos ao topo e à base; a imagem segue
// centralizada sozinha. A descrição fica logo acima do botão de baixo aberto,
// mesmo com ele selecionado (engrossado).
const TITLE_TOP = 40;
const DESCRIPTION_BOTTOM = GAP + BAR + FOCUS_GROW + 6;
// Área de toque da description (onDescriptionPress): folga em volta de uma caixa de ~40 pt.
const DESCRIPTION_HIT = 14;
const DESCRIPTION_HIT_HEIGHT = 40 + DESCRIPTION_HIT * 2;

function DeckTextView({ text: Content, style }: { text: DeckText; style: TextStyle }) {
  if (typeof Content === "string") {
    return (
      <Text numberOfLines={1} style={style}>
        {Content}
      </Text>
    );
  }
  return <Content />;
}

// Mola do carrossel: chega rápido e quase sem rebote, pra o scroll rápido
// (vários itens seguidos) não ficar balançando.
const CAROUSEL_SPRING = { damping: 24, stiffness: 210, mass: 0.9 };

/**
 * Todos os itens lado a lado, cada um com a largura do deck. Trocar de item
 * desliza a faixa inteira: o próximo entra por um lado enquanto o atual sai
 * pelo outro. O overflow do deck corta o que está fora.
 */
function Carousel({
  items,
  index,
  width,
  height,
  titleTop,
  lifting,
  onLifted,
  landing,
  onLanded,
}: {
  items: DeckItem[];
  index: number;
  width: number;
  height: number;
  titleTop: number;
  lifting: string | null;
  onLifted: () => void;
  landing: string | null;
  onLanded: () => void;
}) {
  const offset = -index * width;
  const order = items.map((i) => i.key).join();
  const lastOrder = useRef(order);
  const x = useSharedValue(offset);
  // Trocar de item desliza; mudar a ordem só reposiciona, sem passar pelos outros.
  useLayoutEffect(() => {
    const reordered = lastOrder.current !== order;
    lastOrder.current = order;
    x.set(reordered ? offset : withSpring(offset, CAROUSEL_SPRING));
  }, [offset, order, x]);
  const animated = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        { position: "absolute", top: 0, bottom: 0, left: 0, width: width * items.length, flexDirection: "row" },
        animated,
      ]}>
      {items.map((item) => (
        <Page
          key={item.key}
          item={item}
          width={width}
          height={height}
          titleTop={titleTop}
          lifting={lifting === item.key}
          onLifted={onLifted}
          landing={landing === item.key}
          onLanded={onLanded}
        />
      ))}
    </Animated.View>
  );
}

// Subida do liftOnPress: acelera pra cima, como se fosse puxado pra fora.
// A volta é o reverso: entra rápido e desacelera até parar no lugar.
const LIFT_MS = 460;

function Page({
  item,
  width,
  height,
  titleTop,
  lifting,
  onLifted,
  landing,
  onLanded,
}: {
  item: DeckItem;
  width: number;
  height: number;
  titleTop: number;
  lifting: boolean;
  onLifted: () => void;
  landing: boolean;
  onLanded: () => void;
}) {
  // Voltando, o conteúdo já nasce lá em cima, fora da tela.
  const lift = useSharedValue(landing ? 1 : 0);
  useEffect(() => {
    if (!lifting) return;
    lift.set(
      withTiming(1, { duration: LIFT_MS, easing: Easing.in(Easing.cubic) }, (finished) => {
        if (finished) scheduleOnRN(onLifted);
      }),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lifting]);
  useEffect(() => {
    if (!landing) return;
    lift.set(
      withTiming(0, { duration: LIFT_MS, easing: Easing.out(Easing.cubic) }, (finished) => {
        if (finished) scheduleOnRN(onLanded);
      }),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [landing]);
  const liftStyle = useAnimatedStyle(() => ({ transform: [{ translateY: -height * lift.value }] }));

  return (
    <Animated.View style={[{ width, height: "100%", alignItems: "center", justifyContent: "center" }, liftStyle]}>
      <ItemView item={item} />
      {item.title && (
        <View style={{ position: "absolute", top: titleTop, left: 0, right: 0, alignItems: "center" }}>
          <DeckTextView text={item.title} style={{ color: "#fff", fontSize: 24, fontWeight: "700" }} />
        </View>
      )}
      {item.description && (
        <View style={{ position: "absolute", bottom: DESCRIPTION_BOTTOM, left: 0, right: 0, alignItems: "center" }}>
          <DeckTextView text={item.description} style={{ color: "#9A9A9A", fontSize: 11 }} />
        </View>
      )}
    </Animated.View>
  );
}

function ItemView({ item }: { item: DeckItem }) {
  if (item.content) {
    const Content = item.content;
    return <Content />;
  }
  const size = TILE * (item.imageScale ?? 1);
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size * 0.26,
        transform: [{ translateY: item.imageOffsetY ?? 0 }],
        borderCurve: "continuous",
        overflow: "hidden",
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: item.image ? undefined : (item.color ?? "#1C1C1E"),
      }}>
      {item.image ? (
        <Image source={item.image} style={{ width: "100%", height: "100%" }} contentFit="cover" />
      ) : item.icon ? (
        <SymbolView name={item.icon} size={size * 0.46} weight="medium" tintColor="#fff" />
      ) : null}
    </View>
  );
}

const TRANSPARENT = "rgba(0,0,0,0)";

// Clique: o botão engrossa PUNCH, clareia em direção ao branco e o rótulo
// cresce. Mola rápida e pouco amortecida, pra dar um "soco" com rebote.
const PUNCH = 18;
export const PUNCH_SPRING = { damping: 9, stiffness: 420, mass: 0.6 };
const FLASH_PEAK = 0.55;
const LABEL_POP = 0.22;

// Foco: o rótulo do botão selecionado cresce FOCUS_POP (a barra engrossa
// FOCUS_GROW, definido lá em cima junto do BAR).
const FOCUS_POP = 0.18;

// Largura animada (0 → BAR, + PUNCH no clique), progresso do foco (0 → 1) e
// do brilho do clique de um lado da moldura. Lado sem botão abre com a mesma
// largura, só que transparente: assim o iOS corta todos os cantos na diagonal
// e cada botão tem sempre o mesmo formato, em vez de contornar o canto quando
// falta o vizinho.
function useSide(
  openWidth: SharedValue<number>,
  action: DeckButton | undefined,
  focused: boolean,
  pressed: boolean,
  color: string | undefined,
) {
  const focusTo = focused ? 1 : 0;
  const focus = useDerivedValue(() => withTiming(focusTo, { duration: 160 }), [focusTo]);
  const punch = useDerivedValue(
    () => (pressed ? withSpring(PUNCH, PUNCH_SPRING) : withTiming(0, { duration: 180 })),
    [pressed],
  );
  const flash = useDerivedValue(
    () =>
      pressed
        ? withSequence(
            withTiming(FLASH_PEAK, { duration: 70 }),
            withTiming(0, { duration: PRESS_MS }),
          )
        : 0,
    [pressed],
  );
  // O crescimento do foco acompanha a abertura, pra sumir junto ao fechar.
  const width = useDerivedValue(
    () => openWidth.value * (1 + (focus.value * FOCUS_GROW) / BAR) + punch.value,
  );
  return { width, focus, punch, flash, base: action ? (color ?? colors.areia) : TRANSPARENT };
}

type Side = ReturnType<typeof useSide>;

function sideColor(side: Side, focusColor: string) {
  "worklet";
  const color = interpolateColor(side.focus.value, [0, 1], [side.base, focusColor]);
  return side.flash.value > 0 ? interpolateColor(side.flash.value, [0, 1], [color, "#FFFFFF"]) : color;
}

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
  // A caixa acompanha a largura do botão (engrossa no clique) e o conteúdo
  // cresce um pouco junto.
  const animated = useAnimatedStyle(() => ({
    opacity: side.width.value / BAR,
    [slot === "down" ? "height" : "width"]: side.width.value,
    transform: [
      { scale: 1 + side.focus.value * FOCUS_POP + (side.punch.value / PUNCH) * LABEL_POP },
    ],
  }));
  if (!action || (!action.icon && !action.title)) return null;

  const box: ViewStyle =
    slot === "down"
      ? { left: GAP + BAR, right: GAP + BAR, bottom: GAP }
      : { top: GAP + BAR, bottom: GAP + BAR, [slot]: GAP };

  const content = (
    <>
      {action.icon && (
        <SymbolView name={action.icon} size={19} weight="semibold" tintColor={colors.tinta} />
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
            left: "50%",
            marginLeft: -SIDE_LABEL_LENGTH / 2,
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
// até o interno, a mesma linha em que o iOS troca a cor da borda. `h` é a
// largura da borda vertical do canto e `v` a da horizontal; quando um botão
// engrossa no clique, a diagonal muda de ângulo e a faixa acompanha. É mais
// comprida que o necessário; o que sobra cai no preto ou é cortado pelo
// overflow do deck.
function Seam({
  corner,
  open,
  h,
  v,
}: {
  corner: Corner;
  open: boolean;
  h: SharedValue<number>;
  v: SharedValue<number>;
}) {
  const length = (BAR + FOCUS_GROW + PUNCH + 2 * GAP) * Math.SQRT2;
  const opacityTo = open ? 1 : 0;
  const opacity = useDerivedValue(() => withTiming(opacityTo, { duration: 160 }), [opacityTo]);

  const top = corner.startsWith("top");
  const left = corner.endsWith("Left");
  // ↘ nos cantos topLeft/bottomRight, ↗ nos outros dois.
  const sign = top === left ? 1 : -1;

  const animated = useAnimatedStyle(() => {
    // Fechado as larguras vão a 0; mantém 45° em vez de um ângulo indefinido.
    const angle = h.value + v.value > 0.5 ? Math.atan2(v.value, h.value) : Math.PI / 4;
    return {
      opacity: opacity.value,
      // Centro da diagonal, no meio entre o canto externo e o interno.
      [top ? "top" : "bottom"]: GAP + v.value / 2 - GAP / 2,
      [left ? "left" : "right"]: GAP + h.value / 2 - length / 2,
      transform: [{ rotate: `${sign * angle}rad` }],
    };
  });

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        { position: "absolute", width: length, height: GAP, backgroundColor: "#000" },
        animated,
      ]}
    />
  );
}
