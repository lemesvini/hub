import { Text } from "@/components/text";
import { colors } from "@/theme/colors";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { FlatList, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { MemoRow, MemoSeparator } from "../components/memo-row";
import { ScreenHeader } from "../components/screen-header";
import { listMemos } from "../storage/db";
import type { VoiceMemo } from "../types";

export function MemoListScreen() {
  const insets = useSafeAreaInsets();
  const [memos, setMemos] = useState<VoiceMemo[] | null>(null);

  // Recarrega sempre que a tela volta ao foco (ex.: depois de apagar um memo).
  useFocusEffect(
    useCallback(() => {
      let alive = true;
      listMemos().then((list) => {
        if (alive) setMemos(list);
      });
      return () => {
        alive = false;
      };
    }, []),
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.papel }}>
      <FlatList
        data={memos ?? []}
        keyExtractor={(memo) => memo.id}
        contentContainerStyle={{
          paddingTop: insets.top + 12,
          paddingBottom: insets.bottom + 24,
          paddingHorizontal: 16,
        }}
        ItemSeparatorComponent={MemoSeparator}
        ListHeaderComponent={<ScreenHeader title="Memos" />}
        ListEmptyComponent={
          memos ? (
            <Text style={{ color: colors.tinta2, fontSize: 14, marginTop: 24, textAlign: "center" }}>
              Nenhum memo ainda.
            </Text>
          ) : undefined
        }
        renderItem={({ item }) => (
          <MemoRow
            memo={item}
            onPress={() => router.push({ pathname: "/voice-memos/[id]", params: { id: item.id } })}
          />
        )}
      />
    </View>
  );
}
