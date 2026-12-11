import { CircleButton } from "@/components/screen-header";
import { Text } from "@/components/text";
import { colors } from "@/theme/colors";
import { SymbolView, type SFSymbol } from "expo-symbols";
import { useState, type ComponentProps } from "react";
import { Modal, Pressable, ScrollView, View } from "react-native";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { router, type Href } from "expo-router";
import { closeAnswer } from "../hubby-store";
import type { AnswerResult } from "../intents/types";

const ICON_SIZE = 16;

/**
 * Resposta longa dentro do painel preto (que cresce até o tamanho do deck):
 * tela cheia e fechar nos cantos da linha dos olhos, e o texto rolando embaixo.
 */
export function AnswerPanel({
  text,
  resultados,
  faceCenter,
  textTop,
  textRight,
  pointerEvents,
  style,
}: {
  text: string;
  /** Resultados de uma pergunta: cada um abre a página onde foi achado. */
  resultados?: AnswerResult[];
  /** Altura do centro dos olhos: os botões ficam na mesma linha. */
  faceCenter: number;
  textTop: number;
  /** Folga à direita pra aba do botão power, que entra no deck. */
  textRight: number;
  /** "none" enquanto some (o painel encolhendo não recebe toques). */
  pointerEvents: "box-none" | "none";
  style?: ComponentProps<typeof Animated.View>["style"];
}) {
  const [full, setFull] = useState(false);

  return (
    <Animated.View pointerEvents={pointerEvents} style={[{ position: "absolute", top: 0, bottom: 0, left: 0, right: 0 }, style]}>
      <View
        style={{
          position: "absolute",
          top: faceCenter - ICON_SIZE / 2,
          left: 28,
          right: 28,
          flexDirection: "row",
          justifyContent: "space-between",
        }}>
        <IconButton icon="arrow.up.left.and.arrow.down.right" label="Tela cheia" onPress={() => setFull(true)} />
        <IconButton icon="xmark" label="Fechar resposta" onPress={closeAnswer} />
      </View>
      <ScrollView
        style={{ position: "absolute", top: textTop, bottom: 0, left: 0, right: 0 }}
        contentContainerStyle={{ paddingLeft: 28, paddingRight: textRight, paddingBottom: 28 }}
        showsVerticalScrollIndicator={false}>
        <Text selectable style={{ color: "#fff", fontSize: 15, lineHeight: 24 }}>
          {text}
        </Text>
        <Results resultados={resultados} dark />
      </ScrollView>

      <Modal visible={full} animationType="slide" presentationStyle="fullScreen" onRequestClose={() => setFull(false)}>
        <FullAnswer text={text} resultados={resultados} onClose={() => setFull(false)} />
      </Modal>
    </Animated.View>
  );
}

function FullAnswer({
  text,
  resultados,
  onClose,
}: {
  text: string;
  resultados?: AnswerResult[];
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: colors.papel }}>
      <ScrollView
        contentContainerStyle={{
          paddingTop: insets.top + 12,
          paddingBottom: insets.bottom + 24,
          paddingHorizontal: 16,
        }}>
        <View style={{ gap: 20, marginBottom: 20 }}>
          <CircleButton icon="chevron.down" label="Fechar" onPress={onClose} />
          <Text style={{ color: colors.tinta, fontSize: 32, fontWeight: "700" }}>Hubby</Text>
        </View>
        <Text selectable style={{ color: colors.tinta, fontSize: 17, lineHeight: 28 }}>
          {text}
        </Text>
        <Results
          resultados={resultados}
          onOpen={onClose}
        />
      </ScrollView>
    </View>
  );
}

/** Linhas tocáveis: título, detalhe embaixo e a seta. */
function Results({
  resultados,
  dark,
  onOpen,
}: {
  resultados?: AnswerResult[];
  /** No painel preto; senão, na tela cheia clara. */
  dark?: boolean;
  /** Antes de abrir (a tela cheia fecha pra não ficar por cima). */
  onOpen?: () => void;
}) {
  if (!resultados?.length) return null;
  const title = dark ? "#fff" : colors.tinta;
  const detail = dark ? "rgba(255,255,255,0.55)" : colors.tinta2;
  const line = dark ? "rgba(255,255,255,0.12)" : "rgba(0,0,0,0.08)";
  return (
    <View style={{ marginTop: 12 }}>
      {resultados.map((r, i) => (
        <Pressable
          key={i}
          accessibilityRole="link"
          onPress={() => {
            onOpen?.();
            router.push(r.link as Href);
          }}
          style={({ pressed }) => ({
            flexDirection: "row",
            alignItems: "center",
            gap: 12,
            paddingVertical: 10,
            borderTopWidth: i ? 1 : 0,
            borderTopColor: line,
            opacity: pressed ? 0.5 : 1,
          })}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text numberOfLines={1} style={{ color: title, fontSize: 14, fontWeight: "600" }}>
              {r.titulo}
            </Text>
            {!!r.detalhe && (
              <Text numberOfLines={3} style={{ color: detail, fontSize: 12, lineHeight: 18 }}>
                {r.detalhe}
              </Text>
            )}
          </View>
          <SymbolView name="chevron.right" size={12} weight="semibold" tintColor={detail} />
        </Pressable>
      ))}
    </View>
  );
}

function IconButton({ icon, label, onPress }: { icon: SFSymbol; label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={14}
      style={({ pressed }) => ({ opacity: pressed ? 0.4 : 1 })}>
      <SymbolView name={icon} size={ICON_SIZE} weight="semibold" tintColor="rgba(255,255,255,0.6)" />
    </Pressable>
  );
}
