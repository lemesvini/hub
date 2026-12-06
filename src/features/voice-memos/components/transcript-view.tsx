import { Text } from "@/components/text";
import { colors } from "@/theme/colors";
import type { TranscriptWord, VoiceMemo } from "../types";

const TEXT_STYLE = { fontSize: 16, lineHeight: 28 };

type TranscriptViewProps = {
  memo: VoiceMemo;
  /** Posição do player, em segundos; a palavra desse ponto fica laranja. */
  position: number;
  /** Mostra o destaque (só depois de começar a tocar). */
  highlight: boolean;
  onSeek: (seconds: number) => void;
};

/**
 * Transcrição em que cada palavra é tocável: pula o áudio pra ela.
 * Memos sem tempo por palavra (antigos) mostram o texto simples.
 */
export function TranscriptView({ memo, position, highlight, onSeek }: TranscriptViewProps) {
  if (memo.words.length === 0) {
    return (
      <Text selectable style={[TEXT_STYLE, { color: memo.transcript ? colors.tinta : colors.tinta2 }]}>
        {memo.transcript || "Sem transcrição."}
      </Text>
    );
  }

  const current = highlight ? wordAt(memo.words, position * 1000) : -1;

  // Um Text só com as palavras aninhadas, pra quebrar linha como texto normal.
  return (
    <Text style={[TEXT_STYLE, { color: colors.tinta }]}>
      {memo.words.map((word, i) => (
        <Word key={i} word={word} first={i === 0} active={i === current} onSeek={onSeek} />
      ))}
    </Text>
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
