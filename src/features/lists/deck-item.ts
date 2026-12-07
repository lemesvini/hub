import type { DeckButton, DeckItem } from "@/components/action-deck";
import { router } from "expo-router";
import { ListsTitle } from "./components/deck-title";
import { useLists } from "./lists-store";

export function openList(id: string) {
  router.push({ pathname: "/lists/[id]", params: { id } });
}

export function openItemEditor(listId: string, itemId = "new") {
  router.push({ pathname: "/lists/item", params: { list: listId, item: itemId } });
}

/**
 * Item do deck. ← abre a lista do atalho (Compras de início) · ↓ cria um
 * item nela (dá pra trocar de lista na tela) · → Ajustes: todas as listas,
 * criar lista e escolher o atalho.
 */
export function useListsItem(): DeckItem {
  const { lists, shortcutId } = useLists();
  const shortcut = lists.find((l) => l.id === shortcutId);
  const target = shortcut?.id ?? lists[0]?.id;

  const left: DeckButton[] = shortcut
    ? [{ position: "left", icon: shortcut.icon, title: shortcut.name, onPress: () => openList(shortcut.id) }]
    : [];

  return {
    key: "lists",
    title: ListsTitle,
    image: require("../../../assets/caderno-girando-hq.png"),
    imageScale: 1.5,
    imageOffsetY: 24,
    buttons: [
      ...left,
      {
        position: "down",
        icon: "plus",
        title: "Novo item",
        onPress: () => (target ? openItemEditor(target) : router.push("/lists")),
      },
      { position: "right", icon: "gearshape.fill", title: "Ajustes", onPress: () => router.push("/lists") },
    ],
  };
}
