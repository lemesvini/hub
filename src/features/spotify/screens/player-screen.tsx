import { Text } from "@/components/text";
import { Image } from "expo-image";
import { router, useFocusEffect } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useCallback, useState, type ReactNode } from "react";
import { ActivityIndicator, Pressable, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { PlaybackState } from "../api/types";
import { login } from "../auth/auth";
import { DeviceList } from "../components/device-list";
import { IconButton } from "../components/icon-button";
import { ProgressBar } from "../components/progress-bar";
import { coverOf, deviceIcon, subtitleOf } from "../format";
import {
  playOn,
  refreshDevices,
  skipNext,
  skipPrevious,
  startPolling,
  stopPolling,
  togglePlay,
} from "../player/player-store";
import { usePlayer } from "../player/use-player";

const DIM = "rgba(255,255,255,0.55)";
const PAD_V = 40;

/**
 * Player do Spotify no estilo do StandBy: fundo preto, capa à esquerda e, à
 * direita, faixa, ⏮ ⏯ ⏭ e progresso. Sempre em paisagem (a rota trava a
 * orientação no _layout e acompanha o giro entre os dois lados).
 */
export function PlayerScreen() {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const player = usePlayer();
  const [picking, setPicking] = useState(false);

  // Só consulta o Spotify com a tela aberta.
  useFocusEffect(
    useCallback(() => {
      startPolling();
      return stopPolling;
    }, []),
  );

  const playback = player.playback;
  // Capa quadrada com a altura livre, sem passar de 40% da largura.
  const coverSize = Math.max(0, Math.min(height - 2 * PAD_V, width * 0.4));

  return (
    <View
      style={{
        flex: 1,
        backgroundColor: "#000",
        flexDirection: "row",
        alignItems: "center",
        gap: 44,
        // Em paisagem a Dynamic Island fica num dos lados.
        paddingLeft: Math.max(insets.left, 24) + 16,
        paddingRight: Math.max(insets.right, 24) + 16,
      }}>
      {player.status === "loading" ? (
        <Centered>
          <ActivityIndicator color="#fff" />
        </Centered>
      ) : player.needsLogin ? (
        <LoginPrompt />
      ) : (
        <>
          <Cover url={coverOf(playback?.item)} size={coverSize} />
          <View style={{ flex: 1, height: coverSize, justifyContent: "space-between" }}>
            <TopBar
              playback={playback}
              onDevices={() => {
                setPicking(true);
                void refreshDevices();
              }}
            />
            {playback?.item && !picking ? (
              <NowPlaying playback={playback} />
            ) : (
              <ChooseDevice
                title={playback ? "Tocar em" : "Nada tocando"}
                onClose={playback ? () => setPicking(false) : undefined}
                onSelect={(id) => {
                  setPicking(false);
                  void playOn(id);
                }}
              />
            )}
          </View>
        </>
      )}

      {player.error && (
        <View
          pointerEvents="none"
          style={{ position: "absolute", bottom: Math.max(insets.bottom, 12), left: 0, right: 0, alignItems: "center" }}>
          <Text style={{ color: DIM, fontSize: 12 }}>{player.error}</Text>
        </View>
      )}
    </View>
  );
}

function Centered({ children }: { children: ReactNode }) {
  return <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 16 }}>{children}</View>;
}

function Cover({ url, size }: { url?: string; size: number }) {
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: 20,
        borderCurve: "continuous",
        overflow: "hidden",
        backgroundColor: "#1C1C1E",
        alignItems: "center",
        justifyContent: "center",
      }}>
      {url ? (
        <Image source={{ uri: url }} style={{ width: "100%", height: "100%" }} contentFit="cover" transition={200} />
      ) : (
        <SymbolView name="music.note" size={64} weight="medium" tintColor="rgba(255,255,255,0.3)" />
      )}
    </View>
  );
}

/** Aparelho (toque pra trocar) à esquerda, fechar à direita. Discretos, como no StandBy. */
function TopBar({ playback, onDevices }: { playback: PlaybackState | null; onDevices: () => void }) {
  const device = playback?.device;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
      {device ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Tocando em ${device.name}. Trocar aparelho`}
          onPress={onDevices}
          hitSlop={12}
          style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 8, opacity: pressed ? 0.5 : 1 })}>
          <SymbolView name={deviceIcon(device.type)} size={18} weight="medium" tintColor={DIM} />
          <Text numberOfLines={1} style={{ color: DIM, fontSize: 11, maxWidth: 180 }}>
            {device.name}
          </Text>
        </Pressable>
      ) : (
        <View />
      )}
      <IconButton icon="xmark" label="Fechar player" size={18} color={DIM} onPress={() => router.back()} />
    </View>
  );
}

function NowPlaying({ playback }: { playback: PlaybackState }) {
  const item = playback.item!;
  const disallows = playback.actions.disallows ?? {};

  return (
    <>
      <View style={{ alignItems: "center", gap: 6 }}>
        <Text numberOfLines={1} style={{ color: "#fff", fontSize: 26, fontWeight: "700" }}>
          {item.name}
        </Text>
        <Text numberOfLines={1} style={{ color: DIM, fontSize: 15 }}>
          {subtitleOf(item)}
        </Text>
      </View>

      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 56 }}>
        <IconButton icon="backward.fill" label="Anterior" size={34} disabled={disallows.skipping_prev} onPress={skipPrevious} />
        <IconButton
          icon={playback.is_playing ? "pause.fill" : "play.fill"}
          label={playback.is_playing ? "Pausar" : "Tocar"}
          size={46}
          disabled={playback.is_playing ? disallows.pausing : disallows.resuming}
          onPress={togglePlay}
        />
        <IconButton icon="forward.fill" label="Próxima" size={34} disabled={disallows.skipping_next} onPress={skipNext} />
      </View>

      <ProgressBar durationMs={item.duration_ms} canSeek={!disallows.seeking} />
    </>
  );
}

function ChooseDevice({
  title,
  onSelect,
  onClose,
}: {
  title: string;
  onSelect: (deviceId: string) => void;
  onClose?: () => void;
}) {
  const { devices } = usePlayer();
  return (
    <View style={{ flex: 1, gap: 12, marginTop: 16 }}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <Text style={{ color: "#fff", fontSize: 20, fontWeight: "700" }}>{title}</Text>
        <View style={{ flexDirection: "row", gap: 20 }}>
          <IconButton icon="arrow.clockwise" label="Atualizar aparelhos" size={18} color={DIM} onPress={refreshDevices} />
          {onClose && <IconButton icon="chevron.left" label="Voltar à música" size={18} color={DIM} onPress={onClose} />}
        </View>
      </View>
      <DeviceList
        devices={devices}
        onSelect={(device) => {
          if (device.id) onSelect(device.id);
        }}
      />
    </View>
  );
}

function LoginPrompt() {
  const [busy, setBusy] = useState(false);
  return (
    <Centered>
      <Text style={{ color: "#fff", fontSize: 18, fontWeight: "700" }}>Sessão do Spotify expirou</Text>
      <Pressable
        accessibilityRole="button"
        disabled={busy}
        onPress={async () => {
          setBusy(true);
          try {
            if (await login()) {
              // Reinicia o polling, que parou ao perder a sessão.
              stopPolling();
              startPolling();
            }
          } finally {
            setBusy(false);
          }
        }}
        style={({ pressed }) => ({
          paddingHorizontal: 24,
          height: 48,
          borderRadius: 24,
          justifyContent: "center",
          backgroundColor: "#fff",
          opacity: busy ? 0.5 : pressed ? 0.7 : 1,
        })}>
        <Text style={{ color: "#000", fontSize: 14, fontWeight: "600" }}>Fazer login</Text>
      </Pressable>
    </Centered>
  );
}
