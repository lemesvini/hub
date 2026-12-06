import { Image } from "expo-image";
import { SymbolView } from "expo-symbols";
import { useEffect } from "react";
import { View } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useFrameCallback,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";

/** Largura ÷ altura da caixinha: quase quadrada, um tico mais larga. */
export const CD_CASE_RATIO = 1.03;

const EDGE = "rgba(255,255,255,0.6)";
const EDGE_SOFT = "rgba(255,255,255,0.22)";
/** Uma volta a cada 10 s quando tocando. */
const DEG_PER_SEC = 36;

type Props = {
  url?: string;
  /** Altura da caixinha. A largura vem de CD_CASE_RATIO. */
  height: number;
  spinning: boolean;
};

/**
 * Caixinha de CD de acrílico transparente com o disco girando dentro, a capa
 * impressa no disco. Tudo desenhado em proporção à altura, pra ficar nítido em
 * qualquer tamanho.
 */
export function CdCase({ url, height, spinning }: Props) {
  const width = height * CD_CASE_RATIO;
  // 1% da altura: todas as medidas da caixinha são múltiplos disso.
  const u = height / 100;
  const radius = 2.2 * u;
  const disc = height * 0.88;
  const discLeft = (width - disc) / 2 + 0.6 * u;
  const discTop = (height - disc) / 2;
  // Área do fundo: dentro da parede interna do acrílico.
  const inner = { left: 2.2 * u, top: 2.2 * u, width: width - 5.8 * u, height: height - 4.4 * u };
  const border = 2.4 * u;

  return (
    <View style={{ width, height }}>
      {/* Corpo de acrílico. */}
      <View
        style={{
          position: "absolute",
          inset: 0,
          borderRadius: radius,
          borderCurve: "continuous",
          borderWidth: 1.5,
          borderColor: EDGE,
          backgroundColor: "rgba(255,255,255,0.035)",
          boxShadow: "0 0 18px rgba(255,255,255,0.10)",
        }}
      />
      {url && <Backdrop url={url} style={inner} radius={1.2 * u} />}
      {/* Segunda linha da borda: a parede interna do acrílico. */}
      <View
        style={{
          position: "absolute",
          ...inner,
          borderRadius: 1.2 * u,
          borderWidth: 1,
          borderColor: EDGE_SOFT,
        }}
      />
      {/* Trilhos laterais: o da direita é mais grosso, como na caixinha real. */}
      <Rail style={{ top: 5 * u, bottom: 5 * u, right: 0.9 * u, width: 1.8 * u }} />
      <Rail style={{ top: 5 * u, bottom: 5 * u, left: 0.7 * u, width: 1.2 * u }} />
      {/* Encaixes nas bordas de cima e de baixo. */}
      {[0.2, 0.74].map((x) => (
        <View key={x}>
          <Rail style={{ top: 0.6 * u, left: width * x, width: 5 * u, height: 1.2 * u }} />
          <Rail style={{ bottom: 0.6 * u, left: width * x, width: 5 * u, height: 1.2 * u }} />
        </View>
      ))}

      {/* Borda preta entre o fundo e o disco, com um fio claro por fora. */}
      <View
        style={{
          position: "absolute",
          left: discLeft - border,
          top: discTop - border,
          width: disc + 2 * border,
          height: disc + 2 * border,
          borderRadius: disc / 2 + border,
          backgroundColor: "#000",
          borderWidth: 1,
          borderColor: "rgba(255,255,255,0.16)",
        }}
      />

      <View style={{ position: "absolute", left: discLeft, top: discTop }}>
        <Disc url={url} size={disc} spinning={spinning} />
      </View>

      {/* Reflexos na tampa, por cima de tudo e parados: duas faixas diagonais
          suaves (uma larga, outra fina) e um brilho na quina de cima. */}
      <View
        pointerEvents="none"
        style={{
          position: "absolute",
          inset: 0,
          borderRadius: radius,
          backgroundImage: [
            "linear-gradient(118deg, rgba(255,255,255,0) 8%, rgba(255,255,255,0.14) 20%, rgba(255,255,255,0.04) 30%, rgba(255,255,255,0) 36%, rgba(255,255,255,0) 62%, rgba(255,255,255,0.08) 67%, rgba(255,255,255,0) 72%)",
            "radial-gradient(circle at 0% 0%, rgba(255,255,255,0.12) 0%, rgba(255,255,255,0) 30%)",
          ].join(", "),
        }}
      />

      <Latch u={u} height={height} />
    </View>
  );
}

/**
 * Capa no fundo da caixinha, só como clima: bem desfocada, escurecida e com
 * vinheta, pra não disputar atenção com o disco.
 */
function Backdrop({ url, style, radius }: { url: string; style: object; radius: number }) {
  return (
    <View style={[{ position: "absolute", borderRadius: radius, overflow: "hidden", backgroundColor: "#000" }, style]}>
      {/* Maior que a área: o blur esmaece as beiradas da imagem, e assim elas
          ficam fora do recorte. */}
      <Image
        source={{ uri: url }}
        style={{ position: "absolute", inset: "-15%" }}
        contentFit="cover"
        blurRadius={40}
        transition={300}
      />
      {/* Escurece e tira a saturação aparente. */}
      <View style={{ position: "absolute", inset: 0, backgroundColor: "rgba(0,0,0,0.5)" }} />
      {/* Vinheta: cantos mais escuros, a luz fica atrás do disco. */}
      <View
        style={{
          position: "absolute",
          inset: 0,
          backgroundImage: "radial-gradient(circle at 50% 50%, rgba(0,0,0,0) 40%, rgba(0,0,0,0.7) 100%)",
        }}
      />
      {/* Véu fosco do acrílico, mais claro em cima. */}
      <View
        style={{
          position: "absolute",
          inset: 0,
          backgroundImage: "linear-gradient(180deg, rgba(255,255,255,0.06) 0%, rgba(255,255,255,0) 50%)",
        }}
      />
    </View>
  );
}

function Rail({ style }: { style: object }) {
  return (
    <View
      style={[
        { position: "absolute", borderWidth: 1, borderColor: EDGE_SOFT, borderRadius: 0.6 },
        style,
      ]}
    />
  );
}

/** Trava da esquerda, que avança por cima da borda do disco. */
function Latch({ u, height }: { u: number; height: number }) {
  const h = 20 * u;
  return (
    <View
      style={{
        position: "absolute",
        left: 0,
        top: (height - h) / 2,
        width: 12 * u,
        height: h,
        borderWidth: 1,
        borderLeftWidth: 0,
        borderColor: EDGE,
        borderTopRightRadius: 2 * u,
        borderBottomRightRadius: 2 * u,
        backgroundColor: "rgba(255,255,255,0.07)",
        justifyContent: "center",
      }}>
      <View
        style={{
          width: 6 * u,
          height: 7 * u,
          borderWidth: 1,
          borderLeftWidth: 0,
          borderColor: EDGE_SOFT,
          borderTopRightRadius: u,
          borderBottomRightRadius: u,
        }}
      />
    </View>
  );
}

/**
 * Disco com a capa. Gira quando tocando e, ao pausar, desacelera até parar
 * onde estiver, em vez de voltar pro zero.
 */
function Disc({ url, size, spinning }: { url?: string; size: number; spinning: boolean }) {
  const angle = useSharedValue(0);
  const speed = useSharedValue(spinning ? DEG_PER_SEC : 0);

  useEffect(() => {
    speed.value = withTiming(spinning ? DEG_PER_SEC : 0, {
      duration: spinning ? 600 : 1400,
      easing: Easing.out(Easing.quad),
    });
  }, [spinning, speed]);

  useFrameCallback(({ timeSincePreviousFrame }) => {
    if (speed.value === 0 || timeSincePreviousFrame == null) return;
    angle.value = (angle.value + (speed.value * timeSincePreviousFrame) / 1000) % 360;
  });

  const spin = useAnimatedStyle(() => ({ transform: [{ rotate: `${angle.value}deg` }] }));
  const r = size / 2;

  return (
    <View style={{ width: size, height: size }}>
      <Animated.View
        style={[
          {
            width: size,
            height: size,
            borderRadius: r,
            overflow: "hidden",
            backgroundColor: "#1C1C1E",
            alignItems: "center",
            justifyContent: "center",
          },
          spin,
        ]}>
        {url ? (
          <Image source={{ uri: url }} style={{ width: "100%", height: "100%" }} contentFit="cover" transition={200} />
        ) : (
          <SymbolView name="music.note" size={size * 0.2} weight="medium" tintColor="rgba(255,255,255,0.3)" />
        )}
        {/* Sulcos. */}
        {[0.93, 0.8, 0.67, 0.54].map((f) => (
          <Ring key={f} parent={size} size={size * f} border="rgba(255,255,255,0.07)" />
        ))}
        {/* Miolo de plástico transparente, furo no meio. */}
        <Ring parent={size} size={size * 0.36} border="rgba(255,255,255,0.35)" fill="rgba(0,0,0,0.82)" />
        <Ring parent={size} size={size * 0.27} border="rgba(255,255,255,0.18)" />
        <Ring parent={size} size={size * 0.125} border="rgba(255,255,255,0.45)" fill="#000" />
      </Animated.View>

      {/* Borda e brilho ficam parados enquanto o disco gira, como luz de verdade. */}
      <View
        pointerEvents="none"
        style={{
          position: "absolute",
          inset: 0,
          borderRadius: r,
          borderWidth: 1,
          borderColor: "rgba(255,255,255,0.35)",
          overflow: "hidden",
        }}>
        {/* Faixa de luz cruzando o disco na diagonal, com um toque de arco-íris
            nas beiradas, como a luz batendo num CD. */}
        <View
          style={{
            position: "absolute",
            inset: 0,
            backgroundImage:
              "linear-gradient(135deg, rgba(255,255,255,0) 30%, rgba(120,200,255,0.10) 40%, rgba(255,255,255,0.22) 47%, rgba(255,255,255,0.30) 50%, rgba(255,255,255,0.22) 53%, rgba(255,170,230,0.10) 60%, rgba(255,255,255,0) 70%)",
          }}
        />
        {/* Brilho redondo do lado oposto, mais fraco. */}
        <View
          style={{
            position: "absolute",
            inset: 0,
            backgroundImage: "radial-gradient(circle at 78% 22%, rgba(255,255,255,0.16) 0%, rgba(255,255,255,0) 22%)",
          }}
        />
      </View>
    </View>
  );
}

function Ring({ parent, size, border, fill }: { parent: number; size: number; border: string; fill?: string }) {
  return (
    <View
      style={{
        position: "absolute",
        left: (parent - size) / 2,
        top: (parent - size) / 2,
        width: size,
        height: size,
        borderRadius: size / 2,
        borderWidth: 1,
        borderColor: border,
        backgroundColor: fill,
      }}
    />
  );
}
