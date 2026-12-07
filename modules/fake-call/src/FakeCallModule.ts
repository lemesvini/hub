import { NativeModule, requireNativeModule } from "expo";

/** Contato fake. Mesmo formato no storage do app e no payload do push VoIP. */
export type FakeCaller = {
  id: string;
  /** Nome grande na tela de chamada. */
  name: string;
  /** Se bater com um contato da Agenda, o iOS mostra o nome e a foto dele. */
  phone?: string;
  /** Arquivo de som empacotado no app; vazio = toque padrão do iPhone. */
  ringtone?: string;
  video?: boolean;
  /** Só o nome do arquivo (`<id>.m4a`), em Documents/fake-call/. */
  voiceFile?: string;
};

export type CallEvent = {
  /** UUID da chamada no CallKit. */
  callId: string;
  callerId: string;
};

type FakeCallEvents = {
  onCallAnswered(event: CallEvent): void;
  onCallEnded(event: CallEvent): void;
};

declare class FakeCallModule extends NativeModule<FakeCallEvents> {
  /** Token VoIP (hex) do aparelho; null até o iOS entregar o primeiro. */
  getVoipToken(): string | null;
  /**
   * Abre o seletor de contatos do iPhone (sem pedir permissão da Agenda).
   * null = cancelou. `name` pode vir vazio (contato só com telefone).
   */
  pickContact(): Promise<{ name: string; phone: string } | null>;
  /** Mostra a tela de chamada recebida agora, sem servidor. */
  callNow(caller: FakeCaller): void;
}

export default requireNativeModule<FakeCallModule>("FakeCall");
