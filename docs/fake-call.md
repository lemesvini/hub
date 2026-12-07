# Módulo fake-call — chamada falsa com timer

Plano de implementação para o Claude Code. Escrito a partir de uma conversa com o Vini; as decisões abaixo já foram tomadas.

## Objetivo

Um módulo do hub para sair de uma situação sem ser desrespeitoso: o usuário inicia um timer e, no fim, o iPhone toca com a **tela nativa de chamada** (CallKit), como se um contato estivesse ligando — inclusive com o app fechado e a tela bloqueada.

O usuário cadastra **contatos fake** (pai, mãe, irmão, amigo…), marca **um como padrão**, e o timer sempre usa o padrão. Também existe um botão **"Ligar agora"**.

## Decisões já tomadas (não reabrir sem falar com o Vini)

- **Só iOS** por enquanto.
- **Tela de chamada:** CallKit. **Disparo com o app fechado:** push VoIP (PushKit) enviado por um backend no **Supabase**. O iOS suspende o app em background, então um timer local não serve para o caso principal (celular bloqueado no bolso).
- **"Ligar agora"** chama o CallKit direto, sem servidor.
- **Sem bibliotecas de terceiros** para CallKit/PushKit: módulo Expo local em Swift em `modules/fake-call`, no mesmo padrão de `modules/voice-recorder` e `modules/touch-haptics`.
- **Sem login de usuário.** O push vai para o token VoIP do aparelho.
- **Sem supabase-js no app:** `fetch` direto para as Edge Functions.
- **Contatos fake ficam só no aparelho.** Quando o timer começa, o app manda uma **cópia** do contato padrão para o Supabase, que devolve essa cópia dentro do push (o Swift precisa dos dados antes do JS carregar).

## Como trabalhar nesta tarefa

- Uma etapa por vez, na ordem abaixo. Ao fim de cada etapa, pare e deixe o Vini testar no aparelho.
- **Antes de propor rodar um script ou comando, diga se ele vem da documentação (qual) ou se é criação sua.**
- Siga o `AGENTS.md`: Expo SDK 58 (docs versionadas, não confie em memória), `npx expo install`, `npx expo lint` e `npx tsc --noEmit` antes de dar uma etapa como pronta.
- `ios/` está no `.gitignore` (CNG). Configuração nativa só via `app.json` / config plugins.
- Teste CallKit e PushKit em **aparelho físico**.

## Fluxo completo

1. **App:** usuário inicia o timer → JS pega o contato padrão + o token VoIP (do módulo Swift) → chama `schedule-fake-call`.
2. **Supabase:** a função grava uma linha em `fake_calls` e devolve o `id`. O app guarda `{ id, fireAt }` para mostrar a contagem e permitir cancelar.
3. **Cron (5 em 5 s):** um SQL confere se há linha vencida; só então chama `send-fake-calls`.
4. **`send-fake-calls`:** marca as linhas como enviadas (no mesmo `update … returning`), assina o JWT e faz POST na APNs.
5. **iPhone:** o iOS acorda (ou abre) o hub em background e entrega o push ao `PKPushRegistry`.
6. **Swift:** lê `caller` do payload e chama `reportNewIncomingCall` **imediatamente** → tela de chamada.
7. **Atender:** CallKit ativa a sessão de áudio → Swift toca a gravação do contato (se houver). Desligar encerra.

## Formato do contato

```ts
// Igual no app (storage) e no payload do push.
type FakeCaller = {
  id: string;
  name: string;        // localizedCallerName — o nome grande na tela
  phone?: string;      // CXHandle .phoneNumber. Se bater com um contato da Agenda, o iOS mostra nome e foto desse contato
  ringtone?: string;   // nome de um arquivo de som empacotado no app; vazio = toque padrão do iPhone
  video?: boolean;     // CXCallUpdate.hasVideo
  voiceFile?: string;  // só o nome (`<id>.m4a`), em Documents/fake-call/ — mesmo padrão dos voice memos
};
```

---

## Etapa 0 — Feito pelo Vini (manual)

- [ ] **Chave APNs:** Apple Developer → Certificates, IDs & Profiles → Keys → **+** → marcar *Apple Push Notifications service (APNs)* → **Configure** → Environment **Sandbox & Production**, Key Restriction **Team Scoped (All Topics)**. Baixar o `AuthKey_<KEYID>.p8` (só uma vez) e guardar **fora do repositório**. Anotar **Key ID** e **Team ID** (Membership details). Se a conta já tiver uma chave team-scoped, ela pode ser reusada.
- [ ] **Projeto Supabase:** criar pelo dashboard (região South America – São Paulo), guardar a senha do banco e anotar o **project ref** (aparece na URL do dashboard).
- [ ] **Supabase no Claude Code** (comando da doc do Supabase MCP), na pasta do hub: `claude mcp add --scope project --transport http supabase "https://mcp.supabase.com/mcp?project_ref=<ref>"`. Depois, dentro do `claude`: `/mcp` → supabase → Authenticate. Não usar `read_only` durante a implementação (o agente precisa criar tabela e publicar funções).
- [ ] **Secrets das Edge Functions** (o Vini cadastra, na página *Edge Function Secrets* do dashboard; o conteúdo do `.p8` não passa pelo chat):
  - `APNS_KEY` — o corpo do `.p8` **numa linha só**, sem as linhas `-----BEGIN/END PRIVATE KEY-----`
  - `APNS_KEY_ID`
  - `APNS_TEAM_ID`
  - `APNS_TOPIC` = `com.lemesvini.hub.voip`

## Etapa 1 — Config nativa, módulo Swift e "Ligar agora"

**`app.json`:**
- `ios.infoPlist.UIBackgroundModes: ["audio", "voip"]` — hoje o Info.plist gerado só tem `audio` (vem do expo-audio); manter.
- `ios.entitlements: { "aps-environment": "development" }` — o `eas build` ativa Push Notifications no App ID ao ver esse entitlement (capability sync).
- Subir `version` de `1.1.2` para `1.2.0`. O `runtimeVersion` usa a policy `appVersion`: sem subir, um `eas update` com JS que chama o módulo novo chegaria a binários sem ele.
- Registrar o módulo e criar um dev build novo (código nativo não vai por OTA).

**`modules/fake-call`:**
- `expo-module.config.json`: `{ "platforms": ["apple"], "apple": { "modules": ["FakeCallModule"], "appDelegateSubscribers": ["FakeCallAppDelegate"] } }`
- `FakeCallAppDelegate` (`public class` que estende `ExpoAppDelegateSubscriber`): no `didFinishLaunching`, inicializa o `FakeCallManager`. **O `PKPushRegistry` precisa existir desde o launch:** quando o push abre o app fechado, ele é entregue ao registry que existir naquele momento; se for criado só quando o JS carregar, o push não é reportado e o iOS mata o app (e pode parar de entregar pushes VoIP).
- `FakeCallManager` (singleton):
  - `CXProvider` com `includesCallsInRecents = false` (a chamada falsa não aparece nas Recentes do app Telefone) e `supportedHandleTypes = [.phoneNumber, .generic]`.
  - `PKPushRegistry(queue: .main)`, `desiredPushTypes = [.voIP]`. Em `didUpdate pushCredentials`, guardar o token em hex.
  - Em `didReceiveIncomingPushWith`: ler `payload.dictionaryPayload["caller"]`, chamar `reportIncoming(caller)` **antes de retornar** e chamar o `completion` no callback.
  - `reportIncoming(caller)`:
    - Se tiver `ringtone`, trocar `provider.configuration` (copiar, alterar `ringtoneSound`, atribuir) **antes** de reportar. Nunca trocar com chamada ativa.
    - `CXCallUpdate`: `localizedCallerName = name`; `remoteHandle = .phoneNumber(phone)` se houver telefone, senão `.generic(name)` (nunca vazio); `hasVideo`.
    - `reportNewIncomingCall(with: UUID(), update:)`.
  - `CXProviderDelegate`: atender → `fulfill`; `didActivate audioSession` → tocar `Documents/fake-call/<voiceFile>` com `AVAudioPlayer`; encerrar → parar áudio e `fulfill`. Não ativar a sessão de áudio manualmente — o CallKit ativa.
- API para o JS:
  - `getVoipToken(): string | null`
  - `callNow(caller: FakeCaller): void`
  - eventos `onCallAnswered`, `onCallEnded`

**Pronto quando:** no aparelho, "Ligar agora" mostra a tela de chamada com o nome certo; atender toca a gravação (se houver); o token VoIP aparece no log.

## Etapa 2 — Backend Supabase + push manual

- Extensões `pg_cron` e `pg_net`.
- Tabela `fake_calls`: `id uuid pk default gen_random_uuid()`, `voip_token text`, `apns_env text check in ('sandbox','production')`, `fire_at timestamptz`, `caller jsonb`, `sent_at timestamptz null`, `created_at`. **RLS ligado sem policies** (só as Edge Functions, com a chave secreta, acessam).
- Edge Function `send-fake-calls`:
  - `update fake_calls set sent_at = now() where fire_at <= now() and sent_at is null returning *` (pega e marca no mesmo passo → nada é enviado duas vezes).
  - Para cada linha, POST em `https://api.sandbox.push.apple.com/3/device/<token>` ou `https://api.push.apple.com/3/device/<token>` conforme `apns_env`.
  - Headers: `authorization: bearer <jwt>`, `apns-push-type: voip`, `apns-topic: com.lemesvini.hub.voip`, `apns-priority: 10`, `apns-expiration: 0` (se o aparelho estiver sem rede na hora, melhor não tocar do que tocar atrasado).
  - Corpo: `{ "caller": { ...FakeCaller } }`.
  - JWT ES256: header `{ alg: "ES256", kid: APNS_KEY_ID }`, claims `{ iss: APNS_TEAM_ID, iat }`. `APNS_KEY` é o base64 do PKCS#8 numa linha: `atob` → bytes → `importKey('pkcs8', …, { name: 'ECDSA', namedCurve: 'P-256' })`. Assinar com WebCrypto (a assinatura já sai no formato raw r‖s que o JWS usa) ou com `jose`. **Não usar libs de APNs do npm** — há relatos de que não funcionam no Deno.
  - APNs exige HTTP/2. Resposta 410 = token inválido: só logar.
  - A Apple recomenda renovar o JWT entre 20 e 60 min. Gerar um por invocação é ok para pouco volume; se aparecer `429 TooManyProviderTokenUpdates`, cachear.

**Pronto quando:** com o app **fechado**, inserir pelo dashboard uma linha com `fire_at` no passado e chamar a função → o iPhone toca. Isso valida o risco principal (Deno ↔ APNs).

## Etapa 3 — Agendamento e cancelamento

- Edge Function `schedule-fake-call`: valida `{ voipToken, apnsEnv, fireAt, caller }`, insere, devolve `{ id }`.
- Edge Function `cancel-fake-call`: apaga pelo `id` se `sent_at is null`. O `id` (uuid) funciona como chave de cancelamento.
- Vault com a URL do projeto e a chave secreta (padrão do guia "Scheduling Edge Functions" do Supabase).
- Cron a cada 5 s **com guarda em SQL**. Chamar a função a cada 5 s sem guarda dá ~518 mil invocações/mês, acima das 500 mil do plano gratuito:

```sql
select cron.schedule('fake-call-dispatch', '5 seconds', $$
  select net.http_post(url := '<projeto>/functions/v1/send-fake-calls', headers := <auth vinda do vault>)
  where exists (select 1 from fake_calls where fire_at <= now() and sent_at is null)
$$);
```

**Pronto quando:** agendar por `curl` → toca no horário; cancelar antes → não toca.

## Etapa 4 — Feature no app (`src/features/fake-call`)

- `storage.ts` com `expo-sqlite/kv-store` (mesmo padrão de `src/features/radio/storage.ts`): `fake-call.callers` (lista), `fake-call.default` (id do padrão — guardar separado evita dois padrões), `fake-call.active` (`{ id, fireAt }` do timer em andamento).
- `files.ts`: gravações em `Documents/fake-call/` (mesmo padrão de `src/features/voice-memos/storage/files.ts`).
- `api.ts`: `scheduleCall`, `cancelCall` via `fetch`. URL e chave publishable em `.env.local` como `EXPO_PUBLIC_SUPABASE_URL` / `EXPO_PUBLIC_SUPABASE_KEY`. `EXPO_PUBLIC_APNS_ENV`: `sandbox` no perfil `development` do `eas.json` (e no `expo run:ios` local), `production` em `preview` e `production`.
- Rotas: `src/app/fake-call/index.tsx` (lista, estrela para o padrão) e `src/app/fake-call/[id].tsx` (editar contato, escolher toque, gravar voz com o `voice-recorder`).
- `deck-item.ts`, seguindo `src/features/radio/deck-item.ts`: ← **Ligar agora** · ↓ **Timer** · → **Contatos**.
- Timer: escolher minutos → `scheduleCall`. Se falhar (sem rede, projeto pausado), **avisar na hora** — o usuário precisa saber que não vai tocar antes de guardar o celular. Se der certo, mostrar a contagem e o botão cancelar.
- Toques: incluir alguns arquivos de som no bundle (o CallKit só toca sons empacotados no app) + opção "Padrão do iPhone".

**Pronto quando:** fluxo completo pelo app com o app fechado durante o timer.

## Etapa 5 — TestFlight

- Build de TestFlight usa o endpoint de **produção** da APNs e um token diferente do sandbox. Testar o fluxo de novo antes de considerar pronto.

---

## Pegadinhas

- Push VoIP **sempre** tem que virar chamada no CallKit, na hora. Falhar nisso faz o iOS matar o app e, repetido, parar de entregar pushes VoIP.
- O CallKit não aceita foto. A foto só aparece se o `phone` do contato bater com alguém da Agenda (aí o iOS usa o nome e a foto/pôster desse contato no lugar do `name`).
- Embaixo do nome, a tela mostra o nome do app (estilo "Áudio do WhatsApp").
- O toque segue a chave de silencioso, igual a uma chamada real.
- Plano gratuito do Supabase pausa projetos com pouca atividade numa semana. Pausado = não toca. Por isso o `schedule` precisa falhar de forma visível no app.

## Fontes

- Apple — Responding to VoIP Notifications from PushKit: https://developer.apple.com/documentation/pushkit/responding-to-voip-notifications-from-pushkit
- Apple — PKPushType.voIP (obrigação de reportar ao CallKit): https://developer.apple.com/documentation/pushkit/pkpushtype/voip
- Apple — Making and receiving VoIP calls (match com a Agenda): https://developer.apple.com/documentation/callkit/making-and-receiving-voip-calls
- Apple — CXProvider.configuration: https://developer.apple.com/documentation/callkit/cxprovider/configuration
- Apple Forums — toque por chamada via configuration (DTS): https://developer.apple.com/forums/thread/783870
- Apple — Establishing a connection to APNs (HTTP/2): https://developer.apple.com/documentation/usernotifications/establishing-a-connection-to-apns
- Expo — AppDelegate subscribers: https://docs.expo.dev/modules/appdelegate-subscribers/
- Expo — iOS capabilities (capability sync): https://docs.expo.dev/build-reference/ios-capabilities/
- Supabase — Scheduling Edge Functions: https://supabase.com/docs/guides/functions/schedule-functions
- Supabase — Cron quickstart (intervalos em segundos): https://supabase.com/docs/guides/cron/quickstart
- Supabase — Billing (500 mil invocações no Free): https://supabase.com/docs/guides/platform/billing-on-supabase
- Supabase — Pausa de projetos Free: https://supabase.com/kb/faqs/platform/free-project-pausing
- Supabase MCP: https://github.com/supabase/mcp

**Escolhas de design (não vêm de documentação):** formato do contato, chaves do storage, cópia do contato no payload, handle `.generic` como fallback, `update … returning`, guarda em SQL no cron, `apns-expiration: 0`, `apns_env` por perfil de build, `fetch` sem supabase-js, layout do deck.
