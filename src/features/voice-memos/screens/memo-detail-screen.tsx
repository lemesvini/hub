import { Text } from "@/components/text";
import { colors } from "@/theme/colors";
import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from "expo-audio";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { Alert, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { CircleButton, ScreenHeader } from "@/components/screen-header";
import VoiceRecorder from "../../../../modules/voice-recorder";
import { Scrubber } from "../components/scrubber";
import { TranscriptView } from "../components/transcript-view";
import { formatDate } from "../format";
import { showExportMenu } from "../share";
import { deleteMemo, getMemoSync } from "../storage/db";
import { audioFile } from "../storage/files";
import type { VoiceMemo } from "../types";

export function MemoDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  // Leitura síncrona de uma linha: o player já nasce com a fonte certa.
  const [memo] = useState(() => getMemoSync(id));
  const insets = useSafeAreaInsets();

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

  // TEMPORÁRIO (Etapa 1 da separação de falantes): testa `diarize` no aparelho.
  // Sai na Etapa 2, quando a fila passa a rodar sozinha ao salvar.
  async function testDiarize() {
    const started = Date.now();
    try {
      const segments = await VoiceRecorder.diarize(audioFile(memo.audioFile).uri);
      const seconds = ((Date.now() - started) / 1000).toFixed(1);
      const people = new Set(segments.map((s) => s.speaker)).size;
      console.log(`[voice-memos] diarize: ${seconds}s, ${people} pessoa(s)`, segments);
      Alert.alert("Separação de falantes", `${people} pessoa(s), ${segments.length} trechos em ${seconds}s`);
    } catch (error) {
      console.warn("[voice-memos] diarize falhou:", error);
      Alert.alert("Separação de falantes falhou", String(error));
    }
  }

  return (
    <>
      <ScreenHeader
        title={formatDate(memo.createdAt)}
        right={
          <View style={{ flexDirection: "row", gap: 8 }}>
            <CircleButton icon="person.2" label="Separar vozes (teste)" onPress={testDiarize} />
            <CircleButton icon="trash" label="Apagar" onPress={confirmDelete} />
            <CircleButton
              icon="square.and.arrow.up"
              label="Exportar"
              onPress={() => showExportMenu(memo)}
            />
            <CircleButton
              icon={status.playing ? "pause.fill" : "play.fill"}
              label={status.playing ? "Pausar" : "Tocar"}
              color={colors.laranja}
              onPress={togglePlay}
            />
          </View>
        }
      />

      <View style={{ marginTop: -8 }}>
        <Scrubber position={status.currentTime} duration={duration} onSeek={seek} />
      </View>

      <View style={{ marginTop: 24 }}>
        <TranscriptView
          memo={memo}
          position={status.currentTime}
          highlight={status.playing || status.currentTime > 0}
          onSeek={seekAndPlay}
        />
      </View>
    </>
  );
}
