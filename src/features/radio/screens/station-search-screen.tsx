import { ScreenHeader } from "@/components/screen-header";
import { Text } from "@/components/text";
import { colors } from "@/theme/colors";
import { fontByWeight } from "@/theme/fonts";
import { SymbolView } from "expo-symbols";
import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, SectionList, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { searchStations, topStations } from "../api/radio-browser";
import type { Station } from "../api/types";
import { StationRow, StationSeparator } from "../components/station-row";
import { addToDial, isOnDial, removeFromDial, tuneStation } from "../radio-store";
import { useRadio } from "../use-radio";

const DEBOUNCE_MS = 350;

type Scope = "BR" | "world";

type Results = { stations: Station[]; error: string | null };

/**
 * Busca e seleção de estações. Sem termo, mostra o dial e as mais ouvidas.
 * Toque numa estação sintoniza na hora; o + / ✓ monta o dial do touchpad.
 */
export function StationSearchScreen() {
  const insets = useSafeAreaInsets();
  const { dial, current } = useRadio();
  const [query, setQuery] = useState("");
  const [scope, setScope] = useState<Scope>("BR");
  // A chave diz a que busca o resultado pertence: diferente da atual = carregando.
  const [results, setResults] = useState<(Results & { key: string }) | null>(null);

  const term = query.trim();
  const key = `${scope}:${term}`;
  const loading = results?.key !== key;

  useEffect(() => {
    let alive = true;
    const options = { countrycode: scope === "BR" ? "BR" : undefined };
    const timer = setTimeout(
      async () => {
        let next: Results;
        try {
          next = { stations: term ? await searchStations(term, options) : await topStations(options), error: null };
        } catch (error) {
          next = { stations: [], error: error instanceof Error ? error.message : "Sem conexão." };
        }
        if (alive) setResults({ ...next, key });
      },
      term ? DEBOUNCE_MS : 0,
    );
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [term, scope, key]);

  const stations = loading ? [] : (results?.stations ?? []);
  const sections = [
    ...(!term && dial.length > 0 ? [{ key: "dial", title: `No dial · ${dial.length}`, data: dial as Station[] }] : []),
    {
      key: "results",
      title: term ? "Resultados" : scope === "BR" ? "Mais ouvidas no Brasil" : "Mais ouvidas no mundo",
      data: stations,
    },
  ];

  return (
    <View style={{ flex: 1, backgroundColor: colors.papel }}>
      <SectionList
        sections={sections}
        keyExtractor={(station) => station.stationuuid}
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        stickySectionHeadersEnabled={false}
        contentContainerStyle={{
          paddingTop: insets.top + 12,
          paddingBottom: insets.bottom + 24,
          paddingHorizontal: 16,
        }}
        ListHeaderComponent={
          <View style={{ gap: 12 }}>
            <ScreenHeader title="Estações" />
            <SearchField value={query} onChange={setQuery} />
            <ScopePicker value={scope} onChange={setScope} />
          </View>
        }
        renderSectionHeader={({ section }) => (
          <Text style={{ color: colors.tinta2, fontSize: 12, fontWeight: "600", paddingTop: 24, paddingBottom: 4 }}>
            {section.title}
          </Text>
        )}
        ItemSeparatorComponent={StationSeparator}
        renderItem={({ item }) => {
          const onDial = isOnDial(item.stationuuid);
          return (
            <StationRow
              station={item}
              onDial={onDial}
              onAir={current?.stationuuid === item.stationuuid}
              onPress={() => tuneStation(item)}
              onToggleDial={() => (onDial ? removeFromDial(item.stationuuid) : addToDial(item))}
            />
          );
        }}
        ListFooterComponent={
          loading ? (
            <ActivityIndicator color={colors.tinta2} style={{ marginTop: 24 }} />
          ) : results?.error || stations.length === 0 ? (
            <Text style={{ color: colors.tinta2, fontSize: 13, marginTop: 16, textAlign: "center" }}>
              {results?.error ?? "Nenhuma estação encontrada."}
            </Text>
          ) : undefined
        }
      />
    </View>
  );
}

function SearchField({ value, onChange }: { value: string; onChange: (text: string) => void }) {
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        height: 44,
        paddingHorizontal: 14,
        borderRadius: 22,
        backgroundColor: "#fff",
      }}>
      <SymbolView name="magnifyingglass" size={16} tintColor={colors.tinta2} />
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder="nome ou gênero"
        placeholderTextColor={colors.tinta3}
        autoCorrect={false}
        autoCapitalize="none"
        returnKeyType="search"
        clearButtonMode="while-editing"
        style={{ flex: 1, color: colors.tinta, fontSize: 14, fontFamily: fontByWeight["400"] }}
      />
    </View>
  );
}

const SCOPES: { value: Scope; label: string }[] = [
  { value: "BR", label: "Brasil" },
  { value: "world", label: "Mundo" },
];

function ScopePicker({ value, onChange }: { value: Scope; onChange: (scope: Scope) => void }) {
  return (
    <View style={{ flexDirection: "row", gap: 8 }}>
      {SCOPES.map((scope) => {
        const selected = scope.value === value;
        return (
          <Pressable
            key={scope.value}
            onPress={() => onChange(scope.value)}
            style={{
              paddingHorizontal: 14,
              height: 32,
              borderRadius: 16,
              justifyContent: "center",
              backgroundColor: selected ? colors.tinta : "transparent",
              borderWidth: selected ? 0 : 1,
              borderColor: colors.tinta3,
            }}>
            <Text style={{ color: selected ? colors.papel : colors.tinta2, fontSize: 12, fontWeight: "500" }}>
              {scope.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
