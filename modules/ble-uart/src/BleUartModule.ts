import { NativeModule, requireNativeModule } from "expo";

export type BluetoothState =
  | "unknown"
  | "resetting"
  | "unsupported"
  | "unauthorized"
  | "poweredOff"
  | "poweredOn";

export type Discovered = {
  /** UUID criado pelo iPhone para este aparelho (não é o MAC). */
  id: string;
  name: string | null;
  rssi: number;
};

export type LinkStatus = "connecting" | "ready" | "disconnected";

type BleUartEvents = {
  onBluetoothState(event: { state: BluetoothState }): void;
  /** Um por aparelho em cada busca; repete se o nome só chegar depois. */
  onDiscover(event: Discovered): void;
  /** `error` só vem em "disconnected", e falta quando foi o app que desconectou. */
  onLinkStatus(event: { id: string; status: LinkStatus; error?: string }): void;
  /** Uma linha completa, sem o \n, já decodificada em UTF-8. */
  onLine(event: { line: string }): void;
};

declare class BleUartModule extends NativeModule<BleUartEvents> {
  /** Liga o Bluetooth do módulo. O pedido de permissão do iOS aparece aqui, não ao abrir o app. */
  start(): void;
  getBluetoothState(): BluetoothState;
  /** Procura quem anuncia o Nordic UART Service. Lança erro se o Bluetooth não estiver ligado. */
  startScan(): void;
  stopScan(): void;
  /** Resolve quando a TX já está com notify ligado. Aceita um id salvo, sem procurar antes. */
  connect(id: string, timeoutMs: number): Promise<void>;
  disconnect(): void;
  /** Uma escrita só, com resposta. Acrescenta o \n. */
  writeLine(text: string): Promise<void>;
}

export default requireNativeModule<BleUartModule>("BleUart");
