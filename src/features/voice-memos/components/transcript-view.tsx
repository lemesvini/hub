import { Text } from "@/components/text";
import { colors } from "@/theme/colors";
import { useMemo } from "react";
import { View } from "react-native";
import { assignSpeakers, speakerLabel } from "../diarization/assign";
import type { TranscriptWord, VoiceMemo } from "../types";

const TEXT_STYLE = { fontSize: 16, lineHeight: 28 };
const LABEL_STYLE = { fontSize: 12, fontWeight: "600", color: colors.tinta2 } as const;

type TranscriptViewProps = {
  memo: VoiceMemo;
  /** Posição do player, em segundos; a palavra desse ponto fica laranja. */
  position: number;
  /** Mostra o destaque (só depois de começar a tocar). */
  highlight: boolean;
  onSeek: (seconds: number) => void;
  /** Separa por pessoa; false mostra o texto corrido. */
  bySpeaker: boolean;
};

/**
 * Transcrição em que cada palavra é tocável: pula o áudio pra ela.
 * Memos sem tempo por palavra (antigos) mostram o texto simples.
 */
export function TranscriptView({ memo, position, highlight, onSeek, bySpeaker }: TranscriptViewProps) {
  // Com 2+ pessoas, um bloco por turno; senão (ou ainda sem trechos), como antes.
  const turns = useMemo(
    () => (bySpeaker ? assignSpeakers(memo.words, memo.speakers) : null),
    [bySpeaker, memo.words, memo.speakers],
  );

  if (memo.words.length === 0) {
    return (
      <Text selectable style={[TEXT_STYLE, { color: memo.transcript ? colors.tinta : colors.tinta2 }]}>
        {memo.transcript || "Sem transcrição."}
      </Text>
    );
  }

  const current = highlight ? wordAt(memo.words, position * 1000) : -1;
  const pending = memo.diarization === "pending" && (
    <Text style={[LABEL_STYLE, { fontWeight: "400", marginBottom: 8 }]}>separando vozes…</Text>
  );

  if (!turns) {
    // Um Text só com as palavras aninhadas, pra quebrar linha como texto normal.
    return (
      <View>
        {pending}
        <Text style={[TEXT_STYLE, { color: colors.tinta }]}>
          {memo.words.map((word, i) => (
            <Word key={i} word={word} first={i === 0} active={i === current} onSeek={onSeek} />
          ))}
        </Text>
      </View>
    );
  }

  return (
    <View style={{ gap: 16 }}>
      {turns.map((turn) => (
        <View key={turn.words[0].index}>
          <Text style={LABEL_STYLE}>{speakerLabel(turn.speaker)}</Text>
          <Text style={[TEXT_STYLE, { color: colors.tinta }]}>
            {turn.words.map(({ word, index }, i) => (
              <Word key={index} word={word} first={i === 0} active={index === current} onSeek={onSeek} />
            ))}
          </Text>
        </View>
      ))}
    </View>
  );
}

function Word({
  word,
  first,
  active,
  onSeek,
}: {
  word: TranscriptWord;
  first: boolean;
  active: boolean;
  onSeek: (seconds: number) => void;
}) {
  return (
    <>
      {first ? "" : " "}
      <Text
        onPress={() => onSeek(word.startMs / 1000)}
        style={active ? { color: colors.laranja } : undefined}>
        {word.text}
      </Text>
    </>
  );
}

// Última palavra que já começou (busca binária: as palavras vêm em ordem).
function wordAt(words: TranscriptWord[], ms: number) {
  let low = 0;
  let high = words.length - 1;
  let found = -1;
  while (low <= high) {
    const mid = (low + high) >> 1;
    if (words[mid].startMs <= ms) {
      found = mid;
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }
  return found;
}
