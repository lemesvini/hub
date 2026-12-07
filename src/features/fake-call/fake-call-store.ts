import * as Crypto from "expo-crypto";
import { useSyncExternalStore } from "react";
import { Alert } from "react-native";
import { cancelAnimation, withSpring } from "react-native-reanimated";
import FakeCall from "../../../modules/fake-call";
import { cancelCall, scheduleCall } from "./api";
import * as storage from "./storage";
import { clampMinutes, PX_PER_MIN, timerMinutes } from "./timer-dial";
import type { ActiveCall, FakeCaller } from "./types";

type State = {
  callers: FakeCaller[];
  defaultId: string | null;
  active: ActiveCall | null;
  /** Esperando o servidor (agendar ou cancelar). */
  busy: boolean;
  /** Seletor de minutos aberto no lugar do deck. */
  pickerOpen: boolean;
  /** Minuto inteiro sob a agulha. */
  pickerValue: number;
};

function initialState(): State {
  let callers = storage.loadCallers();
  let defaultId = storage.loadDefaultId();
  // Primeira vez: já vem um contato pronto, marcado como padrão.
  if (callers == null) {
    const mae: FakeCaller = { id: Crypto.randomUUID(), name: "Mãe" };
    callers = [mae];
    defaultId = mae.id;
    storage.saveCallers(callers);
    storage.saveDefaultId(defaultId);
  }
  const active = storage.loadActive();
  return {
    callers,
    defaultId,
    active: active && active.fireAt > Date.now() ? active : null,
    busy: false,
    pickerOpen: false,
    pickerValue: 5,
  };
}

let state = initialState();
const listeners = new Set<() => void>();

function set(patch: Partial<State>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useFakeCall() {
  return useSyncExternalStore(subscribe, () => state);
}

export function getCaller(id: string) {
  return state.callers.find((c) => c.id === id);
}

/** O padrão de um estado. Em componentes, passe o estado do `useFakeCall()`:
 * o React Compiler memoriza chamadas sem argumento e não veria a troca. */
export function defaultCallerOf(s: Pick<State, "callers" | "defaultId">): FakeCaller | undefined {
  return s.callers.find((c) => c.id === s.defaultId) ?? s.callers[0];
}

function defaultCaller() {
  return defaultCallerOf(state);
}

// ── Contatos ─────────────────────────────────────────────

export function newCallerId() {
  return Crypto.randomUUID();
}

/** Cria ou atualiza. O primeiro contato vira padrão. */
export function saveCaller(caller: FakeCaller, makeDefault: boolean) {
  const exists = state.callers.some((c) => c.id === caller.id);
  const callers = exists ? state.callers.map((c) => (c.id === caller.id ? caller : c)) : [...state.callers, caller];
  const defaultId = makeDefault || !state.defaultId ? caller.id : state.defaultId;
  storage.saveCallers(callers);
  storage.saveDefaultId(defaultId);
  set({ callers, defaultId });
}

export function deleteCaller(id: string) {
  const callers = state.callers.filter((c) => c.id !== id);
  // Apagou o padrão: o primeiro que sobrar assume.
  const defaultId = state.defaultId === id ? (callers[0]?.id ?? null) : state.defaultId;
  storage.saveCallers(callers);
  storage.saveDefaultId(defaultId);
  set({ callers, defaultId });
}

export function setDefault(id: string) {
  storage.saveDefaultId(id);
  set({ defaultId: id });
}

/** Escolhe um contato da Agenda e cria um contato fake com nome e telefone dele. */
export async function importContact() {
  let picked: { name: string; phone: string } | null;
  try {
    picked = await FakeCall.pickContact();
  } catch (error) {
    Alert.alert("Não deu para importar", (error as Error).message);
    return;
  }
  if (!picked) return;
  const phone = picked.phone.trim() || undefined;
  const existing = phone && state.callers.find((c) => c.phone === phone);
  if (existing) {
    Alert.alert("Já está na lista", `${existing.name} já usa esse telefone.`);
    return;
  }
  saveCaller({ id: newCallerId(), name: picked.name.trim() || phone || "Contato", phone }, false);
}

/** Mostra a tela de chamada agora (sem servidor), para testar um contato. */
export function previewCall(caller: FakeCaller) {
  FakeCall.callNow(caller);
}

// ── Timer ────────────────────────────────────────────────

function setActive(active: ActiveCall | null) {
  storage.saveActive(active);
  set({ active });
}

/** A chamada já tocou (ou devia ter tocado): some da tela. */
export function clearIfFired() {
  if (state.active && state.active.fireAt <= Date.now()) setActive(null);
}

/**
 * Agenda a chamada do contato padrão no Supabase. Se falhar, avisa na hora:
 * a pessoa precisa saber que não vai tocar antes de guardar o celular.
 * Uma chamada já agendada é substituída.
 */
export async function scheduleIn(delayMs: number) {
  if (state.busy) return;
  const caller = defaultCaller();
  if (!caller) {
    Alert.alert("Nenhum contato", "Crie um contato em Contatos antes de agendar.");
    return;
  }
  const token = FakeCall.getVoipToken();
  if (!token) {
    Alert.alert("Não vai tocar", "O iPhone ainda não liberou as chamadas para o hub. Feche e abra o app e tente de novo.");
    return;
  }

  set({ busy: true });
  try {
    if (state.active) await cancelCall(state.active.id).catch(() => undefined);
    const fireAt = Date.now() + delayMs;
    const { id } = await scheduleCall(token, fireAt, caller);
    setActive({ id, fireAt, callerName: caller.name });
  } catch (error) {
    setActive(null);
    Alert.alert("Não vai tocar", `Não deu para agendar a chamada. ${(error as Error).message}`);
  } finally {
    set({ busy: false });
  }
}

// ── Seletor de minutos ───────────────────────────────────

const PICKER_SPRING = { damping: 20, stiffness: 180 };
// Quanto o "arremesso" do dedo ainda empurra a régua depois de soltar.
const FLING_S = 0.15;

let scanFrom = 0;

/** Abre o seletor no lugar do deck, no último valor escolhido. */
export function openTimerPicker() {
  timerMinutes.value = state.pickerValue;
  set({ pickerOpen: true });
}

export function closeTimerPicker() {
  set({ pickerOpen: false });
}

/** O dedo começou a arrastar: pega a régua onde ela estiver, mesmo no meio da mola. */
export function beginTimerScan() {
  cancelAnimation(timerMinutes);
  scanFrom = timerMinutes.value;
}

/** Arrastar pra esquerda aumenta (a régua anda junto). Devolve true ao passar de minuto, pra vibrar. */
export function timerScanBy(translationX: number) {
  const value = clampMinutes(scanFrom - translationX / PX_PER_MIN);
  timerMinutes.value = value;
  const shown = Math.round(value);
  if (shown === state.pickerValue) return false;
  set({ pickerValue: shown });
  return true;
}

/** Soltou: segue com a velocidade do dedo e assenta no minuto mais próximo. */
export function endTimerScan(velocityX: number) {
  const projected = clampMinutes(timerMinutes.value - (velocityX * FLING_S) / PX_PER_MIN);
  const target = Math.round(projected);
  set({ pickerValue: target });
  timerMinutes.value = withSpring(target, { ...PICKER_SPRING, velocity: -velocityX / PX_PER_MIN });
}

/** Agenda com o minuto escolhido e volta pro deck. */
export function confirmTimer() {
  set({ pickerOpen: false });
  void scheduleIn(state.pickerValue * 60_000);
}

export async function cancelActive() {
  const active = state.active;
  if (!active || state.busy) return;
  set({ busy: true });
  try {
    await cancelCall(active.id);
    setActive(null);
  } catch (error) {
    Alert.alert("Não deu para cancelar", `A chamada ainda pode tocar. ${(error as Error).message}`);
  } finally {
    set({ busy: false });
  }
}
