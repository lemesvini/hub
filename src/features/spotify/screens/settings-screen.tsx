import { ScreenHeader } from "@/components/screen-header";
import { Text } from "@/components/text";
import { colors } from "@/theme/colors";
import { Image } from "expo-image";
import { useEffect, useState, type ReactNode } from "react";
import { ActivityIndicator, Alert, Pressable, ScrollView, Switch, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { getCurrentUser, type SpotifyUser } from "../api/user";
import { login, logout } from "../auth/auth";
import { useSpotifyLoggedIn } from "../player/use-player";
import { OPTIONS, setScreenHealth, useScreenHealth } from "../screen-health/settings";

/** Configurações do Spotify: perfil, sair e saúde da tela do player. */
export function SettingsScreen() {
  const insets = useSafeAreaInsets();
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.papel }}
      contentContainerStyle={{ paddingTop: insets.top + 12, paddingBottom: insets.bottom + 24, paddingHorizontal: 16, gap: 28 }}>
      <ScreenHeader title="Configurações" />
      <Profile />
      <ScreenHealthSection />
    </ScrollView>
  );
}

function Profile() {
  const loggedIn = useSpotifyLoggedIn();
  const [user, setUser] = useState<SpotifyUser | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Ao deslogar, o perfil antigo só fica escondido (a tela olha `loggedIn` primeiro).
  useEffect(() => {
    if (!loggedIn) return;
    let alive = true;
    getCurrentUser()
      .then((u) => {
        if (!alive) return;
        setUser(u);
        setError(null);
      })
      .catch((e) => alive && setError(e instanceof Error ? e.message : "Não foi possível ler o perfil."));
    return () => {
      alive = false;
    };
  }, [loggedIn]);

  function signOut() {
    Alert.alert("Sair do Spotify?", undefined, [
      { text: "Cancelar", style: "cancel" },
      { text: "Sair", style: "destructive", onPress: logout },
    ]);
  }

  async function signIn() {
    try {
      await login();
    } catch (e) {
      Alert.alert("Spotify", e instanceof Error ? e.message : "Não foi possível entrar.");
    }
  }

  return (
    <Section title="Perfil">
      <Card>
        {!loggedIn ? (
          <Text style={{ color: colors.tinta2, fontSize: 13 }}>Nenhuma conta conectada.</Text>
        ) : error ? (
          <Text style={{ color: colors.tinta2, fontSize: 13 }}>{error}</Text>
        ) : !user ? (
          <ActivityIndicator color={colors.tinta} />
        ) : (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
            <Image
              source={user.images?.[0]?.url}
              style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: colors.areia }}
            />
            <View style={{ flex: 1, gap: 4 }}>
              <Text numberOfLines={1} style={{ color: colors.tinta, fontSize: 17, fontWeight: "700" }}>
                {user.display_name || user.id}
              </Text>
              <Text style={{ color: colors.tinta2, fontSize: 12 }}>
                {user.product === "premium" ? "Premium" : user.product ? "Gratuito" : user.id}
              </Text>
            </View>
          </View>
        )}
      </Card>
      {loggedIn ? (
        <PillButton label="Sair" color={colors.laranja} onPress={signOut} />
      ) : (
        <PillButton label="Fazer login" onPress={() => void signIn()} />
      )}
    </Section>
  );
}

function ScreenHealthSection() {
  const h = useScreenHealth();
  return (
    <Section
      title="Saúde da tela"
      hint="A tela do iPhone é OLED: imagem parada por horas pode deixar marcas (burn-in). Os tempos contam a partir do último toque no player.">
      <Card>
        <Toggle
          label="Manter tela ligada"
          hint="O iPhone não bloqueia sozinho com o player aberto."
          value={h.keepAwake}
          onValueChange={(keepAwake) => setScreenHealth({ keepAwake })}
        />
        <Divider />
        <Toggle
          label="Pixel shift"
          hint="Move o player alguns pixels a cada minuto. Não dá pra perceber."
          value={h.pixelShift}
          onValueChange={(pixelShift) => setScreenHealth({ pixelShift })}
        />
        <Divider />
        <Choice
          label="Escurecer após"
          options={OPTIONS.dimAfter}
          value={h.dimAfter}
          onChange={(dimAfter) => setScreenHealth({ dimAfter })}
        />
        <Divider />
        <Choice
          label="Modo descanso após"
          hint="Tela preta com um relógio pequeno que muda de lugar."
          options={OPTIONS.restAfter}
          value={h.restAfter}
          onChange={(restAfter) => setScreenHealth({ restAfter })}
        />
        <Divider />
        <Choice
          label="Liberar bloqueio após"
          hint="Para de segurar a tela, e o iPhone bloqueia no tempo normal dele."
          options={OPTIONS.sleepAfter}
          value={h.sleepAfter}
          disabled={!h.keepAwake}
          onChange={(sleepAfter) => setScreenHealth({ sleepAfter })}
        />
      </Card>
    </Section>
  );
}

function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <View style={{ gap: 10 }}>
      <Text style={{ color: colors.tinta, fontSize: 13, fontWeight: "600" }}>{title}</Text>
      {children}
      {!!hint && <Text style={{ color: colors.tinta2, fontSize: 11, lineHeight: 16 }}>{hint}</Text>}
    </View>
  );
}

function Card({ children }: { children: ReactNode }) {
  return <View style={{ backgroundColor: "#fff", borderRadius: 16, padding: 16, gap: 14 }}>{children}</View>;
}

function Divider() {
  return <View style={{ height: 1, backgroundColor: colors.papel }} />;
}

function Label({ label, hint }: { label: string; hint?: string }) {
  return (
    <View style={{ flex: 1, gap: 4 }}>
      <Text style={{ color: colors.tinta, fontSize: 13, fontWeight: "600" }}>{label}</Text>
      {!!hint && <Text style={{ color: colors.tinta2, fontSize: 11, lineHeight: 15 }}>{hint}</Text>}
    </View>
  );
}

function Toggle({
  label,
  hint,
  value,
  onValueChange,
}: {
  label: string;
  hint?: string;
  value: boolean;
  onValueChange: (v: boolean) => void;
}) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
      <Label label={label} hint={hint} />
      <Switch value={value} onValueChange={onValueChange} trackColor={{ true: colors.laranja }} />
    </View>
  );
}

function formatMinutes(m: number | null) {
  if (m == null) return "Nunca";
  return m >= 60 ? `${m / 60} h` : `${m} min`;
}

function Choice({
  label,
  hint,
  options,
  value,
  disabled,
  onChange,
}: {
  label: string;
  hint?: string;
  options: readonly (number | null)[];
  value: number | null;
  disabled?: boolean;
  onChange: (v: number | null) => void;
}) {
  return (
    <View style={{ gap: 10, opacity: disabled ? 0.4 : 1 }}>
      <Label label={label} hint={hint} />
      <View style={{ flexDirection: "row", gap: 8 }}>
        {options.map((option) => {
          const selected = option === value;
          return (
            <Pressable
              key={String(option)}
              accessibilityRole="button"
              accessibilityState={{ selected, disabled }}
              disabled={disabled}
              onPress={() => onChange(option)}
              style={({ pressed }) => ({
                flex: 1,
                height: 36,
                borderRadius: 18,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: selected ? colors.tinta : colors.papel,
                opacity: pressed ? 0.6 : 1,
              })}>
              <Text style={{ color: selected ? colors.papel : colors.tinta, fontSize: 11, fontWeight: "600" }}>
                {formatMinutes(option)}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function PillButton({ label, onPress, color = colors.tinta }: { label: string; onPress: () => void; color?: string }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => ({
        height: 48,
        borderRadius: 24,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: color,
        opacity: pressed ? 0.7 : 1,
      })}>
      <Text style={{ color: colors.papel, fontSize: 14, fontWeight: "600" }}>{label}</Text>
    </Pressable>
  );
}
