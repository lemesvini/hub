import type { DeckItem } from "@/components/action-deck";
import { router } from "expo-router";
import { FakeCallDescription, FakeCallTitle } from "./components/deck-title";
import { cancelActive, openTimerPicker, scheduleIn, useFakeCall } from "./fake-call-store";

/**
 * Item do deck. ← Timer (troca o deck pelo seletor de minutos; vira Cancelar
 * com chamada agendada) · ↓ Ligar em 10s · → Contatos.
 * A chamada é sempre do contato padrão.
 */
export function useFakeCallItem(): DeckItem {
  const { active } = useFakeCall();
  return {
    key: "fake-call",
    title: FakeCallTitle,
    description: FakeCallDescription,
    image: require("../../../assets/nokia-girando.gif"),
    imageScale: 1.25,
    imageOffsetY: 12,
    buttons: [
      active
        ? { position: "left", icon: "xmark", title: "Cancelar", onPress: () => void cancelActive() }
        : { position: "left", icon: "timer", title: "Timer", onPress: openTimerPicker },
      { position: "down", icon: "phone.fill", title: "Ligar em 10s", onPress: () => void scheduleIn(10_000) },
      { position: "right", icon: "person.2.fill", title: "Contatos", onPress: () => router.push("/fake-call") },
    ],
  };
}
