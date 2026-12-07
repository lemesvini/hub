# Hubby — assistente do hub

Plano de implementação para o Claude Code. Escrito a partir de uma conversa com o Vini; as decisões abaixo já foram tomadas. O que está em **Propostas** ainda **não** foi aprovado: pergunte ao Vini antes de implementar.

## Objetivo

O Hubby é um módulo do hub que ouve (ou lê) um pedido em português e executa a ação dentro do app. Começa simples:

- "coloca manteiga na lista de compras" → item **Manteiga** na lista **Compras**
- "me lembra de falar com o Fulano na terça às 20h" → item na lista **Tarefas** + lembrete (Etapa 5)

Também responde com um texto curto quando o pedido não é uma ação (Etapa 6). Tudo **no aparelho**, sem servidor; internet só no primeiro download do modelo.

A arquitetura precisa permitir que outros módulos (rádio, lâmpadas, fake-call…) ensinem ações novas ao Hubby **sem mexer no núcleo dele**.

## Decisões já tomadas (não reabrir sem falar com o Vini)

- **Modelo: Qwen3.5-2B** (Alibaba, Apache 2.0) em GGUF **Q4_K_M** (~1,3 GB), rodando com o **llama.rn** (binding React Native do llama.cpp). **Não usar Apple Intelligence / Foundation Models.**
- **Aparelho-alvo: iPhone 15** (A16, 6 GB de RAM). Tem que rodar bem nele.
- **O modelo é baixado na primeira abertura do Hubby**, não vai embutido no app.
- **Gatilho: um botão power virtual.** Uma aba laranja na borda direita da tela, na altura do design (onde ficaria o botão lateral do iPhone). Tocar nela é a **única** forma de o Hubby começar a ouvir: sem palavra de ativação e sem outro botão de microfone. Ao tocar, o botão **cresce**, o deck **encolhe** (vira o painel do topo) e a **onda de áudio aparece na mesma cor do botão** (laranja). O botão **não sai do lugar**.
- **O botão lateral físico não serve.** O iOS não deixa apps detectarem esse botão *(Apple Developer Forums)*; a única exceção é no Japão, onde ele pode abrir assistentes de terceiros *(Apple — side button)*. Não tentar gambiarras (volume, brilho, bloqueio de tela).
- **O modelo decide, o app executa.** O modelo devolve JSON (intenção + argumentos); o app valida e executa pela API pública da feature. O modelo nunca executa nada sozinho.
- **Cada feature registra as próprias intenções.** O Hubby só junta (registro de intenções).
- **O modelo não calcula datas.** Ele extrai as partes ("terça", "20h"); uma função TypeScript calcula a data real.
- **Confirmações de ação saem de template** ("Coloquei manteiga em Compras"), não do modelo.
- **A transcrição reaproveita o `modules/voice-recorder`** (SpeechAnalyzer, o mesmo dos voice memos).
- **O intérprete é construído e testado primeiro por texto.** O microfone entra depois que ele funcionar digitando.
- **Design do Vini:** `docs/hubby-design.png` (descrito na seção "Interface").
- **Animações e haptics seguem o resto do app** (seção própria abaixo, obrigatória).
- **Só iOS.**

## Como trabalhar nesta tarefa

- Uma etapa por vez, na ordem abaixo. Ao fim de cada etapa, pare e deixe o Vini testar no aparelho.
- **Antes de propor rodar um script ou comando, diga se ele vem da documentação (qual) ou se é criação sua.** Nesta doc, o que vem de documentação está marcado com a fonte *(em itálico)*; o resto é desenho nosso (lista no fim).
- Siga o `AGENTS.md`: Expo SDK 58 (docs versionadas, não confie em memória), `npx expo install`, `npx expo lint` e `npx tsc --noEmit` antes de dar uma etapa como pronta.
- `ios/` é gerado (CNG). Config nativa só via `app.json`, config plugins e podspecs dos módulos locais.
- O llama.rn muda rápido. Antes de escrever código, leia o README **da versão instalada** e confira os nomes usados aqui (`initLlama`, `completion`, `response_format`, `tools`, `n_gpu_layers`, `release`…).
- Dependência nativa nova → development build novo (`npx expo run:ios --device` ou `eas build --profile development`). **Teste em aparelho físico:** o Metal não roda no simulador *(README do llama.rn)*, então lá o modelo fica lento demais pra avaliar qualquer coisa.
- Estrutura de features: tudo em `src/features/hubby/`, com `index.ts` como API pública. O Hubby importa outras features **só** pelo `index.ts` delas.

## Animações e haptics (obrigatório)

O Hubby tem que parecer parte do hub. Antes de criar qualquer interação, leia como o resto do app faz e siga o mesmo padrão.

**Animação**
- Só **Reanimated 4** (`useSharedValue`, `useAnimatedStyle`, `useDerivedValue`, `withTiming`, `withSpring`, `withRepeat`, `withSequence`, `withDelay`). Nunca o `Animated` do React Native nem bibliotecas novas de animação.
- Valores que um componente escreve e outro lê (nível do microfone, estado do botão power) ficam em `makeMutable`, fora do React, como em `src/features/voice-memos/recorder/animated-values.ts`. Leia na thread de UI, sem re-render.
- Molas e tempos: reaproveite as constantes de `src/components/action-deck.tsx` (`SPRING`, `CAROUSEL_SPRING`, `PUNCH_SPRING`, `LIFT_MS`) e os tempos curtos dos painéis (150–180 ms em `withTiming` pra fade e troca de estado). Se precisar de uma constante nova, crie perto das parecidas e explique o porquê.
- Referências: `action-deck.tsx` (molas, "punch" e flash ao apertar um botão da moldura — bom modelo pro crescimento do botão power), `recorder-panel.tsx` (ponto pulsando com `withRepeat`), `soundwave.tsx` (barras animadas na thread de UI), `radio-panel.tsx`.

**Gestos**
- **react-native-gesture-handler v3**, API de hooks (`useTapGesture`, `useLongPressGesture`, `usePanGesture`, `useCompetingGestures`, `useSimultaneousGestures`), como em `recorder-touchpad.tsx` e `radio-touchpad.tsx`.
- Todo touchpad de painel usa o `useTouchGlow` (grade que aparece sob o dedo), igual aos outros.
- Convenção do hub: **deslizar pra cima é sempre "voltar"** (fecha o painel e volta pro deck), como o `closeRadio()` no `radio-touchpad.tsx`.

**Haptics**
- Só pelo módulo local `modules/touch-haptics` (Core Haptics com padrões AHAP). Nunca `expo-haptics` nem outra biblioteca.
- Use os que já existem com o mesmo significado do resto do app: `selectHaptic` (toque/confirmar), `swipeHaptic` (deslizar), `tickHaptic` (passos, contagem), `holdHaptic` (segurar ativou).
- Padrões novos (ex.: clique do botão power, "entendi e fiz", "não entendi") vão em `modules/touch-haptics/src/patterns.ts`, no formato AHAP, e são exportados em `modules/touch-haptics/index.ts`, como os outros. Esse arquivo ajusta com Fast Refresh, sem recompilar: mostre ao Vini e ajuste junto.
- Toda mudança de estado que a pessoa precisa sentir tem haptic: ligou o microfone, desligou, ação feita, erro / não entendi, desfazer.
- Não duplicar: o `Touchpad` base já toca haptics nos gestos dele. No `HubbyTouchpad` (próprio, como o `RecorderTouchpad`) e no botão power, um haptic por ação.

## Fluxo

1. A pessoa toca no **botão power** e fala (ou digita no painel) → texto.
2. O `hubby-store` manda o texto pro intérprete junto com as intenções registradas.
3. **Intérprete** (llama.rn + Qwen3.5-2B) devolve JSON preso a um schema: `{ "intencao": "...", "args": {...} }` ou `{ "intencao": "conversa" }`.
4. O app valida os `args`, resolve datas em TypeScript e chama o `run()` da intenção.
5. O `run()` executa pela API pública da feature e devolve `{ resumo, desfazer? }`.
6. O painel mostra o `resumo`, a carinha reage, toca o haptic de sucesso e a ação entra na lista de atividades, com "desfazer".
7. Se for `conversa` (Etapa 6): segunda chamada ao modelo, texto livre e curto, em streaming.

## Registro de intenções

Esboço (desenho nosso, não é padrão de biblioteca). A validação/schema pode ser com zod 4 ou à mão: ver Propostas.

```ts
// src/features/hubby/intents/types.ts
export type IntentResult = { resumo: string; desfazer?: () => void | Promise<void> };

export type AssistantIntent<Args = unknown> = {
  /** "lists.add" — feature + verbo. */
  name: string;
  /** O modelo lê isso pra escolher. Curto e em português. */
  description: string;
  /** 2–3 frases de exemplo que vão no prompt. */
  examples: string[];
  /** JSON Schema dos args (vira gramática no llama.rn). */
  schema: object;
  /** Valida os args que vieram do modelo; joga erro se não servirem. */
  parse(args: unknown): Args;
  run(args: Args): Promise<IntentResult>;
};
```

- Cada feature exporta uma função que **monta** as intenções na hora (ex.: `listsIntents()` em `src/features/lists/assistant.ts`, exportada pelo `index.ts` da lists). Monta na hora porque as listas são do usuário: podem ser criadas, renomeadas e apagadas. **Nunca fixar "Compras" no código.**
- `src/features/hubby/intents/registry.ts` junta tudo: `[...listsIntents()]` hoje, outras features depois.

**Primeira intenção: `lists.add`** (em `src/features/lists/assistant.ts`)
- Schema gerado a partir das listas atuais (estado do `lists-store`): **uma variante por lista**, com os campos dela. Ex.: `{ lista: "Compras", itens: [{ titulo, Qtd? }] }` | `{ lista: "Tarefas", itens: [{ titulo }] }`. Campos `int` viram inteiro no schema; `string`, texto.
- `titulo` até `ITEM_TITLE_MAX` (30) caracteres. Se vier maior, cortar numa palavra.
- Sem lista no pedido ("anota ovos") → a lista do atalho (`shortcutId`), que começa como Compras. Isso vai no prompt.
- `run`: `saveItem(listId, { id: newId(), title, values, done: false })` para cada item (valores pelo `id` do campo, como em `types.ts`). `desfazer`: `deleteItem` dos ids criados.
- A lists precisa exportar pelo `index.ts` o que o `assistant.ts` usar, se o Hubby precisar de algo além de `listsIntents`.

## Prompt e chamada ao modelo

- System prompt curto, em português: quem é o Hubby, **data de hoje com dia da semana e fuso**, regras (responder só o JSON, não inventar listas, datas em partes) e as intenções com descrição + exemplos.
- Saída com `response_format` + JSON Schema: o llama.rn converte o schema em gramática GBNF *(README do llama.rn)*, então a resposta sempre é JSON parseável. O schema é um `oneOf` com uma variante por intenção + `conversa`. Conferir se o conversor aceita o que o schema usa (`oneOf`, `enum`, `const`); se não, simplificar o schema.
- Alternativa documentada: `tools` + `tool_choice: 'auto'`, que devolve `tool_calls` *(README do llama.rn)*. Só trocar se o `response_format` não der conta; falar com o Vini.
- **Thinking:** o Qwen3.5-2B já roda sem raciocínio por padrão e não aceita os `/think` / `/nothink` do Qwen3 *(model card do Qwen3.5-2B)*. Não ligar o thinking (só aumenta a espera).
- Amostragem: o model card recomenda, pra texto sem thinking, `temperature 1.0`, `top_p 1.0`, `top_k 20`, `presence_penalty 2.0` *(model card)*. Pra extrair intenção vamos **começar com temperatura baixa (~0.2)** — escolha nossa, medir com as frases de teste. Na conversa (Etapa 6), usar o recomendado.
- Contexto: `initLlama({ model: <uri do arquivo>, n_ctx: 4096, n_gpu_layers: 99, use_mlock: true })`. `n_gpu_layers > 0` liga o Metal *(README do llama.rn)*; 4096 de contexto é escolha nossa (o prompt é pequeno) — ajustar se faltar ou se a memória apertar. Logar `gpu` / `reasonNoGPU` e os `timings` de cada `completion`.
- **Carregar o modelo no toque do botão power, em paralelo com o microfone** (a transcrição não depende do modelo): quando a pessoa terminar de falar, o modelo já está carregado ou quase. Dar `release()` quando o Hubby fecha ou o app vai pro background. Num iPhone com 6 GB, não deixar ~1,3 GB presos à toa.

### Datas (usado na Etapa 5, mas escrever na Etapa 2)

O modelo devolve partes; `src/features/hubby/intents/dates.ts` (função pura) calcula o horário. Formato (desenho nosso):

```ts
type Quando = {
  dia?:
    | { tipo: "hoje" | "amanha" | "depois_de_amanha" }
    | { tipo: "dia_da_semana"; valor: "domingo" | "segunda" | "terca" | "quarta" | "quinta" | "sexta" | "sabado" }
    | { tipo: "data"; dia: number; mes?: number }
    | { tipo: "daqui_a"; quantidade: number; unidade: "minutos" | "horas" | "dias" };
  /** 24h. "8 da noite" → { h: 20 }. */
  hora?: { h: number; m?: number };
};
```

Regras: "terça" = a próxima terça (se hoje for terça e o horário já passou, a da semana que vem); "dia 10" sem mês = o próximo dia 10; sem hora = hora padrão (Propostas). Casos de teste em `dates.cases.ts`, rodados na tela de debug (o projeto não tem test runner).

## Interface (design do Vini — `docs/hubby-design.png`)

**Botão power (virtual)**
- Aba laranja (`colors.laranja`) colada na borda direita da tela, cortada pela borda como um botão físico, na altura do design (mais ou menos o meio do deck). **Fica parada no mesmo lugar** nas duas telas.
- Não é um botão da moldura do deck (`DeckButton`): é um componente próprio, `HubbyPowerButton`, exportado pela feature e renderizado em `src/app/index.tsx` por cima do resto (posição absoluta).
- **Tocar com o Hubby fechado:** o botão **cresce** (mola), o deck **encolhe** até virar o painel do topo, a **onda laranja** aparece na altura do botão e o microfone liga. Haptic de "ligar".
- **Tocar de novo enquanto ouve:** desliga o microfone e envia o pedido; o botão volta ao tamanho normal. Haptic de "desligar".

**Tela 1 — home:** o deck normal (na imagem, com o item do Hubby mostrando a carinha) e o botão power na borda direita.

**Tela 2 — Hubby aberto** (toma o lugar do deck, como `RadioPanel` / `RecorderPanel` em `index.tsx`):
- **Topo:** painel preto, mesmo raio dos outros painéis (50), mais baixo que o deck. Dentro: a carinha e, embaixo dela, a linha de **transcrição ou digitação** ("Transcrição ou digitação aqui…"); depois, o resumo/resposta do Hubby.
- **Meio:** a **onda de áudio em laranja** (mesma cor do botão), sobre o fundo papel, na altura do botão power, de ponta a ponta até ele.
- **Embaixo:** **atividades recentes do Hubby, sem borda**, no mesmo modelo das outras listagens (linhas como o `ItemRow` de `src/features/lists/screens/list-detail-screen.tsx`, mesmo separador), terminando antes do touchpad.
- **Touchpad:** continua embaixo, mesma posição e tamanho do `touchpadStyle` de `index.tsx`, trocado por um `HubbyTouchpad`. ↑ fecha o Hubby (cancela se estiver ouvindo). O touchpad **não** liga o microfone.

## Propostas — decididas pelo Vini em 07/12/2026

Resumo das respostas (o texto original de cada proposta segue abaixo):

1. Sempre na home, em qualquer item do deck; escondido com outro painel aberto.
2. Toque de novo **e** silêncio de ~1,5 s.
3. Como proposto (tocar na linha abre o teclado).
4. Item do Hubby fica no deck; ↓ abre sem ouvir.
5. Como proposto.
6. Como proposto (mostrar ao Vini antes de polir).
7. Começar com imagem.
8. `Documents` + `isExcludedFromBackup` (função nativa pequena).
9. Campo opcional `remindAt` no `ListItem`.
10. 9h.
11. Últimas 50; "desfazer" vale pra qualquer uma.
12. zod 4 (`z.toJSONSchema`).
13. Executa o primeiro e avisa.

Texto original:

1. **Onde o botão power aparece:** sempre na home, em qualquer item do deck (como um botão físico), e escondido quando outro painel estiver aberto (rádio, gravação, timer, minigames, créditos) — **ou** só quando o item do Hubby estiver no deck.
2. **Como parar de ouvir:** tocar no botão de novo **e também** parar sozinho depois de ~1,5 s de silêncio (medido pelo `onLevel`) — ou só um dos dois.
3. **Digitar:** tocar na linha de transcrição do painel abre o teclado (sem botão novo).
4. **Item do Hubby no deck:** fica no deck (com a carinha) e ↓ abre o Hubby sem ouvir (pra ver atividades e digitar) — **ou** o Hubby só abre pelo botão power.
5. **Haptics do botão power:** um AHAP novo de "clique de botão físico" ao ligar e um mais leve ao desligar.
6. **Carinha:** 2D, com Views animadas (sem imagem): olhos que piscam sozinhos; estados **dormindo** (modelo não baixado/carregando), **ouvindo** (olhos acompanham o volume do microfone), **pensando**, **feliz** (fez a ação), **confuso** (não entendeu), **erro**. Mostrar ao Vini antes de polir.
7. **Carinha no deck:** o `DeckItem` só aceita `image` ou `icon`. Usar uma imagem/gif da carinha (como os outros itens) **ou** estender o `DeckItem` com um conteúdo próprio. Começar com imagem.
8. **Onde guardar o modelo:** `Documents` (o sistema não apaga) marcando o arquivo como fora do backup do iCloud (`URLResourceValues.isExcludedFromBackup`, precisa de uma função nativa pequena — a API do expo-file-system não mostra essa opção) **ou** `Paths.cache` (sem código nativo, mas o iOS pode apagar com pouco espaço e aí precisa baixar de novo).
9. **Lembretes:** campo opcional `remindAt` no `ListItem` da lists **ou** um tipo de campo "data" nas listas.
10. **Hora padrão** quando o pedido não tem hora (9h?).
11. **Atividades:** quantas guardar (últimas 50?) e se "desfazer" vale pra qualquer uma ou só pra última.
12. **Validação:** adicionar o zod 4 (valida os args e gera o JSON Schema com `z.toJSONSchema`) **ou** escrever schema e validação à mão.
13. **Pedido duplo** ("coloca manteiga e me lembra de ligar pro João"): executar só o primeiro e avisar, ou pedir pra falar um de cada vez.

## Etapas

### Etapa 0 — Feito pelo Vini (manual)

- [ ] iPhone 15 conectado ao Mac, com o Modo de Desenvolvedor ligado (o mesmo dos outros módulos).
- [ ] Uns 3 GB livres no iPhone e Wi-Fi na primeira abertura do Hubby (download de ~1,3 GB).
- [ ] Responder as **Propostas**.
- [ ] Revisar/completar as **frases de teste** (fim desta doc). Elas decidem quando o intérprete está bom.
- [ ] *(Opcional)* Sentir o português do modelo no Mac antes de tudo. Comandos do snippet "Use this model" da página do repo no Hugging Face (lá aparece com `UD-Q4_K_XL`; aqui trocado pra `Q4_K_M`, o arquivo que vamos usar): `brew install llama.cpp` e depois `llama-cli -hf unsloth/Qwen3.5-2B-GGUF:Q4_K_M`.
- [ ] Se um build **local** der erro de assinatura por causa das capabilities novas (Increased Memory Limit / Extended Virtual Addressing): habilitar as duas no App ID `com.lemesvini.hub` (Certificates, Identifiers & Profiles). No `eas build` isso é sincronizado sozinho a partir dos entitlements *(Expo — iOS capabilities)*.

### Etapa 1 — llama.rn, download e carga do modelo

- Instalar: `npx expo install llama.rn` (`AGENTS.md`). **Avisar o Vini:** o pacote tem um postinstall que baixa os binários nativos (`ios/rnllama.xcframework`) do release correspondente no GitHub e confere o SHA-256 de cada arquivo *(README do llama.rn)*. Isso é comportamento documentado do pacote, não script nosso. Se preferir rodar à mão, o README documenta `node ./node_modules/llama.rn/install/download-native-artifacts.js`.
- A partir da v0.10 o llama.rn exige New Architecture *(README)* — o hub já usa (RN 0.88).
- Config plugin `llama.rn` no `app.json`; ele precisa do `expo-build-properties`, que já está instalado *(README do llama.rn)*. Ler as opções do plugin (`enableEntitlements`, `entitlementsProfile`…) na versão instalada e conferir no projeto gerado que os entitlements **Increased Memory Limit** e **Extended Virtual Addressing** (recomendados pelo README) entraram.
- Conferir no changelog do llama.rn que o llama.cpp embutido já suporta Qwen3.5 (o suporte entrou no llama.cpp no build `b7973`, fev/2026). Se não der pra saber, o teste de carga desta etapa responde.
- Subir `version` no `app.json` (hoje `1.3.1` → `1.4.0`). O `runtimeVersion` usa a policy `appVersion`: sem subir, um `eas update` com JS que chama o llama.rn chegaria a binários sem ele.
- `src/features/hubby/model/model-files.ts`:
  - Arquivo do repo `unsloth/Qwen3.5-2B-GGUF`, quantização `Q4_K_M`. Na página do repo, confirmar o **nome exato do arquivo**, o **tamanho em bytes** e o **commit**, e gravar como constantes. URL com o commit fixado: `https://huggingface.co/unsloth/Qwen3.5-2B-GGUF/resolve/<commit>/<arquivo>` (assim o arquivo não muda sozinho).
  - Download com `File.createDownloadTask(url, destino, { onProgress, signal })`, que permite pausar/retomar (`pauseAsync`, `resumeAsync`, `savable()` / `fromSavable`) *(Expo SDK 58 — FileSystem)*. Baixar pra um arquivo temporário e só mover pro nome final depois de conferir o tamanho em bytes. Tratar: app indo pro background (pausar e retomar), falta de espaço, rede caindo.
  - Antes de baixar, mostrar o tamanho e pedir confirmação.
- `src/features/hubby/model/llm.ts`: `load()`, `release()`, `complete()` em volta do `initLlama` / `completion` (ver "Prompt e chamada ao modelo").
- Tela de debug, só em `__DEV__` (ex.: `src/app/hubby-debug.tsx`): baixar/apagar o modelo, carregar, mandar um prompt, ver tempo de carga, prefill e tokens/s.
- **Pronto quando:** no iPhone 15, o modelo baixa, carrega com GPU, responde "oi" em português, e os tempos aparecem na tela de debug.
- **Plano B** (se ficar lento ou o iOS matar o app por memória): `Qwen3.5-0.8B`, mesmo formato e mesmo código. Falar com o Vini antes de trocar.

### Etapa 2 — Intérprete por texto (sem a interface final)

- `intents/types.ts`, `intents/registry.ts`, `intents/dates.ts` (+ `dates.cases.ts`).
- `src/features/lists/assistant.ts` com `listsIntents()` / `lists.add`, exportado pelo `index.ts` da lists.
- `src/features/hubby/interpreter.ts`: monta o prompt e o schema, chama o modelo, faz o parse, valida e devolve `{ intent, args }` (ou erro "não entendi").
- `src/features/hubby/test-phrases.ts` com as frases de teste e o resultado esperado. Na tela de debug, um botão roda todas e mostra acerto (intenção + args) e tempo médio/máximo.
- **Pronto quando:** as frases de teste passam (meta a combinar com o Vini; sugestão: 90%) num tempo aceitável no iPhone 15.

### Etapa 3 — Interface do Hubby (ainda sem microfone)

- `hubby-store.ts` (estado fora do React, mesmo padrão do `recorder-store.ts` / `radio-store.ts`: `state` + listeners + `useSyncExternalStore`), `HubbyPowerButton`, `HubbyPanel`, `HubbyFace`, `HubbyTouchpad`, `ActivityList` e, conforme a Proposta 4, `deck-item.ts` (registrado em `src/components/items.tsx`).
- `src/app/index.tsx`: ramo novo `hubbyOpen`, como o do rádio (painel no lugar do deck, touchpad próprio), e o `HubbyPowerButton` por cima, parado no mesmo lugar nos dois estados.
- Animação completa do botão power (cresce, deck encolhe, onda laranja aparece). Nesta etapa a onda fica parada (sem microfone) e a entrada é por texto.
- Atividades em `expo-sqlite/kv-store`, chave `hubby.activity` (padrão de `src/features/lists/storage.ts`): `{ id, at, texto, resumo, intent, status: "feito" | "desfeito" | "erro" }`. Tocar numa atividade de lista abre a lista.
- **Pronto quando:** tocar no botão power abre o Hubby com a animação do design; digitar "coloca manteiga na lista de compras" → o item aparece em Compras, a atividade entra na lista, "desfazer" funciona, tudo com as animações e haptics do padrão do app.

### Etapa 4 — Microfone

- O toque no botão power liga o `VoiceRecorder` (`start(fileUri, "pt-BR")`, eventos `onLevel` / `onTranscript`); o segundo toque (ou o silêncio, conforme a Proposta 2) chama `stop()` e manda o texto pro intérprete. Gravar num arquivo temporário em cache e apagar depois do `stop()`, como o `recorder-store.ts` faz com os memos. Assinar os eventos só enquanto ouve (os listeners do módulo são globais). Se ficar ruim, propor um modo "só transcrever" no módulo nativo — falar com o Vini antes.
- Um uso de cada vez: o Hubby não ouve enquanto o gravador dos voice memos estiver ativo, e vice-versa. Parar o rádio quando o Hubby começa a ouvir (o `index.tsx` já faz isso com a gravação).
- Onda: extrair o `Soundwave` dos voice memos pra `src/components/`, recebendo os níveis e a cor por props, **sem mudar o visual dos voice memos**. No Hubby, barras em `colors.laranja`.
- Atualizar os textos de permissão no `app.json` (`NSSpeechRecognitionUsageDescription` e o microfone do plugin `expo-audio` hoje falam só de voice memos).
- **Pronto quando:** tocar no botão power, falar "coloca manteiga na lista de compras" e parar → o item é adicionado, com a onda e a carinha reagindo.

### Etapa 5 — Lembretes

- "me lembra de falar com o Fulano na terça às 20h" → item em Tarefas + notificação local. Depende das Propostas 9 e 10.
- Precisa do `expo-notifications` (dependência nativa nova → dev build; seguir as docs do SDK 58).
- Intenção `lists.remind` com `quando` no formato de "Datas"; o horário sai do `dates.ts`.
- **Pronto quando:** o lembrete toca na hora certa com o app fechado, e "desfazer" apaga o item e cancela a notificação.

### Etapa 6 — Conversa

- Intenção `conversa`: segunda chamada sem schema, resposta curta (limite de tokens), aparecendo no painel em streaming.
- *(Perguntar ao Vini)* falar a resposta em voz alta.
- **Pronto quando:** perguntas simples ganham resposta curta em português sem travar a interface.

## Frases de teste (começo — o Vini completa)

| Frase | Esperado |
|---|---|
| coloca manteiga na lista de compras | `lists.add` Compras: Manteiga |
| adiciona leite e pão nas compras | `lists.add` Compras: Leite, Pão |
| preciso comprar 2 detergentes | `lists.add` Compras: Detergente (Qtd 2) |
| coloca três caixas de leite e um pacote de café | `lists.add` Compras: Leite (Qtd 3), Café (Qtd 1) |
| anota ovos | `lists.add` lista do atalho: Ovos |
| bota sabão em pó na lista | `lists.add` lista do atalho: Sabão em pó |
| anota no mercado: arroz | `lists.add` Compras: Arroz ("mercado" ≈ Compras) |
| coloca pagar a conta de luz nas tarefas | `lists.add` Tarefas: Pagar a conta de luz |
| tarefa: levar o carro na revisão | `lists.add` Tarefas: Levar o carro na revisão |
| me lembra de falar com o João na terça às 20h | `lists.remind` Tarefas, terça 20:00 (Etapa 5) |
| amanhã às 9 me lembra de ligar pro dentista | `lists.remind`, amanhã 09:00 |
| daqui a 30 minutos me lembra de tirar o bolo do forno | `lists.remind`, daqui a 30 min |
| me lembra de pagar o aluguel dia 10 | `lists.remind`, dia 10, hora padrão |
| oi Hubby, tudo bem? | `conversa` |
| o que você consegue fazer? | `conversa` |
| tira a manteiga da lista | ainda não suportado → "ainda não sei fazer isso" |
| liga a luz da sala | ainda não suportado → "ainda não sei fazer isso" |
| coloca manteiga e me lembra de ligar pro João amanhã | `lists.add` Compras: Manteiga + aviso de que o lembrete precisa ser pedido de novo |

## Pegadinhas

- **Memória no iPhone 15 (6 GB):** modelo de ~1,3 GB + contexto. Não deixar carregado com o Hubby fechado; liberar no background. Se o iOS matar o app, reduzir `n_ctx` antes de qualquer outra coisa.
- **Metal** precisa de GPU Apple7 ou mais nova *(README do llama.rn)* — o A16 do iPhone 15 passa. No simulador não tem Metal.
- **Primeiro uso sem modelo:** tocar no botão power com o modelo ainda não baixado abre o Hubby "dormindo" (carinha + botão de baixar), sem ligar o microfone e sem travar o resto do app.
- **Botão power por cima de tudo:** ele não pode roubar toques do deck nem do touchpad fora da área dele, e não pode cobrir os botões da moldura do deck (o da direita fica na mesma borda). Conferir com o deck aberto em modo de botões.
- **Listas são do usuário:** gerar schema e prompt a cada pedido. Lista apagada entre o pedido e o `run` → erro amigável.
- **Título curto:** `ITEM_TITLE_MAX` = 30.
- **Uma sessão de áudio por vez:** Hubby, voice memos e rádio disputam o áudio.
- **O prompt cresce com cada intenção nova.** Quando houver muitas, dividir em duas chamadas (escolher a intenção → extrair só os args dela).

## Fora do escopo (por enquanto)

- Apple Intelligence, modelo na nuvem, Siri / App Intents, Android.
- Botão lateral físico, Botão de Ação, Toque Traseiro e palavra de ativação ("Ei Hubby").
- Intenções de outros módulos (rádio, lâmpadas, fake-call) — o registro já deixa pronto.
- Respostas do Claude pelo servidor de casa ("pede pro Claude…"): ideia registrada em `docs/hubby-claude.md`, pra depois.
- Editar ou remover itens por voz.

## Fontes

- Qwen3.5-2B, model card (thinking desligado por padrão, amostragem, 201 idiomas, Apache 2.0): https://huggingface.co/Qwen/Qwen3.5-2B
- GGUF quantizado: https://huggingface.co/unsloth/Qwen3.5-2B-GGUF
- llama.rn, README (postinstall, config plugin Expo, New Architecture, entitlements, `response_format`, `tools`, Metal): https://github.com/mybigday/llama.rn
- llama.cpp, suporte ao Qwen3.5 (build b7973): https://github.com/ggml-org/llama.cpp/releases/tag/b7973
- Expo SDK 58, FileSystem (`File.createDownloadTask`, `Paths.document`, `Paths.cache`): https://docs.expo.dev/versions/v58.0.0/sdk/filesystem/
- Expo, iOS capabilities (sync de Increased Memory Limit / Extended Virtual Address Space no `eas build`): https://docs.expo.dev/build-reference/ios-capabilities/
- Apple, `isExcludedFromBackup`: https://developer.apple.com/documentation/foundation/urlresourcevalues/isexcludedfrombackup
- Apple Developer Forums, botões físicos sem API publicada: https://developer.apple.com/forums/thread/130681
- Apple, botão lateral para apps de voz (só Japão): https://developer.apple.com/documentation/appintents/launching-your-voice-based-conversational-app-from-the-side-button-of-iphone

**Escolhas de design (não vêm de documentação):** formato `{ intencao, args }`, registro de intenções e `AssistantIntent`, schema com uma variante por lista, formato `Quando` e regras de data, confirmações por template, temperatura baixa na extração, `n_ctx` 4096, carregar o modelo no toque do botão power / liberar ao fechar, arquivo temporário + conferência de tamanho no download, chave `hubby.activity`, tela de debug, frases de teste, extração do `Soundwave`, `HubbyPowerButton` fora do `DeckButton`, arquivo temporário pra transcrição, tudo da seção Propostas.
