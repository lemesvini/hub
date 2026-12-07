import type { DeckItem } from "@/components/action-deck";
import { router } from "expo-router";
import { RadioDescription, RadioTitle } from "./components/deck-title";
import { openRadio, powerOn, stopRadio } from "./radio-store";
import { useRadio } from "./use-radio";

/**
 * Item do deck. ← Ligar/Desligar (sem sair do deck) · → abre a busca de
 * estações · ↓ troca o deck pelo painel do dial e o touchpad vira sintonia.
 */
export function useRadioItem(): DeckItem {
  const { status } = useRadio();
  const on = status === "playing" || status === "tuning";
  return {
    key: "radio",
    title: RadioTitle,
    description: RadioDescription,
    image: require("../../../assets/radio-grundig-girando.gif"),
    imageScale: 1.5,
    imageOffsetY: -30,
    buttons: [
      on
        ? { position: "left", icon: "power", title: "Desligar", onPress: stopRadio }
        : { position: "left", icon: "power", title: "Ligar", onPress: () => void powerOn() },
      { position: "right", icon: "magnifyingglass", title: "Estações", onPress: () => router.push("/radio") },
      { position: "down", icon: "dial.medium", title: "Sintonizar", onPress: () => void openRadio() },
    ],
  };
}
