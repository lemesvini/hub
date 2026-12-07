// Créditos: os seus cargos intercalados com os modelos 3D (CC BY 4.0), pra
// não repetir o mesmo nome em sequência. Cada linha: cargo à esquerda, nome à direita.

export const AUTHOR = "Vinicius Lemes";

export type Credit = { role: string; name: string; /** Linha pequena sob o cargo (link do modelo). */ note?: string };

const me = (role: string): Credit => ({ role, name: AUTHOR });
const model = (title: string, author: string, url: string): Credit => ({
  role: `Modelo 3D “${title}”`,
  name: author,
  note: url,
});

export const CREDITS: Credit[] = [
  me("Criação e Direção"),
  me("Design de Produto"),
  model("Grundig Radio FR-250 Free AM FM SW", "Gherson", "skfb.ly/oINSC"),
  me("Design de Interface"),
  me("Design de Movimento"),
  model("Discman D150", "mittelwerk", "skfb.ly/otDYZ"),
  me("Design Háptico"),
  model("Microphone low-poly", "Xenvia", "skfb.ly/oTw9K"),
  me("Engenharia iOS"),
  me("Módulos Nativos"),
  model("old nokia phone low poly", "KI NG", "skfb.ly/6WNzr"),
  me("Engenharia de Áudio"),
  model("PS2 Controller", "rhcreations", "skfb.ly/ottUV"),
  me("Testes em Dispositivo"),
  model("Spotlight", "R3indeer", "skfb.ly/oJI8O"),
  me("Café e Catering"),
];

export const LICENSE_NOTE = "Modelos 3D licenciados sob Creative Commons Attribution 4.0 · creativecommons.org/licenses/by/4.0";
