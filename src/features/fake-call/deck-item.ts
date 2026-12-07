import type { DeckItem } from "@/components/action-deck";
import { Alert, Share } from "react-native";
import FakeCall, { type FakeCaller } from "../../../modules/fake-call";

// Provisório (Etapa 1): contato fixo até existir a lista de contatos (Etapa 4).
const testCaller: FakeCaller = { id: "teste", name: "Mãe" };

FakeCall.addListener("onCallAnswered", (e) => console.log("[fake-call] atendeu", e));
FakeCall.addListener("onCallEnded", (e) => console.log("[fake-call] encerrou", e));

function callNow() {
  console.log("[fake-call] token VoIP:", FakeCall.getVoipToken());
  FakeCall.callNow(testCaller);
}

// Provisório: no TestFlight não há log, então o token sai pela folha de compartilhar.
function shareToken() {
  const token = FakeCall.getVoipToken();
  if (!token) {
    Alert.alert("Sem token VoIP", "O iOS ainda não entregou o token. Abra o app de novo e tente outra vez.");
    return;
  }
  void Share.share({ message: token });
}

/** Item do deck. ← Ligar agora · → Token (provisório). Timer e Contatos chegam na Etapa 4. */
export const fakeCallItem: DeckItem = {
  key: "fake-call",
  title: "Chamada falsa",
  image: require("../../../assets/nokia-girando.gif"),
  buttons: [
    { position: "left", icon: "phone.fill", title: "Ligar agora", onPress: callNow },
    { position: "right", icon: "key.fill", title: "Token", onPress: shareToken },
  ],
};
