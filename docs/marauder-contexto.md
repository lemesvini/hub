# Marauder Hub: contexto do projeto

Contexto para o Claude ajudar o Vini com a integração entre o app **hub** e a placa ESP32-S3. Estado em 11/12/2026.

## Resumo

- O **hub** é o app pessoal do Vini (Expo SDK 58, React Native 0.88), que só roda no iPhone 15 dele.
- A **placa** é uma ESP32-S3 do Vini com o ESP32 Marauder v1.21.1 e uma ponte Bluetooth própria, que aparece como "Marauder Hub".
- O app é a interface e a placa é o "backend". O app manda um comando por Bluetooth, a placa executa e devolve JSON.
- A placa não tem tela, GPS nem cartão SD.

## Como trabalhar com o Vini

- Responder em português do Brasil, curto e sem jargão.
- Antes de propor um comando ou script, dizer se vem da documentação (qual) ou se é criação própria.
- Uma etapa por vez, parando para ele testar no aparelho.
- Perguntar antes de um debug longo, com muitas tentativas.
- Interface sutil, dentro do deck. Sem tela cheia nem enfeite que ele não pediu.
- Todo texto do app usa a fonte Unbounded, via `@/components/text`.
- Não fazer commit nem push sem ele pedir. No repositório do firmware, **nunca fazer push**: o `origin` é o projeto original do Marauder.

## Onde fica cada coisa

| O quê | Onde |
|---|---|
| App | `~/Documents/projetos/hub` (branch `main`) |
| Firmware | `~/Documents/projetos/esp32/marauder-dirty/ESP32Marauder/esp32_marauder` (branch `hub-ble`) |
| Ferramentas de compilação | `~/Documents/projetos/esp32/marauder-toolchain` |
| Firmware atual, já gravado | `marauder-toolchain/build-hub-sniffers` |
| Firmware anterior (para voltar) | `marauder-toolchain/build-hub` |
| Plano original e protocolo completo | `docs/marauder-ble.md`, no app |

## Estado atual

| Item | Situação |
|---|---|
| Conexão Bluetooth, protocolo e estado (etapas 1 a 3) | Confirmado pelo Vini no iPhone |
| Menu do Marauder no deck (etapa 4) | Pronto e em uso, com ajustes visuais já feitos |
| Firmware dos sniffers | Gravado em 11/12/2026; a placa ligou e o Bluetooth subiu |
| Sniffers novos no app | **Ainda não testados com a placa de verdade**; só com uma placa simulada |
| Commits | Nada disso tem commit no app. No firmware, as mudanças dos sniffers também não |

O primeiro teste a fazer é Scan AP/STA por uns 20 s e depois Fox Hunt → Access Points → a própria rede. O sinal deve subir perto do roteador. Depois, o Deauth Sniff, para ver se a conexão se mantém (o motivo está em "Firmware").

## O que o app faz

- O item **ESP32-S3** no deck abre o menu do Marauder e conecta na placa.
- Ao abrir o app, há uma única tentativa de conexão. Se a placa for achada, aparece um aviso no deck do Hubby.
- A conexão não é mantida com a tela bloqueada, por escolha do Vini.
- No touchpad: arrastar na vertical move a seleção, tocar escolhe, arrastar para o lado volta.

### Sniffers

| No menu | Comando enviado | O que mostra |
|---|---|---|
| Scan AP/STA | `scan` | listas de redes e aparelhos |
| Beacon Sniff | `sniffbeacon` | redes ao vivo |
| Probe Request Sniff | `sniffprobe` | redes que os aparelhos procuram |
| Deauth Sniff | `sniffdeauth` | pacotes que derrubam aparelhos |
| EAPOL/PMKID Scan | `sniffpmkid` | mensagens de handshake ouvidas |
| SAE Commit | `sniffsae` | tentativas de entrada em redes WPA3 |
| Raw Sniff | `sniffraw` | total de pacotes por tipo |
| Packet Monitor | `chananalyzer` | pacotes por segundo num canal |
| Channel Analyzer | `chanact` | pacotes por canal, em barras |
| Packet Count | `foxhunt` | pacotes de um alvo |
| Signal Monitor | `sniffbeacon` | redes, da mais forte para a mais fraca |
| Fox Hunt | `foxhunt -w <rede>` ou `-s <rede> <aparelho>` | sinal de um alvo |
| Detect Pwnagotchi, Pineapple, MultiSSID | `sniffpwn`, `sniffpinescan`, `sniffmultissid` | aparelhos suspeitos |
| Remote ID | `remoteid scan` | drones que se identificam por Wi-Fi |
| CSI Motion | `csimotion start <rede>` | movimento no ambiente |

Há também Join Saved WiFi, Ping Scan, ARP Scan, as listas e os ajustes de canal.

### O que ficou de fora

- **Ataques** (deauth, redes falsas, evil portal): fora do menu de propósito.
- **EAPOL e SAE:** só detectam. Não salvam a captura nem derrubam ninguém para forçar a reconexão (o `-d` do `sniffpmkid` não é usado).
- **Wardrive:** precisa de GPS e usa o Bluetooth.
- **Recon:** a saída vai só pelo cabo USB.
- **Sniffers de Bluetooth:** desligariam a conexão com o iPhone.

## Como o app é montado

```
modules/ble-uart/               Swift + CoreBluetooth: só transporta linhas de texto
src/features/marauder/
  link/protocol.ts              formato das mensagens (zod)
  link/client.ts                pedidos com id, prazo e eventos
  marauder-store.ts             estado: conexão, listas, achados, medidores
  menu/menu-store.ts            tela atual e tipos de tela
  menu/menu.ts                  todas as telas e linhas do menu
  components/marauder-panel.tsx painel e medidores
  components/marauder-touchpad.tsx
```

- O Swift só transporta. Protocolo e estado ficam no TypeScript.
- Componentes nunca chamam o módulo nativo direto.
- `ios/` é gerada; configuração nativa vai no `app.json`.
- Não usar biblioteca de terceiros para Bluetooth.
- Antes de dar algo como pronto: `npx tsc --noEmit` (os erros em `example/` já existiam) e `npx expo lint`.

## Firmware

Os comentários do Vini no código são em português e didáticos, comparando C++ com TypeScript, com as marcas `[ideia sua]`, `[bridge]` e `[Marauder]`. Seguir esse estilo.

### O que mudou para os sniffers

- **`HubBridge.h` e `.cpp`:** eventos novos, contadores de pacotes, e os comandos `chananalyzer` e `chanact`. Esses dois são da ponte: no Marauder, só existem pelo menu da tela.
- **`WiFiScan.cpp`:** avisos à ponte dentro dos sniffers. O Fox Hunt agora segue o canal do alvo e o Channel Analyzer passa por todos os canais; antes, isso dependia de ter tela.
- **`WiFiScan.h` e `WiFiScanRemoteId.h`:** leitura da lista de drones. Com o iPhone conectado, o Remote ID procura só por Wi-Fi.
- **Desbloqueados:** `sniffdeauth` e `remoteid`. O primeiro estava bloqueado por risco de derrubar o Bluetooth, mas não há nada no código que faça isso.

### Comandos

Compilar (do histórico do Vini; só a pasta de saída mudou):

```bash
arduino-cli compile --config-file ~/Documents/projetos/esp32/marauder-toolchain/arduino-cli.yaml \
  --fqbn esp32:esp32:esp32s3:PartitionScheme=min_spiffs,FlashSize=4M \
  --warnings none \
  --build-property "compiler.cpp.extra_flags=-DMARAUDER_MULTIBOARD_S3" \
  --output-dir ~/Documents/projetos/esp32/marauder-toolchain/build-hub-sniffers \
  ~/Documents/projetos/esp32/marauder-dirty/ESP32Marauder/esp32_marauder
```

Gravar:

```bash
arduino-cli upload --config-file ~/Documents/projetos/esp32/marauder-toolchain/arduino-cli.yaml \
  -p /dev/cu.usbmodem5CE51926621 \
  --fqbn esp32:esp32:esp32s3:PartitionScheme=min_spiffs,FlashSize=4M \
  --input-dir ~/Documents/projetos/esp32/marauder-toolchain/build-hub-sniffers
```

- Para voltar ao firmware anterior, usar o mesmo comando com `build-hub` no fim.
- Se a porta mudar: `arduino-cli board list`.
- Ver as mensagens da placa pelo cabo: `arduino-cli monitor -p <porta> --config baudrate=115200`. Ao ligar bem, aparece `[hub] BLE pronto`.

## Protocolo

Nordic UART, uma linha JSON por mensagem. O resumo abaixo basta para a maioria dos casos; o completo está em `docs/marauder-ble.md`.

| O app manda | A placa responde |
|---|---|
| `{"id":"1","cmd":"sniffbeacon"}` | `{"id":"1","ok":"sniffbeacon"}` |
| `{"id":"2","cmd":"stop"}` | `{"id":"2","ok":"stop"}` |
| `{"id":"3","get":"aps"}` (ou `stations`, `probes`, `ips`) | um item por linha e, no fim, `{"id":"3","done":"aps","count":12}` |

Os eventos chegam sozinhos, com `ev` no lugar de `id`: `mode`, `temp`, `motion`, `beacon`, `deauth`, `sae`, `eapol`, `pwn`, `pine`, `multi`, `fox`, `packets`, `channels` e `drone`.

## Como acrescentar um sniffer

1. **Firmware:** criar um tipo em `HubEventType` (`HubBridge.h`), chamar `hubSniffed(...)` no callback do sniffer (`WiFiScan.cpp`) e acrescentar o `case` em `sendEvents()` (`HubBridge.cpp`).
2. **Protocolo:** acrescentar o evento em `link/protocol.ts`.
3. **Estado:** em `marauder-store.ts`, incluir o evento em `SightingKind` e no `switch` dos eventos.
4. **Menu:** em `menu-store.ts`, o nome em `LiveKind`; em `menu.ts`, a entrada em `LIVE`, a linha em "sniffers" e o `case` em `sightingRow`.
5. Compilar, gravar e recarregar o app. Build nova do app só se o Swift ou o `app.json` mudar.

## Armadilhas

- **`ok` não é sucesso.** Só quer dizer que a placa recebeu o comando; um comando inexistente também responde `ok`.
- **Um scan só começa com a placa parada.** O app manda `stop` antes sozinho.
- **Listas só podem ser pedidas com a placa parada** ou conectada ao Wi-Fi.
- **Evento novo não pode ter campo `id`.** O app o trataria como resposta de um pedido. Por isso o drone usa `uas`.
- **Fox Hunt e CSI Motion usam a posição na lista.** Se a lista mudou ou veio incompleta, o alvo pode ser outro.
- **Sniffer sem resultado** pode estar num canal sem redes. Usar Channel + e −, onde houver, ou General → Channel Hop On, que fica salvo na placa.
- **No callback do Wi-Fi, só copiar e enfileirar.** JSON, `HubBridge` ou NimBLE ali podem travar a placa.
- **Comandos que ligam ou desligam o Bluetooth da placa** derrubam a conexão. A lista está em `isBlocked()`, no `HubBridge.cpp`.
- **Só um aparelho conecta por vez.** Se o app não achar a placa, ver se o nRF Connect está conectado.
- **51 a 52 °C é normal** com scan e Bluetooth ligados.
- **Cuidado com o `eas update`:** o módulo de Bluetooth carrega ao abrir o app. Uma atualização que chegue a uma build 1.4.0 antiga a faria travar. Antes, subir a versão no `app.json` e instalar uma build nova.
