import { CircleButton } from "@/components/screen-header";
import { Text } from "@/components/text";
import { colors } from "@/theme/colors";
import { SymbolView, type SFSymbol } from "expo-symbols";
import { useState, type ComponentProps } from "react";
import { Modal, Pressable, ScrollView, View } from "react-native";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { closeAnswer } from "../hubby-store";

const ICON_SIZE = 16;

/**
 * Resposta longa dentro do painel preto (que cresce até o tamanho do deck):
 * tela cheia e fechar nos cantos da linha dos olhos, e o texto rolando embaixo.
 */
export function AnswerPanel({
  text,
  faceCenter,
  textTop,
  textRight,
  pointerEvents,
  style,
}: {
  text: string;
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
      </ScrollView>

      <Modal visible={full} animationType="slide" presentationStyle="fullScreen" onRequestClose={() => setFull(false)}>
        <FullAnswer text={text} onClose={() => setFull(false)} />
      </Modal>
    </Animated.View>
  );
}

function FullAnswer({ text, onClose }: { text: string; onClose: () => void }) {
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
      </ScrollView>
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
