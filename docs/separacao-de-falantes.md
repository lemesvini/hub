# Separação de falantes nos voice memos

Plano de implementação para o Claude Code. Escrito a partir de uma conversa com o Vini; as decisões abaixo já foram tomadas.

## Objetivo

Quando um voice memo com duas ou mais pessoas falando é salvo, o hub identifica **automaticamente** quem falou cada trecho e mostra a transcrição separada por pessoa ("Pessoa 1", "Pessoa 2"…). Tudo no próprio iPhone, sem servidor e sem internet.

Hoje a transcrição sai toda misturada porque o SpeechAnalyzer da Apple (`SpeechTranscriber` / `DictationTranscriber`, em `modules/voice-recorder/ios/LiveTranscriber.swift`) não faz diarização (separar quem fala). Não é bug do nosso código.

## Decisões já tomadas (não reabrir sem falar com o Vini)

- **Automático ao salvar.** A separação roda sozinha logo depois que o memo é salvo. Sem botão e sem opção pra desligar.
- **O fluxo de gravação não muda.** `saveRecording()` continua salvando e mostrando "salvo" na hora. A separação roda depois, em segundo plano, sem segurar o painel.
- **No aparelho, com o FluidAudio** (https://github.com/FluidInference/FluidAudio, Apache 2.0). É uma biblioteca da comunidade (não da Apple) que roda no iPhone modelos CoreML baseados no pyannote. Usar o pipeline **offline** (`OfflineDiarizerManager`), que analisa o arquivo inteiro depois de gravado, e não o streaming.
- **Modelos embutidos no app.** Nada é baixado em tempo de execução: os modelos vão dentro do app e o FluidAudio roda com `ModelHub.offlineMode = true`. O pipeline offline usa só 4 modelos + 1 JSON, ~22 MB no total (detalhes na Etapa 1).
- **iOS mínimo 17.0.** O FluidAudio exige iOS 17; o Vini liberou subir o deployment target (hoje 16.4).
- **A transcrição não é reescrita.** O FluidAudio só devolve trechos de tempo com um ID de falante. As palavras que já salvamos (`words`, com `startMs`/`endMs`) continuam iguais; um código nosso cruza cada palavra com o trecho do mesmo tempo.
- **Só mostra a separação com 2+ pessoas.** Se o FluidAudio achar um falante só, a tela fica exatamente como hoje.
- **Só iOS**, como o resto do módulo.
- **Memos antigos não são processados** (fica pra depois, se o Vini pedir).

## Como trabalhar nesta tarefa

- Uma etapa por vez, na ordem abaixo. Ao fim de cada etapa, pare e deixe o Vini testar no aparelho.
- **Antes de propor rodar um script ou comando, diga se ele vem da documentação (qual) ou se é criação sua.** Nesta doc, o que vem da documentação do FluidAudio está marcado *(doc do FluidAudio)*, o que foi lido no código-fonte dele está marcado *(código do FluidAudio)*, e o resto (formato dos dados, regra de cruzamento, fila, UI) é desenho nosso.
- A API do FluidAudio muda rápido. Antes de escrever código, leia o `Documentation/Diarization/GettingStarted.md` e os arquivos citados abaixo **na versão instalada** e confira os nomes usados aqui (lidos no commit `5be40c5`, de 01/12/2026).
- Siga o `AGENTS.md`: Expo SDK 58 (docs versionadas, não confie em memória), `npx expo lint` e `npx tsc --noEmit` antes de dar uma etapa como pronta.
- `ios/` é gerado (CNG). Config nativa só via `app.json`, config plugins e o podspec do módulo.
- Dependência nativa nova → precisa de development build (`npx expo run:ios --device` ou `eas build --profile development`). Teste em **aparelho físico**: os modelos rodam no Neural Engine.

## Fluxo

1. Usuário salva o memo → `saveRecording()` faz `insertMemo(...)` como hoje, agora com `diarization: "pending"`, e mostra "salvo".
2. Logo depois, sem `await` no fluxo de salvar, `saveRecording()` chama `enqueueDiarization(memo.id)`.
3. A fila (JS, um memo por vez) chama `VoiceRecorder.diarize(fileUri)`.
4. Swift: carrega os modelos embutidos no app (só na primeira vez em cada abertura), lê o m4a, converte pra 16 kHz mono e roda o `OfflineDiarizerManager`. Devolve `[{ speaker, startMs, endMs }]`.
5. JS grava os trechos em `speakers`, marca `diarization: "done"` e avisa as telas abertas.
6. A tela do memo cruza `words` com `speakers` e, se houver 2+ pessoas, mostra a transcrição por turnos.
7. Ao abrir o app, memos que ficaram em `"pending"` (app fechado no meio do processamento) entram na fila de novo.

## Formato dos dados

```ts
// src/features/voice-memos/types.ts
export type SpeakerSegment = {
  /** 0, 1, 2… na ordem em que cada pessoa fala pela primeira vez. */
  speaker: number;
  /** Início e fim do trecho no arquivo gravado (mesma base de TranscriptWord). */
  startMs: number;
  endMs: number;
};

export type DiarizationStatus =
  | "none"     // memo de antes desta feature, ou sem palavras pra rotular
  | "pending"  // salvo, esperando ou rodando
  | "done"     // terminou (pode ter achado só 1 pessoa)
  | "failed";  // deu erro; não tenta de novo

export type VoiceMemo = {
  // ...campos atuais
  speakers: SpeakerSegment[];
  diarization: DiarizationStatus;
};
```

- Os trechos crus ficam salvos e o cruzamento palavra → pessoa é calculado na hora (função pura). Assim dá pra ajustar a regra sem reprocessar o áudio, e `words` nunca muda.
- O Swift normaliza os IDs do FluidAudio (`segment.speakerId`) pra 0, 1, 2… na ordem de primeira aparição.

---

## Etapa 1 — Dependência, modelos embutidos e função nativa `diarize`

### 1a. Dependência e iOS 17

- [ ] Adicionar o FluidAudio ao `modules/voice-recorder/ios/VoiceRecorder.podspec`: `s.dependency 'FluidAudio', '~> <versão>'`.
  - As fontes não batem: o `FluidAudio.podspec` do repositório está em 0.18.5, o README ainda cita `~> 0.12.4` e o site do CocoaPods mostra uma versão mais antiga. Confira a versão publicada com `pod trunk info FluidAudio` (CLI do CocoaPods) e use a mais nova que tenha `OfflineDiarizerManager` e `ModelHub.offlineMode`. Se o pod não tiver isso, pare e fale com o Vini.
  - O podspec do FluidAudio sempre compila todos os subsistemas (TTS e Diarizer); não há trait pra ligar.
- [ ] Subir `s.platforms` do `VoiceRecorder.podspec` pra `'17.0'` e o deployment target do app pra 17.0 pela propriedade nativa `ios.deploymentTarget` do `app.json` (a do `expo-build-properties` está deprecada desde o SDK 56; conferir a sintaxe na doc do SDK 58).

### 1b. Modelos dentro do app

O que o pipeline offline carrega *(código do FluidAudio: `ModelNames.OfflineDiarizer.requiredModels` e `OfflineDiarizerModels.load(from:)`)*, do repositório `FluidInference/speaker-diarization-coreml` no Hugging Face:

| Arquivo | Tamanho |
|---|---|
| `Segmentation.mlmodelc/` | ~6,0 MB |
| `FBank.mlmodelc/` | ~1,8 MB |
| `Embedding.mlmodelc/` | ~13,5 MB |
| `PldaRho.mlmodelc/` | ~0,2 MB |
| `plda-parameters.json` | ~89 KB |

Total ~22 MB. O maior arquivo tem 13 MB, então dá pra **commitar direto no repositório**, sem Git LFS.

- [ ] Ler em `ModelNames.swift` da versão instalada a **revisão fixada** do repo do diarizer (`Repo.diarizer`, propriedade `revision`; no commit lido era `df2625ac79a7ac6b65ad868fee6d80f320da4232`) e baixar os arquivos **dessa revisão**. Sugestão: CLI do Hugging Face, `hf download FluidInference/speaker-diarization-coreml --revision <rev> --include "Segmentation.mlmodelc/*" "FBank.mlmodelc/*" "Embedding.mlmodelc/*" "PldaRho.mlmodelc/*" "plda-parameters.json" --local-dir <pasta>` (comando da doc do `huggingface_hub`; conferir o nome e as opções na versão instalada). Cada `.mlmodelc` é uma pasta com `coremldata.bin`, `model.mil`, `metadata.json`, `analytics/` e `weights/`; manter tudo.
- [ ] Guardar em `modules/voice-recorder/ios/DiarizationModels/speaker-diarization/`. O nome da subpasta importa: o loader procura `<diretório>/speaker-diarization/<modelo>.mlmodelc` *(código do FluidAudio: `ModelHub.loadModelsOnce` usa `repo.folderName`, que para o diarizer é o nome do repo sem "-coreml"; não confundir com `repo.name`)*.
- [ ] Criar nessa mesma subpasta o arquivo `.fluidaudio-revision` contendo só a revisão fixada. Sem ele, o FluidAudio acha que o cache está desatualizado e, em modo offline, recusa carregar *(código do FluidAudio: `ModelCache.matchesRevision`; detalhe interno, não é API documentada)*.
- [ ] Empacotar a pasta como recurso no `VoiceRecorder.podspec` **mantendo a estrutura de pastas e o arquivo oculto** (ex.: `s.resources` apontando pra pasta `DiarizationModels`, não pra um glob). Depois do build, conferir dentro do `.app` (`ls -la`) que existem `DiarizationModels/speaker-diarization/` com os 4 `.mlmodelc`, o JSON e o `.fluidaudio-revision`.
- [ ] Não colocar `*.mlmodelc` no `.gitignore`.

### 1c. Código Swift

- [ ] Novo arquivo `modules/voice-recorder/ios/SpeakerDiarizer.swift`:
  - Um `actor` que guarda o `OfflineDiarizerManager` já preparado, pra não recarregar os modelos a cada memo.
  - Ligar `ModelHub.offlineMode = true` **antes** de tocar em qualquer loader do FluidAudio *(doc do FluidAudio: modo offline do README; o comentário no código diz o mesmo)*. Assim nada vai pra rede e um modelo faltando vira erro em vez de download.
  - Passos *(doc do FluidAudio, exemplo do README, com o `directory` do código)*:
    ```swift
    ModelHub.offlineMode = true
    let modelsDir = /* URL da pasta DiarizationModels dentro do bundle (a que contém speaker-diarization/) */
    let config = OfflineDiarizerConfig()
    let manager = OfflineDiarizerManager(config: config)
    try await manager.prepareModels(directory: modelsDir)
    let samples = try AudioConverter().resampleAudioFile(path: url.path)  // 16 kHz mono Float32
    let result = try await manager.process(audio: samples)
    for segment in result.segments {
      // segment.speakerId, segment.startTimeSeconds, segment.endTimeSeconds
    }
    ```
  - O bundle do app é só leitura. Pelo código, o loader não escreve na pasta quando os modelos estão completos e o modo offline está ligado. Se mesmo assim der erro de escrita, copiar a pasta do bundle uma vez para `OfflineDiarizerModels.defaultModelsDirectory()` (Application Support) e carregar de lá.
  - **Memória:** baixar `segmentation.batchSize` de 32 (pico de ~400 MB) pra 8 (~100 MB, mesmo resultado) *(doc do FluidAudio, recomendado no iPhone pra evitar o jetsam)*.
  - Conferir se o `AudioConverter` lê o nosso `.m4a` (AAC mono 48 kHz). Se não ler, converter com `AVAudioFile` + `AVAudioConverter`, como o `VoiceRecorder.convert` já faz.
  - Pra memos longos, avaliar `process(_ url:)`, que lê o arquivo mapeado em memória em vez de carregar tudo *(doc do FluidAudio)*.
  - Áudio com menos de ~3 s pode falhar ou dar resultado ruim *(doc do FluidAudio)* → devolver lista vazia sem rodar.
  - Envolver o processamento em `UIApplication.shared.beginBackgroundTask`, pra terminar se o usuário sair do app logo depois de salvar (API da Apple; usar aqui é sugestão nossa).
  - Devolver `[{ "speaker": Int, "startMs": Double, "endMs": Double }]` com os IDs já normalizados.
- [ ] `VoiceRecorderModule.swift`: `AsyncFunction("diarize") { (fileUri: String) async throws -> [[String: Any]] }`, com a mesma validação de `file://` do `start`.
- [ ] `modules/voice-recorder/src/VoiceRecorderModule.ts`: declarar `diarize(fileUri: string): Promise<SpeakerSegment[]>` e exportar o tipo pelo `index.ts`.
- **Teste do Vini:** development build no aparelho **em modo avião**, gravar com 2 pessoas, chamar `diarize` por um botão temporário e ver os trechos no log. Anotar quanto tempo leva e quanto o app cresceu.

## Etapa 2 — Banco e fila

- [ ] `storage/db.ts`: `DATABASE_VERSION = 3`, com
  ```sql
  ALTER TABLE memos ADD COLUMN speakers TEXT NOT NULL DEFAULT '[]';
  ALTER TABLE memos ADD COLUMN diarization TEXT NOT NULL DEFAULT 'none';
  ```
  O default `'none'` deixa os memos antigos como estão. Atualizar `MemoRow`, `fromRow` e `insertMemo`. Funções novas: `setDiarization(id, status, speakers?)` e `listPendingDiarization()`.
- [ ] `insertMemo` recebe `diarization: "pending"` quando o memo tem `words`; sem palavras não há o que rotular → `"none"`.
- [ ] Novo `src/features/voice-memos/diarization/diarization-queue.ts`:
  - `enqueueDiarization(id)`: fila em memória, **um memo por vez**, sem repetir ids.
  - Pra cada memo: `VoiceRecorder.diarize(audioFile(memo.audioFile).uri)` → `setDiarization(id, "done", segments)`.
  - Erro → `"failed"` e `console.warn("[voice-memos] separação de falantes:", …)`. Nunca mostrar alerta: o memo já está salvo, isso é um extra.
  - Memo apagado durante o processamento → descartar o resultado.
  - `resumePendingDiarization()`: lê `listPendingDiarization()` e enfileira. Rodar uma vez ao iniciar o app (ex.: efeito no `src/app/_layout.tsx`). Cobre o caso de o app ter sido fechado no meio.
  - Um store simples (mesmo padrão `subscribe`/`getSnapshot` do `recorder-store.ts`) que avisa quando um memo terminou, pra tela aberta recarregar.
- [ ] `recorder-store.ts` → `saveRecording()`: depois do `insertMemo`, `void enqueueDiarization(memo.id)`. Nada mais muda no fluxo nem no tempo do "salvo".
- **Teste do Vini:** salvar um memo e ver no log a separação rodando sozinha; fechar o app no meio e conferir que retoma ao abrir; tudo em modo avião.

## Etapa 3 — Mostrar por pessoa

- [ ] Função pura `assignSpeakers(words, segments)` em `diarization/assign.ts` (regra nossa, ajustar no teste):
  - Cada palavra pega o falante do trecho com **maior sobreposição** com `[startMs, endMs]`.
  - Palavra sem sobreposição (pausa, borda): herda o falante da anterior (ou da seguinte, se for a primeira).
  - Agrupa palavras seguidas do mesmo falante em turnos: `{ speaker, words: { word, index }[] }`. Guardar o índice original pro destaque do player continuar funcionando com o `wordAt` atual.
  - Suavizar: uma "ilha" de 1–2 palavras de outra pessoa entre dois turnos da mesma pessoa entra no turno (ruído comum nas bordas).
  - Se sobrar só 1 falante → `null` (tela como hoje).
- [ ] `memo-detail-screen.tsx`: hoje lê o memo uma vez (`useState(() => getMemoSync(id))`). Assinar o store da fila e reler o memo quando a separação dele terminar, sem recriar o player (o `useAudioPlayer` depende de `memo.audioFile`, que não muda).
- [ ] `transcript-view.tsx`: com 2+ falantes, um bloco por turno: rótulo pequeno "Pessoa 1" (`colors.tinta2`, 12–13 pt, semibold) e, embaixo, as palavras do turno no mesmo `<Text>` aninhado de hoje, que continuam tocáveis e com o destaque laranja. Com 1 falante ou sem trechos, o render atual sem mudança.
  - Enquanto `diarization === "pending"`: nada na tela, ou um "separando vozes…" discreto em `tinta2`. Perguntar ao Vini.
- [ ] `share.ts`: ao exportar a transcrição de um memo com 2+ falantes, mandar por turnos (`Pessoa 1: …`, linha em branco entre turnos). Senão, como hoje.
- [ ] `memo-row.tsx` (lista): sem mudança.
- **Teste do Vini:** 1 pessoa (tela igual a hoje); 2 pessoas alternando; 3 pessoas; falas curtas ("sim", "aham"); tocar numa palavra de cada turno e ver o player pular certo; exportar a transcrição.

## Pegadinhas

- **Os nomes da API do FluidAudio mudam entre versões.** Confira na doc e no código da versão instalada.
- **Atualizar o FluidAudio pode exigir trocar os modelos.** Se a revisão fixada em `ModelNames.swift` mudar, o `.fluidaudio-revision` deixa de bater e o carregamento offline falha. Ao subir a versão do pod, comparar a revisão e, se mudou, baixar os modelos de novo.
- **Estrutura dos recursos no `.app`:** se o CocoaPods achatar as pastas ou descartar o `.fluidaudio-revision`, o carregamento falha com "model missing". Conferir no `.app` gerado.
- **Pico de memória** com `batchSize` 32 (~400 MB) pode matar o app no iPhone *(doc do FluidAudio)*.
- **Áudio com menos de 3 s** dá resultado ruim *(doc do FluidAudio)*.
- **Fala sobreposta** (duas pessoas ao mesmo tempo): a doc do FluidAudio é ambígua sobre o suporte. O cruzamento por maior sobreposição escolhe uma pessoa por palavra, o que basta aqui.
- **Gravar enquanto a separação roda:** os dois disputam CPU e Neural Engine. Testar se a gravação e a transcrição ao vivo continuam lisas; se não, pausar a fila enquanto o `recorder-store` não estiver em `idle`.
- **Os tempos batem sem ajuste:** as palavras usam o tempo do áudio que foi pro arquivo (pausas não entram em nenhum dos dois, ver comentário em `LiveTranscriber.swift`), então os trechos do FluidAudio sobre o m4a estão na mesma base de `words`.
- O macOS 14 tem um crash conhecido no caminho do Neural Engine *(doc do FluidAudio)*. Não afeta o iPhone, mas aparece se alguém testar no Mac.

## Fora do escopo (por enquanto)

- Renomear "Pessoa 1" pra um nome.
- Processar memos antigos.
- Opção pra desligar a separação.
- Android.

## Fontes

- FluidAudio, README: https://github.com/FluidInference/FluidAudio
- FluidAudio, guia de diarização: https://github.com/FluidInference/FluidAudio/blob/main/Documentation/Diarization/GettingStarted.md
- FluidAudio, código lido (commit `5be40c5`): `Sources/FluidAudio/ModelNames.swift`, `Sources/FluidAudio/Diarizer/Offline/Core/OfflineDiarizerModels.swift`, `Sources/FluidAudio/Diarizer/Offline/Core/OfflineDiarizerManager.swift`, `Sources/FluidAudio/Shared/Download/ModelHub.swift`, `Sources/FluidAudio/Shared/Download/ModelCache.swift`; `Package.swift` e `FluidAudio.podspec` (iOS 17, pod 0.18.5)
- Modelos: https://huggingface.co/FluidInference/speaker-diarization-coreml (revisão `df2625ac79a7ac6b65ad868fee6d80f320da4232`)
- Apple Developer Forums, "Native diarization in '27?" (o SpeechAnalyzer não faz diarização): https://developer.apple.com/forums/thread/829621
- Apple, SpeechAnalyzer: https://developer.apple.com/documentation/speech/speechanalyzer
- Expo SDK 58, `expo-build-properties` (aviso de deprecação do `ios.deploymentTarget`): https://docs.expo.dev/versions/v58.0.0/sdk/build-properties/
