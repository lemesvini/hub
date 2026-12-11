import BleUart from "../../../../modules/ble-uart";
import { parseLine, type ListItems, type ListKind, type MarauderEvent, type Message } from "./protocol";

// A placa ignora JSON inválido sem responder, então todo pedido tem prazo.
const REPLY_TIMEOUT_MS = 5000;
// Acima disso o firmware descarta o pedido em silêncio.
const MAX_REQUEST_BYTES = 256;

export type MarauderErrorCode =
  | "blocked" // comando que derrubaria a ponte
  | "busy" // já há uma lista sendo enviada
  | "scanning" // scan rodando: não dá para ler as listas
  | "unknown" // a lista não existe
  | "timeout"
  | "disconnected"
  | "tooLong" // o pedido não cabe numa linha da placa
  | "failed"; // qualquer outra falha

export class MarauderError extends Error {
  constructor(
    readonly code: MarauderErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "MarauderError";
  }
}

/**
 * `complete: false` = o BLE perdeu alguma linha, mesmo pedindo de novo. Aí a
 * posição no array pode não ser a da placa (`Station.ap` e `csimotion start <n>`).
 */
export type ListResult<T> = { items: T[]; complete: boolean };

/** A conexão em si: o módulo nativo, para quem cuida dela não importá-lo direto. */
export const link = BleUart;

// ── Pedidos ──────────────────────────────────────────────────────────────

type Pending = { receive(message: Message): void; fail(error: MarauderError): void };

const pending = new Map<string, Pending>();
const listeners = new Set<(event: MarauderEvent) => void>();
let lastId = 0;

BleUart.addListener("onLine", ({ line }) => {
  const message = parseLine(line);
  if (!message) return;
  if ("id" in message && message.id !== undefined) {
    // Sem dono = resposta de um pedido que já passou do prazo.
    pending.get(message.id)?.receive(message);
  } else if ("ev" in message) {
    for (const listener of [...listeners]) listener(message);
  }
});

BleUart.addListener("onLinkStatus", ({ status }) => {
  if (status !== "disconnected") return;
  for (const request of [...pending.values()]) {
    request.fail(new MarauderError("disconnected", "A placa desconectou."));
  }
});

/**
 * Manda um pedido e espera. `onMessage` recebe cada resposta com o mesmo `id` e
 * devolve `{ value }` para encerrar; undefined = ainda vem mais (o prazo recomeça).
 * `onTimeout` pode salvar o que já chegou.
 */
function request<T>(
  body: { cmd: string } | { get: ListKind },
  onMessage: (message: Message) => { value: T } | undefined,
  { onTimeout, timeoutMs = REPLY_TIMEOUT_MS }: { onTimeout?: () => { value: T } | undefined; timeoutMs?: number } = {},
): Promise<T> {
  const id = String(++lastId);
  const line = JSON.stringify({ id, ...body });

  return new Promise((resolve, reject) => {
    if (new TextEncoder().encode(line).length > MAX_REQUEST_BYTES) {
      reject(new MarauderError("tooLong", `O pedido passa de ${MAX_REQUEST_BYTES} bytes.`));
      return;
    }

    let timer: ReturnType<typeof setTimeout>;
    const end = () => {
      clearTimeout(timer);
      pending.delete(id);
    };
    const succeed = (value: T) => {
      end();
      resolve(value);
    };
    const fail = (error: MarauderError) => {
      end();
      reject(error);
    };
    const arm = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        const saved = onTimeout?.();
        if (saved) succeed(saved.value);
        else fail(new MarauderError("timeout", "A placa não respondeu."));
      }, timeoutMs);
    };

    pending.set(id, {
      receive(message) {
        if ("err" in message) return fail(errorFromBoard(message.err));
        const result = onMessage(message);
        if (result) succeed(result.value);
        else arm();
      },
      fail,
    });
    arm();
    BleUart.writeLine(line).catch((error) => fail(toMarauderError(error)));
  });
}

function errorFromBoard(err: string): MarauderError {
  switch (err) {
    case "blocked":
      return new MarauderError("blocked", "A placa recusa esse comando: ele derrubaria o Bluetooth.");
    case "busy":
      return new MarauderError("busy", "A placa ainda está enviando outra lista.");
    case "scanning":
      return new MarauderError("scanning", "Há um scan rodando. Pare antes de pedir a lista.");
    case "unknown":
      return new MarauderError("unknown", "A placa não tem essa lista.");
    default:
      return new MarauderError("failed", `Erro da placa: ${err}`);
  }
}

export function toMarauderError(error: unknown): MarauderError {
  if (error instanceof MarauderError) return error;
  const message = error instanceof Error ? error.message : String(error);
  switch ((error as { code?: string } | null)?.code) {
    case "ERR_DISCONNECTED":
    case "ERR_BLUETOOTH_OFF":
      return new MarauderError("disconnected", message);
    case "ERR_TIMEOUT":
      return new MarauderError("timeout", message);
    case "ERR_LINE_TOO_LONG":
      return new MarauderError("tooLong", message);
    default:
      return new MarauderError("failed", message);
  }
}

// ── API ──────────────────────────────────────────────────────────────────

/**
 * Roda um comando do Marauder. Resolver só quer dizer que a placa o recebeu:
 * um comando que não existe também resolve.
 */
export function command(cmd: string, timeoutMs?: number): Promise<void> {
  // "ping" é o único que responde com evento em vez de `ok`.
  return request<void>(
    { cmd },
    (message) => ("ok" in message || "ev" in message ? { value: undefined } : undefined),
    { timeoutMs },
  );
}

export function ping(): Promise<void> {
  return command("ping");
}

// A placa só envia uma lista por vez.
let listQueue: Promise<unknown> = Promise.resolve();

/** Pede uma lista. Para o scan antes, senão a placa responde `scanning`. */
export function getList<K extends ListKind>(
  kind: K,
  { stopFirst = true }: { stopFirst?: boolean } = {},
): Promise<ListResult<ListItems[K]>> {
  const run = listQueue.then(async () => {
    if (stopFirst) await command("stop");
    const first = await requestList(kind);
    if (first.complete) return first;
    const second = await requestList(kind);
    return second.complete || second.items.length >= first.items.length ? second : first;
  });
  listQueue = run.catch(() => {});
  return run;
}

function requestList<K extends ListKind>(kind: K): Promise<ListResult<ListItems[K]>> {
  const items: ListItems[K][] = [];
  return request<ListResult<ListItems[K]>>(
    { get: kind },
    (message) => {
      if ("done" in message) return { value: { items, complete: message.count === items.length } };
      const item = itemOf(message);
      if (item !== undefined) items.push(item as ListItems[K]);
      return undefined;
    },
    // A linha perdida pode ter sido justamente o `done`.
    { onTimeout: () => (items.length ? { value: { items, complete: false } } : undefined) },
  );
}

function itemOf(message: Message): ListItems[ListKind] | undefined {
  if ("ev" in message) return undefined;
  if ("ap" in message) return message.ap;
  if ("station" in message) return message.station;
  if ("probe" in message) return message.probe;
  if ("ip" in message) return message.ip;
  return undefined;
}

/** Eventos que a placa manda sozinha. Devolve a função que cancela. */
export function onEvent(listener: (event: MarauderEvent) => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
