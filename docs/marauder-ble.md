# Conexão BLE com a placa (Marauder Hub)

Plano de implementação para o Claude Code. Escrito a partir de uma conversa com o Vini. **A conexão está decidida. O design (deck, painéis, touchpad e telas) fica em aberto:** o Vini instrui direto, depois da Etapa 3.

## Objetivo

O hub conversa por Bluetooth Low Energy com a ESP32-S3 do Vini, que roda o ESP32 Marauder com uma ponte BLE própria. O firmware é o "backend": roda os comandos e devolve os dados em JSON. O app é a interface: pede, recebe e mostra.

Esta tarefa entrega o caminho inteiro até os dados chegarem a um store do app, testado numa tela de debug. As telas de verdade vêm depois.

## Decisões já tomadas (não reabrir sem falar com o Vini)

- **Só iOS**, só o iPhone 15 do Vini.
- **Sem bibliotecas de terceiros para BLE:** módulo Expo local em Swift, com CoreBluetooth, em `modules/ble-uart`, no mesmo padrão de `modules/fake-call` e `modules/touch-haptics`. O `react-native-ble-plx` foi descartado: a última versão (3.5.1, fev/2026) foi testada até o RN 0.74 e o Expo SDK 49 *(README do pacote)*, e este app está no SDK 58 / RN 0.88, só com a nova arquitetura.
- **O firmware não muda nesta tarefa.** O protocolo está pronto e testado (resumo no fim deste doc). Se o app precisar de algo novo da placa, anote e fale com o Vini: o firmware fica em outro repositório.
- **Divisão de trabalho:** o Swift só transporta (procurar, conectar, escrever uma linha, juntar bytes até o `\n`). O TypeScript cuida do protocolo (JSON, `id`, Promises, validação) e do estado.
- **Nada de UI final nesta tarefa.** Só uma tela de debug, para desenvolvimento.

## Em aberto (o Vini decide e instrui direto)

- O design inteiro: item do deck, painel, touchpad, telas, como mostrar redes, estações e beacons ao vivo.
- Quando conectar: ao abrir o item, ao abrir o app ou num botão.
- Manter a conexão com a tela bloqueada (modo de background `bluetooth-central`). Hoje o `app.json` tem só `audio` e `voip`.
- O nome da feature e do item no deck. Os nomes deste doc (`ble-uart`, `src/features/marauder`) são sugestões.

## Como trabalhar nesta tarefa

- Uma etapa por vez, na ordem abaixo. Ao fim de cada etapa, pare e deixe o Vini testar no aparelho.
- **Antes de propor rodar um script ou comando, diga se ele vem da documentação (qual) ou se é criação sua.** Neste doc, o que vem de documentação está marcado com a fonte *(em itálico)*; o resto é desenho nosso.
- Siga o `AGENTS.md`: Expo SDK 58 (docs versionadas, não confie em memória), `npx expo install`, `npx expo lint` e `npx tsc --noEmit` antes de dar uma etapa como pronta.
- `ios/` está no `.gitignore` (CNG). Configuração nativa só via `app.json` / config plugins.
- Teste no **iPhone**: o Expo Go não carrega módulos locais e o simulador não tem Bluetooth. Dev build com `npx expo run:ios --device` ou `eas build --profile development`.
- Componentes não chamam o módulo nativo direto: tudo passa pelo cliente (Etapa 2) e pelo store (Etapa 3).

## Arquitetura

```
ESP32 (Marauder Hub)
  │  BLE · Nordic UART Service · uma linha JSON por mensagem
  ▼
modules/ble-uart                  Swift + CoreBluetooth. Procura, conecta, escreve uma
                                  linha, junta as notificações até o \n e entrega a linha.
  ▼
src/features/marauder/link/       TypeScript. JSON, id, Promise por pedido, listas, eventos.
  ▼
src/features/marauder/marauder-store.ts
                                  Estado da conexão e dos dados (padrão do radio-store).
  ▼
UI                                Em aberto. Por enquanto, só src/app/marauder-debug.tsx.
```

## O que o app precisa saber da placa

- Anuncia como **Marauder Hub**, com o serviço **Nordic UART** no anúncio:
  - Serviço `6E400001-B5A3-F393-E0A9-E50E24DCCA9E`.
  - **RX** `6E400002-B5A3-F393-E0A9-E50E24DCCA9E`: o app escreve (write e write without response).
  - **TX** `6E400003-B5A3-F393-E0A9-E50E24DCCA9E`: a placa envia (notify).
- **Cada escrita na RX vira uma linha inteira.** O firmware corta no `\n` dentro da mesma escrita e trata o que sobrar como linha também. Um pedido nunca pode ser quebrado em duas escritas.
- **Pedido: até 256 bytes**, sem contar o `\n`. Acima disso, o firmware descarta em silêncio. JSON inválido também é ignorado sem resposta.
- **Resposta:** uma linha JSON terminada em `\n`, quebrada em pedaços do tamanho do MTU, com 10 ms entre pedaços. Um caractere acentuado pode vir partido entre duas notificações.
- **Antes de o app assinar a TX, tudo o que a placa manda se perde.** Ao assinar, ela repete o modo atual (`{"ev":"mode",...}`).
- **Uma conexão por vez.** Com outro app conectado (o nRF Connect, por exemplo), a placa para de anunciar e o hub não a encontra. Ela volta a anunciar sozinha depois de uma desconexão.
- **Sem pareamento:** qualquer pessoa por perto consegue conectar e mandar comandos. Pareamento com PIN está nas pendências do firmware.
- Código da ponte, só para consulta (não editar daqui): `~/Documents/projetos/esp32/marauder-dirty/ESP32Marauder/esp32_marauder/HubBridge.cpp`, branch `hub-ble`.

---

## Etapa 0 — Feito pelo Vini (manual)

- [ ] Placa ligada com o firmware do `build-hub` (gravado em 10 dez 2026).
- [ ] nRF Connect desconectado da placa.
- [ ] iPhone ligado no Mac para o dev build.

## Etapa 1 — Módulo Swift `modules/ble-uart` + tela de debug crua

**Criar o módulo** com `npx create-expo-module@latest --local` *(Expo — Get started with Expo Modules)*. Deixar só Apple, como os outros: `"platforms": ["apple"]` no `expo-module.config.json`, sem `android/` nem web. Podspec no padrão de `modules/fake-call/ios/FakeCall.podspec`, com `s.frameworks = 'CoreBluetooth'`.

**Permissão:** adicionar `NSBluetoothAlwaysUsageDescription` em `ios.infoPlist` no `app.json`, com um texto em português no tom dos outros (por exemplo: "O hub usa o Bluetooth para conversar com a sua placa ESP32."). A chave é obrigatória para usar o Bluetooth *(Apple — NSBluetoothAlwaysUsageDescription)*. Não precisa de config plugin.

**API proposta** (`modules/ble-uart/src/BleUartModule.ts`, no estilo de `modules/fake-call/src/FakeCallModule.ts`):

```ts
export type BluetoothState =
  | "unknown" | "resetting" | "unsupported" | "unauthorized" | "poweredOff" | "poweredOn";
export type Discovered = { id: string; name: string | null; rssi: number };
export type LinkStatus = "connecting" | "ready" | "disconnected";

type BleUartEvents = {
  onBluetoothState(event: { state: BluetoothState }): void;
  onDiscover(event: Discovered): void;
  onLinkStatus(event: { id: string; status: LinkStatus; error?: string }): void;
  /** Uma linha completa, sem o \n, já decodificada em UTF-8. */
  onLine(event: { line: string }): void;
};

declare class BleUartModule extends NativeModule<BleUartEvents> {
  /** Cria o CBCentralManager. O pedido de permissão do iOS aparece aqui, não ao abrir o app. */
  start(): void;
  getBluetoothState(): BluetoothState;
  /** Procura quem anuncia o Nordic UART Service. */
  startScan(): void;
  stopScan(): void;
  /** Resolve quando a TX já está com notify ligado. Aceita um id salvo, sem procurar antes. */
  connect(id: string, timeoutMs: number): Promise<void>;
  disconnect(): void;
  /** Uma escrita só, com resposta. Acrescenta o \n. */
  writeLine(text: string): Promise<void>;
}
```

**Por dentro (Swift):**

- `CBCentralManager` numa fila serial própria, criado em `start()`. A autorização começa em `notDetermined` e deve ser conferida em `centralManagerDidUpdateState` *(Apple — CBManager.authorization)*.
- Procurar passando o UUID do serviço, que é a prática recomendada *(Apple — scanForPeripherals(withServices:options:))*. Um `onDiscover` por aparelho em cada busca; atualizar o RSSI não é necessário agora.
- Guardar uma referência forte ao `CBPeripheral`: desalocar o objeto cancela a conexão *(Apple — connect(_:options:))*.
- `connect(id)`: se o aparelho não veio da busca, pegar com `retrievePeripherals(withIdentifiers:)` *(Apple)*. A tentativa de conexão do iOS não expira sozinha *(Apple — connect(_:options:))*: o módulo aplica o `timeoutMs` e chama `cancelPeripheralConnection`.
- Depois de conectar: descobrir o serviço NUS → descobrir RX e TX → `setNotifyValue(true)` na TX → só então emitir `ready` e resolver a Promise.
- Notificações da TX: juntar os bytes num `Data`; a cada `0x0A`, decodificar o pedaço em UTF-8 e emitir `onLine`. Ignorar `\r`. Juntar **antes** de decodificar, por causa do acento partido. Se o buffer passar de ~8 KB sem `\n`, descartar e logar.
- `writeLine`: UTF-8 + `\n`, **uma** escrita `.withResponse`; a Promise resolve no `didWriteValueFor`. Recusar se passar de `maximumWriteValueLength(for: .withResponse)` *(Apple)*. Uma escrita por vez: as próximas esperam numa fila.
- Desconexão (`didDisconnectPeripheral`): limpar o buffer, rejeitar escritas pendentes e emitir `onLinkStatus` com o erro, se houver.
- Eventos com `Events(...)` e `sendEvent(...)`; funções assíncronas com `AsyncFunction` *(Expo — Module API)*.
- Logs com o prefixo `[ble-uart]`.

**Tela de debug crua:** `src/app/marauder-debug.tsx` exportando a tela de `src/features/marauder/screens/debug-screen.tsx`, no padrão de `src/app/hubby-debug.tsx`. Nesta etapa ela usa o módulo direto (exceção à regra, só aqui): botões Iniciar, Procurar, Conectar (no primeiro aparelho achado) e Desconectar; um campo que manda uma linha crua; a lista das linhas recebidas, as mais recentes em cima, com limite de ~200.

**Pronto quando:**

- O pedido de permissão aparece só ao tocar em Iniciar, com o texto do `app.json`.
- "Marauder Hub" aparece na busca e conecta; chega `{"ev":"mode","mode":0}` logo depois e `{"ev":"temp",...}` a cada 5 s.
- `ping` devolve `{"ev":"pong"}`.
- Um pedido longo, de ~200 bytes (por exemplo `{"id":"<170 caracteres>","cmd":"ping"}`), volta com o mesmo `id`. Isso confirma que uma escrita longa chega como uma linha só e que a resposta em vários pedaços é remontada. Se não voltar, pare e avise o Vini: o limite prático do pedido passa a ser o MTU.
- Desligar a placa mostra `disconnected`; religar e conectar de novo funciona sem reiniciar o app.

## Etapa 2 — Cliente do protocolo (`src/features/marauder/link/`)

- `protocol.ts`: esquemas `zod` (já instalado) para cada mensagem que chega: respostas `ok`, `err` e `done`; itens `ap`, `station`, `probe` e `ip`; eventos `mode`, `motion`, `beacon`, `temp` e `pong`. Linha que não bate com nenhum esquema: logar e ignorar, sem quebrar.
- `client.ts`:
  - `id` gerado por contador; uma Promise por `id`, com prazo (por exemplo, 5 s), porque a placa ignora JSON inválido sem responder.
  - `command(cmd)`: resolve no `ok`, rejeita no `err` (`blocked`). **`ok` só quer dizer que o comando foi entregue:** um comando inexistente também responde `ok`.
  - `getList(kind)`: manda `stop` antes, como a ponte recomenda; junta os itens até o `done`; confere o `count` e, se não bater (o BLE pode perder uma linha sem avisar), pede de novo uma vez. Um `get` por vez, em fila: a placa só faz um despejo por vez e responde `busy`.
  - `ping()`.
  - `onEvent(listener)`: eventos sem `id` (`mode`, `motion`, `beacon`, `temp`, `pong`).
  - Erros tipados: `blocked`, `busy`, `scanning`, `unknown`, `timeout`, `disconnected`.
- A tela de debug passa a usar o cliente: botões para `ping`, `scan`, `stop`, `get aps`, `get stations`, `get probes`, `get ips`, `sniffbeacon`, `sniffprobe` e `csimotion`; mostra o modo atual, a temperatura e as respostas já interpretadas.

**Pronto quando** (alguns destes testes fecham pendências do firmware, marcadas com ⏳; anote o resultado para o Vini):

- `scan` → espera uns segundos → `get aps`: as redes chegam e o número bate com o `count`.
- `get aps` com scan rodando, num botão à parte sem o `stop` automático: volta `err scanning`. ⏳
- `channel -s 1` e depois `sniffbeacon`: beacons ao vivo.
- `csimotion`: eventos `motion` 1x por segundo (os primeiros 30 s em `CALIBRATING`). ⏳
- `sniffprobe` → `stop` → `get probes`. ⏳
- `sniffbt`: `err blocked`.
- Nomes de rede com acento ou aspas não quebram o `JSON.parse`.

## Etapa 3 — Estado e ciclo de vida (`marauder-store.ts`, `use-marauder.ts`)

- Mesmo padrão de `src/features/radio/radio-store.ts`: estado fora do React, `subscribe`/`getSnapshot` e um hook com `useSyncExternalStore`.
- Estado sugerido: Bluetooth do iPhone, status da conexão, aparelho (`id` e nome), modo atual (número e nome), temperatura, último erro, listas (`aps`, `stations`, `probes`, `ips`) com a hora da última atualização, e os beacons ao vivo.
- Guardar o `id` do último aparelho em `expo-sqlite/kv-store` (chave `marauder.device`), como em `src/features/radio/storage.ts`. Conectar direto por ele; se falhar, procurar.
- Reconectar sozinho quando a conexão cai sem o usuário pedir, com espera crescente (por exemplo, 1 s, 2 s, 5 s, depois a cada 10 s, desistindo depois de ~1 min). Não reconectar se foi o usuário que desconectou.
- Voltando do background (`AppState`), reconectar se estava conectado: sem o modo `bluetooth-central`, o iOS suspende o app e a conexão pode cair.
- Beacons ao vivo: juntar e atualizar o estado no máximo a cada 250 ms, em vez de um `setState` por beacon.
- Antes de iniciar outra varredura com o `csimotion` ativo, mandar `stop`: o Marauder não o desliga sozinho.
- Bluetooth desligado e permissão negada viram estado, não erro solto. Com permissão negada, a UI vai precisar de um caminho para os Ajustes (`Linking.openSettings()`).
- `src/features/marauder/index.ts` exporta a API pública da feature, como nas outras.

**Pronto quando:**

- A tela de debug lê tudo do store.
- Desligar a placa → `disconnected`; religar → reconecta sozinho.
- Mandar o app para o background e voltar → reconecta.
- Bluetooth desligado na Central de Controle → o estado mostra; religar → conecta.
- Abrir o app de novo → conecta direto pelo `id` salvo, sem procurar.

## Etapa 4 — Interface (em aberto)

O Vini define o design e instrui direto. Ao implementar:

- Seguir o padrão das features: `deck-item.ts` (ver `src/features/radio/deck-item.ts`); painel e touchpad próprios quando tomarem o lugar do deck (`src/app/index.tsx`); telas em `src/features/marauder/screens/`, com a rota em `src/app/`.
- Ler do store e chamar ações do store. Nunca o módulo nativo direto.
- Estados que a interface precisa cobrir: sem permissão, Bluetooth desligado, procurando, conectado, scan rodando, comando bloqueado, lista incompleta, placa desconectada.
- Não oferecer os comandos bloqueados pela ponte (lista nas Pegadinhas).
- Combinar com o Vini se a tela de debug continua no app.

---

## Pegadinhas

- Um pedido = uma escrita. Quebrar um pedido em duas escritas vira dois comandos inválidos.
- Respostas e eventos (`temp`, `beacon`, `mode`) chegam misturados: case sempre pelo `id`.
- `ok` não é sucesso, é "entreguei".
- O BLE pode perder uma linha: confira o `count` das listas.
- Nomes de rede podem trazer `?` no lugar de bytes de controle.
- `sniffbeacon` mudo depois de um `scan`: o rádio ficou num canal sem redes. Mandar `channel -s 1` antes, ou ligar o pulo de canal uma vez com `settings -s ChanHop enable` (fica salvo na placa).
- Comandos que a placa recusa com `err blocked`, porque derrubariam a ponte: `sniffbt`, `sniffskim`, `blespam`, `spoofat`, `findmy`, `mactrack`, `wardrive`, `recon ble` e `foxhunt` com `-b`, `-t` ou `-f`.
- O `id` do aparelho no iOS é um UUID criado pelo iPhone, não o MAC da placa. É ele que se guarda.
- Se um firmware novo mudar o GATT da placa e o iPhone continuar vendo o antigo, desligar e ligar o Bluetooth do iPhone costuma resolver (experiência comum, não documentação).
- A placa esquenta: 51 a 52 °C no sensor com scan e BLE ligados. É normal; o evento `temp` serve para acompanhar.

## Referência: protocolo da ponte

Firmware no branch `hub-ble`, commits `f294b9f` a `c34ca1f`, mais os eventos dos sniffers (ainda sem commit). Uma mensagem JSON por linha. O `id` é escolhido pelo app e volta igual na resposta; sem `id` no pedido, a resposta vem sem `id`. Eventos não pedidos usam `ev` no lugar de `id`.

### `cmd`: rodar um comando

| Pedido | Resposta |
|---|---|
| `{"id":"a1","cmd":"scan"}` (roda `scanall`) | `{"id":"a1","ok":"scan"}` |
| `{"id":"a2","cmd":"stop"}` (roda `stopscan`) | `{"id":"a2","ok":"stop"}` |
| `{"id":"a3","cmd":"<qualquer comando do Marauder>"}` | `{"id":"a3","ok":"<comando>"}` |
| comando bloqueado | `{"id":..,"err":"blocked","cmd":".."}` |
| `{"id":"a4","cmd":"ping"}` | `{"id":"a4","ev":"pong"}` |
| `ping` (texto puro) | `{"ev":"pong"}` |

Dois comandos são da ponte, não do Marauder: `chananalyzer` (pacotes num canal) e `chanact` (pacotes por canal).

O valor de `cmd` vai direto para a linha de comando do Marauder, por exemplo `{"cmd":"channel -s 1"}` ou `{"cmd":"settings -s ChanHop enable"}`.

### `get`: pedir uma lista

| `get` | Uma linha por item |
|---|---|
| `aps` | `{"id":..,"ap":{"ssid":"..","bssid":"AA:BB:..","ch":1,"rssi":-54,"sec":3}}` |
| `stations` | `{"id":..,"station":{"mac":"..","ap":0,"packets":12}}` (`ap` é a posição na lista `aps`) |
| `probes` | `{"id":..,"probe":{"ssid":"..","requests":2}}` |
| `ips` | `{"id":..,"ip":"192.168.0.10"}` |

- Fim da lista: `{"id":..,"done":"aps","count":12}`.
- Erros: `{"id":..,"err":"busy"}` (já há um despejo em andamento); `{"id":..,"err":"unknown","get":".."}` (a lista não existe); `{"id":..,"err":"scanning","mode":N}` (há um scan rodando; só aceita `get` com o modo em 0 ou 52).
- `sec`: 0 aberta, 1 WEP, 2 WPA, 3 WPA2, 4 WPA3, 5 WPA/WPA2, 6 WPA2-Enterprise, 7 WPA3-Enterprise, 8 WAPI, 255 desconhecida.

### `ev`: eventos

| Evento | Quando chega |
|---|---|
| `{"ev":"mode","mode":N}` | quando o modo muda e quando o app assina as notificações |
| `{"ev":"motion","state":"STILL","motion":4,"reliability":82,"rate":30}` | 1x por segundo, com o `csimotion` ativo |
| `{"ev":"beacon","ssid":"..","bssid":"..","rssi":-60,"ch":6}` | durante o `sniffbeacon` |
| `{"ev":"temp","c":52.2}` | a cada 5 s |
| `{"ev":"deauth" ou "sae","ssid":"","bssid":"..","to":"..","rssi":-60,"ch":6}` | um por pacote, no `sniffdeauth` ou `sniffsae` |
| `{"ev":"eapol",...,"to":"..","msg":2}` | no `sniffpmkid`; `msg` é a mensagem do handshake (0 = não identificada) |
| `{"ev":"pwn",...,"pwnd":7}` | no `sniffpwn`; o nome do Pwnagotchi vem em `ssid` |
| `{"ev":"pine" ou "multi",...}` | no `sniffpinescan` ou `sniffmultissid`, só para os suspeitos |
| `{"ev":"fox","rssi":-60,"ch":6,"age":120,"packets":9}` | a cada 300 ms no `foxhunt`; `age` = ms desde que o alvo foi ouvido |
| `{"ev":"packets","ch":6,"mgmt":..,"data":..,"beacon":..,"probe":..,"deauth":..,"eapol":..}` | 1x por segundo no `sniffraw`, `chananalyzer` e `sniffpmkid`; contagem do último segundo |
| `{"ev":"channels","p":[14 números]}` | a cada 1,5 s no `chanact`; a posição 0 é o canal 1 |
| `{"ev":"drone","mac":"..","uas":"..","rssi":-70,"lat":..,"lon":..,"height":..,"speed":..}` | a cada 2 s no `remoteid scan`, só pela parte Wi-Fi; `uas`, posição, altura e velocidade podem faltar |

- `mode`: 0 parado, 2 `sniffbeacon`, 49 scan, 52 conectado ao Wi-Fi, 89 `csimotion`.
- `state`: `CALIBRATING` (primeiros 30 s), `LOW DATA`, `STILL`, `POSSIBLE`, `MOTION`.

## Fontes

- Apple — scanForPeripherals(withServices:options:) (passar o UUID do serviço; background com `bluetooth-central`): https://developer.apple.com/documentation/corebluetooth/cbcentralmanager/scanforperipherals(withservices:options:)
- Apple — connect(_:options:) (não expira; desalocar cancela): https://developer.apple.com/documentation/corebluetooth/cbcentralmanager/connect(_:options:)
- Apple — retrievePeripherals(withIdentifiers:): https://developer.apple.com/documentation/corebluetooth/cbcentralmanager/retrieveperipherals(withidentifiers:)
- Apple — maximumWriteValueLength(for:): https://developer.apple.com/documentation/corebluetooth/cbperipheral/maximumwritevaluelength(for:)
- Apple — CBManager.authorization: https://developer.apple.com/documentation/corebluetooth/cbmanager/authorization-swift.type.property
- Apple — NSBluetoothAlwaysUsageDescription: https://developer.apple.com/documentation/bundleresources/information-property-list/nsbluetoothalwaysusagedescription
- Expo — Get started with Expo Modules (`create-expo-module --local`): https://docs.expo.dev/modules/get-started/
- Expo — Module API (`Events`, `sendEvent`, `AsyncFunction`, `runOnQueue`): https://docs.expo.dev/modules/module-api/
- react-native-ble-plx 3.5.1 — README, tabela de compatibilidade: https://github.com/dotintent/react-native-ble-plx
- Ponte do firmware: `HubBridge.cpp` no branch `hub-ble` e o doc "Ponte BLE do Marauder para o hub" (projeto esp32 no Claude). UUIDs do padrão Nordic UART, os mesmos do exemplo `BLE_uart.ino` da NimBLE-Arduino 1.3.8.

**Escolhas de design (não vêm de documentação):** nomes (`ble-uart`, `marauder`, `marauder.device`), a API do módulo, a divisão Swift/TS, juntar as linhas no Swift, escrita sempre `.withResponse` e uma por vez, criar o `CBCentralManager` só no `start()`, prazo de 5 s por pedido, repetir o `get` uma vez, `stop` automático antes do `get`, a espera da reconexão, os 250 ms dos beacons, o limite de 8 KB do buffer e a tela de debug.
