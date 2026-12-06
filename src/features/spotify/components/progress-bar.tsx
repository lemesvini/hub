import { Text } from "@/components/text";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { formatTime } from "../format";
import { useProgress } from "../player/use-player";
import { seekTo } from "../player/player-store";

const TRACK = 5;

/** Barra de progresso com tempos. Toque num ponto da barra pra pular pra ele. */
export function ProgressBar({ durationMs, canSeek }: { durationMs: number; canSeek: boolean }) {
  const progress = useProgress();
  const [width, setWidth] = useState(0);
  const ratio = durationMs > 0 ? Math.min(progress / durationMs, 1) : 0;

  return (
    <View style={{ gap: 6 }}>
      <Pressable
        accessibilityRole="adjustable"
        accessibilityLabel="Progresso"
        accessibilityValue={{ text: `${formatTime(progress)} de ${formatTime(durationMs)}` }}
        disabled={!canSeek || width === 0}
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        onPress={(e) => seekTo((e.nativeEvent.locationX / width) * durationMs)}
        // Área de toque bem maior que a barra fina.
        style={{ height: 24, justifyContent: "center" }}>
        <View style={{ height: TRACK, borderRadius: TRACK / 2, backgroundColor: "rgba(255,255,255,0.18)" }}>
          <View
            style={{
              width: `${ratio * 100}%`,
              height: "100%",
              borderRadius: TRACK / 2,
              backgroundColor: "#fff",
            }}
          />
        </View>
      </Pressable>
      <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
        <Text style={timeStyle}>{formatTime(progress)}</Text>
        <Text style={timeStyle}>-{formatTime(durationMs - progress)}</Text>
      </View>
    </View>
  );
}

const timeStyle = {
  color: "rgba(255,255,255,0.55)",
  fontSize: 11,
  fontVariant: ["tabular-nums" as const],
};
