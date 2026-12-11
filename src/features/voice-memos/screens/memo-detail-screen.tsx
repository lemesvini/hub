import { Text } from "@/components/text";
import { colors } from "@/theme/colors";
import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from "expo-audio";
import { router, useLocalSearchParams } from "expo-router";
import { SymbolView, type SFSymbol } from "expo-symbols";
import { useEffect, useMemo, useRef, useState } from "react";
import { Alert, Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { CircleButton, ScreenHeader } from "@/components/screen-header";
import { HubbySummary } from "../components/hubby-summary";
import { Scrubber } from "../components/scrubber";
import { assignSpeakers } from "../diarization/assign";
import { subscribeDiarization } from "../diarization/diarization-queue";
import { TranscriptView } from "../components/transcript-view";
import { formatDate } from "../format";
import { showExportMenu } from "../share";
import { deleteMemo, getMemoSync } from "../storage/db";
import { audioFile } from "../storage/files";
import type { VoiceMemo } from "../types";

export function MemoDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  // Leitura síncrona de uma linha: o player já nasce com a fonte certa.
  const [memo, setMemo] = useState(() => getMemoSync(id));
  const insets = useSafeAreaInsets();

  // A separação de falantes terminou: relê o memo. O áudio não muda, então o
  // player continua o mesmo.
  useEffect(
    () =>
      subscribeDiarization((done) => {
        if (done === id) setMemo(getMemoSync(id));
      }),
    [id],
  );

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.papel }}
      contentContainerStyle={{
        paddingTop: insets.top + 12,
        paddingBottom: insets.bottom + 24,
        paddingHorizontal: 16,
      }}>
      {memo ? (
        <MemoDetail memo={memo} />
      ) : (
        <>
          <ScreenHeader title="Memo" />
          <Text style={{ color: colors.tinta2, fontSize: 14 }}>Esse memo não existe mais.</Text>
        </>
      )}
    </ScrollView>
  );
}

function MemoDetail({ memo }: { memo: VoiceMemo }) {
  // Atualiza o status a cada 100 ms (padrão 500) pra linha de progresso andar suave.
  const player = useAudioPlayer({ uri: audioFile(memo.audioFile).uri }, { updateInterval: 100 });
  const status = useAudioPlayerStatus(player);
  const duration = status.duration || memo.durationMs / 1000;

  // Opção do menu: por pessoa ou texto corrido. Só aparece com 2+ vozes.
  const [bySpeaker, setBySpeaker] = useState(true);
  const [menuOpen, setMenuOpen] = useState(false);
  const hasSpeakers = useMemo(
    () => assignSpeakers(memo.words, memo.speakers) !== null,
    [memo.words, memo.speakers],
  );

  // Veio de uma busca do Hubby (?t=segundos): já fica no trecho achado.
  const { t } = useLocalSearchParams<{ t?: string }>();
  const startAt = Number(t);
  const jumped = useRef(false);
  useEffect(() => {
    if (jumped.current || !status.isLoaded) return;
    jumped.current = true;
    if (startAt > 0) player.seekTo(startAt).catch(() => {});
  }, [status.isLoaded, startAt, player]);

  useEffect(() => {
    // Toca mesmo com o iPhone no silencioso.
    setAudioModeAsync({ playsInSilentMode: true }).catch(() => {});
  }, []);

  function togglePlay() {
    if (status.playing) {
      player.pause();
      return;
    }
    // Terminou: volta pro começo antes de tocar de novo.
    if (status.currentTime >= duration - 0.1) player.seekTo(0);
    player.play();
  }

  // Linha: só muda a posição (se estava tocando, continua tocando).
  function seek(seconds: number) {
    player.seekTo(seconds).catch(() => {});
  }

  // Palavra: pula pra ela e toca, que é o que se quer ao tocar num trecho.
  function seekAndPlay(seconds: number) {
    seek(seconds);
    if (!status.playing) player.play();
  }

  function confirmDelete() {
    Alert.alert("Apagar memo?", "O áudio e a transcrição serão apagados.", [
      { text: "Cancelar", style: "cancel" },
      {
        text: "Apagar",
        style: "destructive",
        onPress: async () => {
          player.pause();
          await deleteMemo(memo);
          router.back();
        },
      },
    ]);
  }

  return (
    <>
      <ScreenHeader
        title={formatDate(memo.createdAt)}
        right={
          <View style={{ flexDirection: "row", gap: 8 }}>
            <CircleButton
              icon={menuOpen ? "xmark" : "ellipsis"}
              label={menuOpen ? "Fechar opções" : "Mais opções"}
              onPress={() => setMenuOpen((open) => !open)}
            />
            <CircleButton
              icon={status.playing ? "pause.fill" : "play.fill"}
              label={status.playing ? "Pausar" : "Tocar"}
              color={colors.laranja}
              onPress={togglePlay}
            />
          </View>
        }
        menu={
          menuOpen && (
            <View>
              {hasSpeakers && (
                <MenuItem
                  icon={bySpeaker ? "person.2.slash" : "person.2"}
                  label={bySpeaker ? "Juntar vozes" : "Separar vozes"}
                  onPress={() => setBySpeaker((on) => !on)}
                />
              )}
              <MenuItem icon="square.and.arrow.up" label="Exportar" onPress={() => showExportMenu(memo)} />
              <MenuItem icon="trash" label="Apagar" onPress={confirmDelete} />
            </View>
          )
        }
      />

      <View style={{ marginTop: -8 }}>
        <Scrubber position={status.currentTime} duration={duration} onSeek={seek} />
      </View>

      <View style={{ marginTop: 24 }}>
        <HubbySummary memo={memo} />
      </View>

      <View style={{ marginTop: 24 }}>
        <TranscriptView
          memo={memo}
          position={status.currentTime}
          highlight={status.playing || status.currentTime > 0}
          onSeek={seekAndPlay}
          bySpeaker={bySpeaker}
        />
      </View>
    </>
  );
}

/** Opção do menu do topo: ícone e texto, sem fundo nem borda. */
function MenuItem({ icon, label, onPress }: { icon: SFSymbol; label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: 16,
        minHeight: 52,
        opacity: pressed ? 0.6 : 1,
      })}>
      <SymbolView name={icon} size={24} weight="semibold" tintColor={colors.tinta} style={{ width: 32, height: 28 }} />
      <Text style={{ color: colors.tinta, fontSize: 18, fontWeight: "600" }}>{label}</Text>
    </Pressable>
  );
}
