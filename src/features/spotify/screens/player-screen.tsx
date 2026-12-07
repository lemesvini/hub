import { Text } from "@/components/text";
import { router, useFocusEffect, useNavigation } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ActivityIndicator, Pressable, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { PlaybackState } from "../api/types";
import { login } from "../auth/auth";
import { CD_CASE_RATIO, CdCase } from "../components/cd-case";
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
import { ScreenGuard } from "../screen-health/screen-guard";
import { useIslandSide } from "../use-island-side";

const DIM = "rgba(255,255,255,0.55)";
/** Margem até a borda da tela, igual em todos os lados. */
const MARGIN = 24;

/**
 * Player do Spotify no estilo do StandBy: fundo preto, caixinha de CD com o
 * disco girando de um lado e, do outro, faixa, ⏮ ⏯ ⏭ e progresso. Sempre em
 * paisagem (a rota trava a orientação no _layout e acompanha o giro entre os
 * dois lados).
 *
 * A caixinha fica sempre do lado oposto à Dynamic Island, e tudo tem a mesma
 * margem até a borda. A ilha ocupa só o meio da altura, então a barra de cima
 * (aparelho e fechar) e a de progresso passam por ela; só o miolo (faixa,
 * controles, lista de aparelhos) ganha o recuo extra pra não ficar embaixo dela.
 */
export function PlayerScreen() {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const island = useIslandSide();
  const player = usePlayer();
  const [picking, setPicking] = useState(false);

  // Só consulta o Spotify com a tela aberta.
  useFocusEffect(
    useCallback(() => {
      startPolling();
      return stopPolling;
    }, []),
  );

  // Ao fechar, gira pra retrato ainda aqui (com a tela toda preta) e só então
  // volta: senão o native-stack revela o deck em paisagem e gira depois.
  const navigation = useNavigation();
  const [closing, setClosing] = useState(false);
  const wentBack = useRef(false);
  const close = useCallback(() => {
    setClosing(true);
    navigation.setOptions({ orientation: "portrait" });
  }, [navigation]);

  useEffect(() => {
    if (!closing) return;
    const back = () => {
      if (wentBack.current) return;
      wentBack.current = true;
      router.back();
    };
    if (height > width) return back();
    // Recuo caso o giro não aconteça (ou não mude as dimensões).
    const t = setTimeout(back, 800);
    return () => clearTimeout(t);
  }, [closing, width, height]);

  const playback = player.playback;
  // Caixinha com toda a altura menos as margens, sem passar de metade da largura.
  const caseHeight = Math.max(0, Math.min(height - 2 * MARGIN, (width * 0.5) / CD_CASE_RATIO));
  const islandInset = Math.max(insets.left, insets.right, MARGIN);
  // Recuo extra do miolo, além da margem, pra fugir da ilha. Dos dois lados,
  // pra faixa e controles continuarem centralizados com a barra de progresso.
  const middleInset = islandInset - MARGIN;
  // Sem saber o lado da ilha (logo ao abrir, ou build sem o módulo), a
  // caixinha também recua, porque a ilha pode estar do lado dela.
  const caseSide = island ? MARGIN : islandInset;

  if (closing) return <View style={{ flex: 1, backgroundColor: "#000" }} />;

  return (
    <ScreenGuard>
    <View
      style={{
        flex: 1,
        backgroundColor: "#000",
        // Ilha à esquerda: caixinha vai pra direita.
        flexDirection: island === "left" ? "row-reverse" : "row",
        alignItems: "center",
        gap: 2 * MARGIN,
        paddingLeft: island === "left" ? MARGIN : caseSide,
        paddingRight: island === "left" ? caseSide : MARGIN,
      }}>
      {player.status === "loading" ? (
        <Centered>
          <ActivityIndicator color="#fff" />
        </Centered>
      ) : player.needsLogin ? (
        <LoginPrompt />
      ) : (
        <>
          <CdCase url={coverOf(playback?.item)} height={caseHeight} spinning={!!playback?.is_playing} />
          <View style={{ flex: 1, height: caseHeight, justifyContent: "space-between" }}>
            <TopBar
              playback={playback}
              onClose={close}
              onDevices={() => {
                setPicking(true);
                void refreshDevices();
              }}
            />
            {playback?.item && !picking ? (
              <NowPlaying playback={playback} inset={middleInset} />
            ) : (
              <ChooseDevice
                inset={middleInset}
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
    </ScreenGuard>
  );
}

function Centered({ children }: { children: ReactNode }) {
  return <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 16 }}>{children}</View>;
}

/** Aparelho (toque pra trocar) à esquerda, fechar à direita. Discretos, como no StandBy. */
function TopBar({
  playback,
  onDevices,
  onClose,
}: {
  playback: PlaybackState | null;
  onDevices: () => void;
  onClose: () => void;
}) {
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
      <IconButton icon="xmark" label="Fechar player" size={18} color={DIM} onPress={onClose} />
    </View>
  );
}

/** `inset` recua faixa e controles da ilha; o progresso vai de borda a borda. */
function NowPlaying({ playback, inset }: { playback: PlaybackState; inset: number }) {
  const item = playback.item!;
  const disallows = playback.actions.disallows ?? {};

  return (
    <>
      <View style={{ alignItems: "center", gap: 6, paddingHorizontal: inset }}>
        <Text numberOfLines={1} style={{ color: "#fff", fontSize: 26, fontWeight: "700" }}>
          {item.name}
        </Text>
        <Text numberOfLines={1} style={{ color: DIM, fontSize: 15 }}>
          {subtitleOf(item)}
        </Text>
      </View>

      <View
        style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 56, paddingHorizontal: inset }}>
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
  inset,
  onSelect,
  onClose,
}: {
  title: string;
  /** Recuo da ilha: a lista ocupa o meio da altura, onde ela fica. */
  inset: number;
  onSelect: (deviceId: string) => void;
  onClose?: () => void;
}) {
  const { devices } = usePlayer();
  return (
    <View style={{ flex: 1, gap: 12, marginTop: 16, paddingHorizontal: inset }}>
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
