// "abre o tetris", "abre a lista de compras": o Hubby navega pelo app.
// Rotas abrem por cima (o Hubby continua lá na volta); o que toma o lugar do
// deck (jogos, rádio, créditos) fecha o Hubby antes (`depois`).
import { openCredits } from "@/features/credits";
import { listDestinations } from "@/features/lists";
import { games, openMinigames, playGame } from "@/features/minigames";
import { openRadio } from "@/features/radio";
import { router, type Href } from "expo-router";
import { z } from "zod";
import type { AssistantIntent } from "./types";

type Destino = { nome: string; link?: string; abrir?: () => void };

function destinos(): Destino[] {
  return [
    { nome: "listas", link: "/lists" },
    ...listDestinations().map((l) => ({ nome: `lista ${l.nome}`, link: l.link })),
    { nome: "memos", link: "/voice-memos" },
    { nome: "estações de rádio", link: "/radio" },
    { nome: "rádio", abrir: () => void openRadio() },
    { nome: "contatos da chamada falsa", link: "/fake-call" },
    { nome: "ajustes do spotify", link: "/spotify-settings" },
    { nome: "jogos", abrir: openMinigames },
    ...games.map((g) => ({
      nome: g.title.toLowerCase(),
      abrir: () => {
        openMinigames();
        playGame(g.key);
      },
    })),
    { nome: "créditos", abrir: openCredits },
  ];
}

export type OpenArgs = { destino: string };

export function openIntent(): AssistantIntent<OpenArgs> {
  const lista = destinos();
  const nomes = lista.map((d) => d.nome) as [string, ...string[]];
  const argsSchema = z.object({ destino: z.enum(nomes) });
  const { $schema: _ignored, ...schema } = z.toJSONSchema(argsSchema) as Record<string, unknown>;
  const umaLista = lista.find((d) => d.nome.startsWith("lista "));

  return {
    name: "app.open",
    ajuda: "abrir telas e jogos",
    description: `Abre uma parte do app ("abre", "abrir", "vai pra", "quero jogar"). Destinos: ${nomes.join(", ")}.`,
    examples: [
      { pedido: "abre o tetris", args: { destino: games[0]?.title.toLowerCase() ?? "jogos" } },
      ...(umaLista
        ? [{ pedido: `abre a ${umaLista.nome.toLowerCase()}`, args: { destino: umaLista.nome } }]
        : []),
      { pedido: "mostra meus memos", args: { destino: "memos" } },
    ],
    schema,

    parse(args) {
      return argsSchema.parse(args);
    },

    async run({ destino }) {
      const d = destinos().find((x) => x.nome === destino);
      if (!d) throw new Error(`Não achei ${destino}.`);
      const resumo = `Abri ${destino}`;
      if (d.link) {
        router.push(d.link as Href);
        return { resumo, link: d.link };
      }
      return { resumo, depois: d.abrir };
    },
  };
}
