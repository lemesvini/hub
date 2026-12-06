import type { DeckItem } from "@/components/action-deck";
import { router } from "expo-router";
import { checkPermissions, startRecording } from "./recorder/recorder-store";

/**
 * Item do deck. ↓ Gravar troca o deck pelo RecorderPanel; → abre a lista;
 * ← confere as permissões e avisa num alerta.
 */
export const voiceMemosItem: DeckItem = {
  key: "voice-memos",
  // title: "Voice Memos",
  image: require("../../../assets/voicememos.png"),
  buttons: [
    { position: "left", icon: "checkmark.shield", title: "Permissões", onPress: () => void checkPermissions() },
    { position: "right", icon: "list.bullet", title: "Memos", onPress: () => router.push("/voice-memos") },
    { position: "down", icon: "record.circle", title: "Gravar", onPress: () => void startRecording() },
  ],
};
