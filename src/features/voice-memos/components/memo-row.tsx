import { Text } from "@/components/text";
import { colors } from "@/theme/colors";
import { Pressable, StyleSheet, View } from "react-native";
import { formatDate, formatDuration } from "../format";
import type { VoiceMemo } from "../types";

export function MemoRow({ memo, onPress }: { memo: VoiceMemo; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => ({ paddingVertical: 18, gap: 6, opacity: pressed ? 0.5 : 1 })}>
      <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
        <Text style={{ color: colors.tinta, fontSize: 14, fontWeight: "600" }}>{formatDate(memo.createdAt)}</Text>
        <Text style={{ color: colors.tinta2, fontSize: 14, fontVariant: ["tabular-nums"] }}>
          {formatDuration(memo.durationMs)}
        </Text>
      </View>
      {!!memo.transcript && (
        <Text numberOfLines={2} style={{ color: colors.tinta2, fontSize: 13, lineHeight: 20 }}>
          {memo.transcript}
        </Text>
      )}
    </Pressable>
  );
}

export function MemoSeparator() {
  return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: colors.tinta3 }} />;
}
