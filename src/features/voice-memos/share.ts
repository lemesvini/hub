import { ActionSheetIOS, Share } from "react-native";
import { assignSpeakers, turnsToText } from "./diarization/assign";
import { audioFile } from "./storage/files";
import type { VoiceMemo } from "./types";

type ExportKind = "audio" | "transcript" | "both";

function exportMemo(memo: VoiceMemo, kind: ExportKind) {
  const url = audioFile(memo.audioFile).uri;
  // Com 2+ pessoas, por turnos ("Pessoa 1: …").
  const turns = assignSpeakers(memo.words, memo.speakers);
  const message = turns ? turnsToText(turns) : memo.transcript.trim();
  const content =
    kind === "audio" ? { url } : kind === "transcript" ? { message } : { url, message };
  return Share.share(content).catch(() => {});
}

/** Abre o menu de exportação. Sem transcrição, compartilha direto o áudio. */
export function showExportMenu(memo: VoiceMemo) {
  if (!memo.transcript.trim()) {
    exportMemo(memo, "audio");
    return;
  }

  const options: { label: string; kind: ExportKind }[] = [
    { label: "Áudio", kind: "audio" },
    { label: "Transcrição", kind: "transcript" },
    { label: "Áudio e transcrição", kind: "both" },
  ];

  ActionSheetIOS.showActionSheetWithOptions(
    {
      title: "Exportar memo",
      options: [...options.map((o) => o.label), "Cancelar"],
      cancelButtonIndex: options.length,
    },
    (index) => {
      const option = options[index];
      if (option) exportMemo(memo, option.kind);
    },
  );
}
