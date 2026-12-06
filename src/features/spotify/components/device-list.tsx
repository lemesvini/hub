import { Text } from "@/components/text";
import { SymbolView } from "expo-symbols";
import { Pressable, ScrollView, View } from "react-native";
import type { Device } from "../api/types";
import { deviceIcon } from "../format";

type Props = {
  devices: Device[];
  onSelect: (device: Device) => void;
};

/** Aparelhos onde dá pra tocar. O ativo fica em destaque (branco). */
export function DeviceList({ devices, onSelect }: Props) {
  if (devices.length === 0) {
    return (
      <Text style={{ color: "rgba(255,255,255,0.6)", fontSize: 13, lineHeight: 20 }}>
        Nenhum aparelho encontrado. Abra o Spotify no computador, numa caixa de som ou neste
        iPhone e atualize.
      </Text>
    );
  }

  return (
    <ScrollView style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 8 }}>
      {devices.map((device) => {
        const usable = !!device.id && !device.is_restricted;
        return (
          <Pressable
            key={device.id ?? device.name}
            accessibilityRole="button"
            accessibilityState={{ disabled: !usable, selected: device.is_active }}
            disabled={!usable}
            onPress={() => onSelect(device)}
            style={({ pressed }) => ({
              flexDirection: "row",
              alignItems: "center",
              gap: 12,
              paddingHorizontal: 16,
              paddingVertical: 12,
              borderRadius: 18,
              borderCurve: "continuous",
              backgroundColor: device.is_active ? "#fff" : "rgba(255,255,255,0.08)",
              opacity: !usable ? 0.4 : pressed ? 0.7 : 1,
            })}>
            <SymbolView
              name={deviceIcon(device.type)}
              size={18}
              weight="semibold"
              tintColor={device.is_active ? "#000" : "#fff"}
            />
            <Text
              numberOfLines={1}
              style={{
                flex: 1,
                color: device.is_active ? "#000" : "#fff",
                fontSize: 14,
                fontWeight: "500",
              }}>
              {device.name}
            </Text>
            {device.is_active && (
              <View>
                <SymbolView name="checkmark" size={14} weight="bold" tintColor="#000" />
              </View>
            )}
          </Pressable>
        );
      })}
    </ScrollView>
  );
}
