import { Text } from "@/components/text";
import { colors } from "@/theme/colors";
import { useRef, useState } from "react";
import { View } from "react-native";
import { GestureDetector, useCompetingGestures, usePanGesture, useTapGesture } from "react-native-gesture-handler";
import { formatDuration } from "../format";

const HIT_HEIGHT = 28; // área de toque; a linha visível é bem mais fina
const LINE = 3;
const THUMB = 12;
const THUMB_DRAGGING = 18;

const TIME_STYLE = { color: colors.tinta2, fontSize: 12, fontVariant: ["tabular-nums" as const] };

type ScrubberProps = {
  /** Posição atual, em segundos. */
  position: number;
  duration: number;
  onSeek: (seconds: number) => void;
};

/** Linha de progresso: toque pula pro ponto; arrastar mostra o tempo e pula ao soltar. */
export function Scrubber({ position, duration, onSeek }: ScrubberProps) {
  const [width, setWidth] = useState(0);
  // Posição enquanto arrasta; null = segue o player.
  const [dragging, setDragging] = useState<number | null>(null);
  const draggingRef = useRef<number | null>(null);

  const shown = dragging ?? position;
  const progress = duration > 0 ? clamp(shown / duration) : 0;

  function timeAt(x: number) {
    return width > 0 ? clamp(x / width) * duration : 0;
  }

  function drag(seconds: number | null) {
    draggingRef.current = seconds;
    setDragging(seconds);
  }

  const tap = useTapGesture({
    runOnJS: true,
    onDeactivate: (e) => {
      if (!e.canceled) onSeek(timeAt(e.x));
    },
  });

  const pan = usePanGesture({
    runOnJS: true,
    minDistance: 2,
    onActivate: (e) => drag(timeAt(e.x)),
    onUpdate: (e) => drag(timeAt(e.x)),
    onDeactivate: (e) => {
      if (!e.canceled && draggingRef.current != null) onSeek(draggingRef.current);
    },
    onFinalize: () => drag(null),
  });

  const gesture = useCompetingGestures(pan, tap);
  const thumb = dragging != null ? THUMB_DRAGGING : THUMB;

  return (
    <View style={{ gap: 4 }}>
      <GestureDetector gesture={gesture}>
        <View
          onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
          style={{ height: HIT_HEIGHT, justifyContent: "center" }}>
          <View style={{ height: LINE, borderRadius: LINE / 2, backgroundColor: "rgba(15,15,15,0.12)", overflow: "hidden" }}>
            <View style={{ width: `${progress * 100}%`, height: "100%", backgroundColor: colors.laranja }} />
          </View>
          <View
            pointerEvents="none"
            style={{
              position: "absolute",
              left: progress * width - thumb / 2,
              width: thumb,
              height: thumb,
              borderRadius: thumb / 2,
              backgroundColor: colors.laranja,
            }}
          />
        </View>
      </GestureDetector>
      <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
        <Text style={TIME_STYLE}>{formatDuration(shown * 1000)}</Text>
        <Text style={TIME_STYLE}>{formatDuration(duration * 1000)}</Text>
      </View>
    </View>
  );
}

function clamp(t: number) {
  return Math.min(Math.max(t, 0), 1);
}
