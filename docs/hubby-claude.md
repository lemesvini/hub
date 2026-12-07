# Hubby — "pede pro Claude…" (Claude no servidor de casa)

**Ideia pra depois.** Escrita a partir de uma conversa com o Vini. Ainda **não** é pra implementar: depende do Hubby base (`docs/hubby.md`) estar pronto e do servidor de casa estar de pé. As decisões abaixo já foram tomadas; o que está em **Propostas** não foi aprovado.

## Objetivo

Quando o Vini disser **"pede pro Claude…"** (ou "pergunta pro Claude…"), o Hubby repassa o pedido para o **Claude Code rodando sem interface no servidor de casa** (`vinicius-server`, Ubuntu Server), recebe uma resposta inteligente, mostra no painel e **fala em voz alta**.

Assim o Hubby fica conversacional sem precisar de um modelo maior no iPhone. O Qwen local continua cuidando das ações do app (listas, lembretes…); o Claude só entra quando é chamado pelo nome.

## Decisões já tomadas (não reabrir sem falar com o Vini)

- **Gatilho explícito.** Só vai pro Claude o pedido que começa chamando o Claude ("pede pro Claude…", "pergunta pro Claude…"). Nada sai do aparelho sem isso.
- **É uma intenção do registro** (`claude.ask`), como as outras do Hubby.
- **Claude Code headless (`claude -p`) no servidor, logado com a assinatura Pro do Vini.** É uso pessoal: os termos proíbem oferecer o login do Claude a outras pessoas ou passar pedidos de outros usuários pela assinatura, mas não impedem alguém de usar o Claude Code original, sem modificação, com a própria assinatura *(Claude Code — Legal and compliance)*. **Se o Hubby um dia for usado por outra pessoa, este desenho deixa de valer.**
- **O Claude só responde.** Sem ferramentas no servidor (`--tools ""`) e sem executar nada no app. Ações continuam com o Qwen.
- **O Hubby fala a resposta** (texto no painel + voz).
- **Backend Node próprio no servidor** faz o meio de campo entre o Hubby e o `claude -p`.
- **Servidor fora do ar é caso normal.** O Hubby avisa e segue funcionando com o Qwen.

## Como trabalhar nesta tarefa

- Uma etapa por vez, na ordem abaixo. Ao fim de cada etapa, pare e deixe o Vini testar.
- **Antes de propor rodar um script ou comando, diga se ele vem da documentação (qual) ou se é criação sua.** Nesta doc, o que vem de documentação está marcado com a fonte *(em itálico)*; o resto é desenho nosso.
- Parte do app: siga o `AGENTS.md` e o `docs/hubby.md` (animações, haptics, registro de intenções).
- Parte do servidor: roda em outra máquina. Comandos de servidor são do Vini — escreva-os pra ele rodar, com a fonte.

## Fluxo

1. O Vini toca no botão power e fala: "pede pro Claude me explicar por que o céu é azul".
2. O Hubby reconhece o gatilho → intenção `claude.ask` com `pedido` = o resto da frase.
3. O Hubby faz `POST` no servidor, pela Tailscale, com o token do Hubby.
4. O servidor põe na fila (um pedido por vez) e chama `claude -p` (ver "Chamada ao Claude").
5. O servidor devolve `{ fala, detalhes?, sessao }`.
6. O Hubby mostra a resposta, a carinha entra em "falando" e o `expo-speech` lê a `fala`. A pergunta e a resposta entram nas atividades.
7. Erro (offline, sem cota, demorou demais): o Hubby avisa com texto de template e oferece responder ele mesmo (conversa local).

## Contrato Hubby ↔ servidor (desenho nosso)

```
POST /hubby/claude
Authorization: Bearer <HUBBY_TOKEN>
{ "pedido": "me explicar por que o céu é azul", "sessao": "<uuid>" | null, "agora": "2026-12-07T19:30:00-03:00" }

200 { "fala": "…", "detalhes": "…" | null, "sessao": "<uuid>", "ms": 4200 }
erro { "erro": "nao_autorizado" | "ocupado" | "sem_cota" | "timeout" | "claude_falhou", "mensagem": "…" }

GET /hubby/health   →   200 { "ok": true }
```

- `fala`: o que o Hubby fala. Curto, sem markdown.
- `detalhes`: texto opcional, mais longo, só pra tela.
- `sessao`: id da conversa no Claude Code, pra continuar o assunto (Proposta 4).

## Servidor (`hubby-bridge`)

### Chamada ao Claude

- `spawn("claude", args, { cwd: <pasta vazia>, env })` **sem shell** (lista de argumentos), com o pedido entrando pelo stdin — o `-p` lê stdin *(Claude Code — headless)*. Nada do texto do Vini vira comando de shell.
- Argumentos (todos documentados na *CLI reference*):
  - `-p --output-format json --json-schema '<schema de { fala, detalhes }>'` → a resposta vem em `structured_output` *(headless)*. Esse campo pode faltar se a execução terminar sem saída válida *(headless)*: aí usar o texto de `result` como `fala`.
  - `--system-prompt-file prompts/hubby.md` — troca o prompt de agente de código pelo do Hubby.
  - `--tools ""` — desliga todas as ferramentas.
  - `--strict-mcp-config` sem `--mcp-config` — nenhum servidor MCP.
  - `--model <alias>` — começar com `haiku` (rapidez) e trocar pra `sonnet` se as respostas ficarem rasas (Proposta 2). Conferir quais modelos o Pro libera no Claude Code.
  - Primeira pergunta: `--session-id <uuid novo>`. Continuação: `--resume <uuid>` *(CLI reference)*.
- **Não usar `--bare`**: ele não lê o `CLAUDE_CODE_OAUTH_TOKEN`, só chave de API *(Authentication)*. Sem `--bare`, o `claude -p` carrega hooks, MCP e CLAUDE.md da pasta e do `~/.claude` *(headless)* — por isso pasta de trabalho vazia e usuário Linux dedicado, com `~/.claude` limpo.
- Tempo máximo de 60 s (escolha nossa). Pra parar: `SIGINT` primeiro (encerra a vez) e `SIGTERM` se não sair — com `SIGTERM` o Claude Code sai com código 143 sem registrar resultado *(headless)*.
- **Um pedido por vez.** Fila curta; com mais de 2 esperando, responder `ocupado`.
- **Sem cota:** descobrir no teste como o limite aparece na saída (o `stream-json` tem eventos `system/api_retry` com `error: "rate_limit"` *(headless)*) e mapear pra `sem_cota`.

### Prompt do Hubby no servidor (`prompts/hubby.md`, rascunho nosso)

- Responder em português do Brasil, como fala, não como texto: até ~3 frases, sem markdown, sem listas, sem emoji.
- Coisas que precisam de tela (receita, código, lista longa) vão em `detalhes`; a `fala` resume e diz "deixei os detalhes na tela".
- Usar a data/hora de `agora` quando a pergunta depender disso.
- Sem ferramentas: não tem como consultar a internet. Se a pergunta depender de algo atual (tempo, notícias, preços), dizer isso em vez de inventar.

### Segurança

- **Acesso só pela Tailscale.** Não abrir porta no roteador. O servidor escuta no endereço da Tailscale.
- **Token próprio do Hubby** (`HUBBY_TOKEN`), aleatório e longo, conferido em todo pedido. No app, guardado no `expo-secure-store` (já está no projeto), digitado uma vez numa tela de ajustes — não vai no bundle (Proposta 5).
- **Usuário Linux dedicado, sem sudo**, só com a pasta do `hubby-bridge` e uma pasta de trabalho vazia.
- **Token do Claude** (`CLAUDE_CODE_OAUTH_TOKEN`) num arquivo de ambiente com permissão `600`, lido pelo serviço. Nunca no repositório.
- Serviço `systemd` com reinício automático e subida no boot (desenho nosso).

## Hubby (app)

- Feature nova `src/features/claude/` (nome a confirmar, Proposta 1): `api.ts` (fetch com `AbortController`; timeout de conexão curto, ~3 s, pra servidor fora do ar não travar) e `claudeIntents()`, registrado em `src/features/hubby/intents/registry.ts`.
- **Gatilho em duas camadas** (Proposta 3): checagem de prefixo **antes** do modelo local (rápido, não gasta o Qwen) + a intenção `claude.ask` no prompt do Qwen pra pegar variações.
- **Resposta não é template.** O `docs/hubby.md` diz que confirmações saem de template; aqui o conteúdo é a resposta do Claude. Estender o `IntentResult` com `fala?` e `detalhes?` (Proposta 6). Sem `desfazer`.
- **Voz:** `expo-speech`, `npx expo install expo-speech` *(Expo SDK 58 — Speech)*; dependência nativa nova → dev build novo.
  - `language: "pt-BR"`; escolher em runtime uma voz pt-BR de qualidade `Enhanced` se existir, via `getAvailableVoicesAsync` — a doc pede pra não fixar identificadores de voz *(Expo — Speech)*.
  - `Speech.stop()` interrompe e limpa a fila *(Expo — Speech)*: tocar no botão power enquanto o Hubby fala corta a fala (Proposta 7).
  - `onBoundary` dispara a cada palavra *(Expo — Speech)*: dá pra mexer a boca/olhos da carinha no ritmo da fala.
- **Carinha:** estados novos "esperando o Claude" e "falando". Seguir as regras de animação e haptics do `docs/hubby.md`.
- **Atividades:** tipo novo com a pergunta e a resposta; tocar abre a resposta completa (`detalhes`).

## Propostas (confirmar com o Vini antes de implementar)

1. **Nome da feature:** `src/features/claude/`. O módulo de status do Claude Code que o Vini também cogitou poderia morar junto e usar o mesmo servidor.
2. **Modelo:** `haiku` primeiro, `sonnet` se precisar.
3. **Gatilho:** prefixo antes do Qwen + intenção no Qwen. Variações: "pede pro/pra/para o Claude", "pergunta pro Claude", "Claude," no começo da frase?
4. **Continuar a conversa:** (a) sempre exigir o gatilho, mas reaproveitar a mesma sessão por 10 min, pra "pede pro Claude e se for à noite?" ter contexto; **ou** (b) por 2 min depois de uma resposta, qualquer pedido que não seja ação do app continua a conversa com o Claude.
5. **Token do Hubby no app:** tela de ajustes + `expo-secure-store`.
6. **`IntentResult`** ganha `fala?` e `detalhes?`.
7. **Botão power durante a fala:** corta a fala e começa a ouvir de novo.
8. **"pede pro Claude colocar manteiga na lista":** o Claude não mexe no app. Ou o Hubby trata como `lists.add` (ignora o "pede pro Claude"), ou manda pro Claude e ele responde que isso é com o Hubby.
9. **Servidor fora do ar:** só avisar, ou avisar e já responder com a conversa local.
10. **Onde fica o código do servidor:** repositório próprio (`hubby-bridge`) no GitHub, separado do app.

## Etapas

### Etapa 0 — Feito pelo Vini (manual)

- [ ] **Claude Code no servidor**, por um dos caminhos da doc *(Claude Code — Advanced setup)*:
  - instalador nativo, `curl -fsSL https://claude.ai/install.sh | bash` — baixa e roda um script; atualiza sozinho em segundo plano;
  - **ou** o repositório apt assinado da Anthropic (comandos na mesma página, com conferência da impressão digital da chave) — não atualiza sozinho.
- [ ] **Token da assinatura:** `claude setup-token` abre o login no navegador e imprime um token de **1 ano** que não fica salvo em lugar nenhum; ele vai na variável `CLAUDE_CODE_OAUTH_TOKEN` *(Authentication)*. Anotar a data pra renovar.
- [ ] **Tailscale** no servidor (`curl -fsSL https://tailscale.com/install.sh | sh` e `sudo tailscale up` — *Tailscale, Install on Linux*) e o app Tailscale no iPhone, na mesma conta.
- [ ] Gerar o `HUBBY_TOKEN` (sugestão nossa, não é de documentação: `openssl rand -hex 32`).
- [ ] Responder as **Propostas**.

### Etapa 1 — `hubby-bridge` no servidor

- Endpoint, fila, timeout, token, `claude -p` como descrito acima; serviço `systemd`.
- **Pronto quando:** do Mac, pela Tailscale, um `curl` com o token devolve `{ fala }` em português; sem token dá 401; dois pedidos juntos entram na fila; um pedido longo cai no timeout sem deixar processo pendurado. Medir o tempo de resposta.

### Etapa 2 — Intenção no Hubby (texto)

- `claude.ask`, gatilho, chamada, resposta no painel e nas atividades, erros com template.
- **Pronto quando:** digitando "pede pro Claude quanto é 15% de 230", a resposta aparece; com o servidor desligado, o Hubby avisa em até ~3 s.

### Etapa 3 — Voz

- `expo-speech`, carinha "falando", corte pelo botão power, teste com o iPhone no silencioso.
- **Pronto quando:** pedindo por voz, o Hubby fala a resposta em pt-BR com a voz melhor disponível.

### Etapa 4 — Conversa contínua

- Conforme a Proposta 4.

## Frases de teste do gatilho

| Frase (como o iPhone transcreve) | Esperado |
|---|---|
| pede pro Claude me explicar por que o céu é azul | `claude.ask`: "me explicar por que o céu é azul" |
| pergunta pro Claude quanto é 15% de 230 | `claude.ask` |
| pede para o Claude uma receita rápida com ovo | `claude.ask` (receita vai em `detalhes`) |
| Claude, o que é um buraco negro? | depende da Proposta 3 |
| pede pro Cláudio me explicar… | `claude.ask` — **conferir no aparelho como o SpeechAnalyzer transcreve "Claude"** e incluir as variações reais |
| coloca manteiga na lista de compras | `lists.add` (não vai pro servidor) |
| oi Hubby, tudo bem? | conversa local (não vai pro servidor) |
| pede pro Claude colocar manteiga na lista | depende da Proposta 8 |

## Pegadinhas

- **RAM do servidor no limite:** a doc do Claude Code pede 4 GB+ *(Advanced setup)* e o Acer tem ~4 GB. Um pedido por vez; outros serviços pesados rodando junto (ex.: um servidor de Minecraft) disputam memória.
- **O Acer pode não voltar sozinho** depois de update/reboot (histórico de boot). Por isso servidor fora do ar é caso normal no app.
- **Tempo de resposta:** sem `--bare`, cada pedido sobe o Claude Code inteiro. Medir na Etapa 1. Se ficar lento demais, avaliar o Agent SDK com um processo que fica vivo (fora do escopo por enquanto).
- **Limites compartilhados:** os planos pagos têm limite de sessão (zera a cada 5 h) e limite semanal *(Claude Help Center — usage credits)*, e logado com o plano o `claude -p` gasta desses limites *(Help Center — Agent SDK com o plano)*. Se o Vini estourar programando, o Hubby fica sem Claude até zerar → `sem_cota`.
- **Uso individual:** os limites do Pro pressupõem uso individual e comum do Claude Code *(Legal and compliance)*. Automação pessoal leve; não virar serviço.
- **iPhone no silencioso não fala:** em aparelho físico, a fala do `expo-speech` fica muda no modo silencioso *(Expo — Speech)*. Mostrar sempre o texto; testar se a sessão de áudio do app (gravação/rádio) muda isso (`useApplicationAudioSession`).
- **"Claude" mal transcrito:** nome estrangeiro; o reconhecimento em pt-BR pode escrever "Cláudio", "clóude", "cloud". Medir antes de fechar a lista de variações.
- **Privacidade:** é o único caminho do Hubby em que o pedido sai do aparelho (vai pro servidor e pra Anthropic). Só com gatilho explícito, e sem mandar listas/atividades junto.
- **Token de 1 ano:** quando expirar, tudo vira `claude_falhou`. Renovar com `claude setup-token`.

## Fora do escopo (por enquanto)

- Ferramentas no servidor: busca na web (`WebSearch`/`WebFetch`) pra perguntas atuais; servidores MCP (Google Calendar, Supabase) pra "pede pro Claude ver minha próxima aula".
- Claude executando ações no app ou no servidor.
- Falar enquanto a resposta chega (streaming com `--output-format stream-json`).
- Outras pessoas usando o Hubby com o Claude.
- Plano B se o caminho da assinatura deixar de servir: API com chave do Console (Haiku via Edge Function no Supabase), cobrada por uso.

## Fontes

- Claude Code — Legal and compliance (login com a própria assinatura, proibições pra terceiros, uso individual): https://code.claude.com/docs/en/legal-and-compliance
- Claude Code — Run Claude Code programmatically (`-p`, stdin, `--output-format`, `--json-schema`/`structured_output`, `--bare`, sinais, `api_retry`): https://code.claude.com/docs/en/headless
- Claude Code — CLI reference (`--tools`, `--model`, `--system-prompt-file`, `--session-id`, `--resume`, `--strict-mcp-config`): https://code.claude.com/docs/en/cli-reference
- Claude Code — Authentication (`claude setup-token`, `CLAUDE_CODE_OAUTH_TOKEN`, validade de 1 ano, `--bare` não lê o token): https://code.claude.com/docs/en/authentication
- Claude Code — Advanced setup (requisitos, 4 GB de RAM, instalação, auto-update, apt): https://code.claude.com/docs/en/setup
- Claude Help Center — Agent SDK e `claude -p` com o plano: https://support.claude.com/en/articles/15036540
- Claude Help Center — usage credits (limites de 5 h e semanal): https://support.claude.com/en/articles/12429409
- Expo SDK 58 — Speech: https://docs.expo.dev/versions/v58.0.0/sdk/speech/
- Tailscale — Install on Linux: https://tailscale.com/kb/1031/install-linux

**Escolhas de design (não vêm de documentação):** contrato da API e códigos de erro, `fala`/`detalhes`, fila de um por vez, timeout de 60 s e de conexão de ~3 s, pasta vazia + usuário dedicado, `HUBBY_TOKEN` e `openssl rand`, `systemd`, rascunho do prompt, gatilho em duas camadas, estados da carinha, tudo da seção Propostas.
