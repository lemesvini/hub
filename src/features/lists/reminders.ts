// Lembretes dos itens (ListItem.remindAt): notificação local agendada no iOS,
// com o id do item como identificador. API do expo-notifications (docs do SDK 58).
import * as Notifications from "expo-notifications";
import { router } from "expo-router";
import { useEffect } from "react";

// Com o app aberto, o lembrete aparece como banner (sem isso, o iOS não mostra).
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

/** Pede a permissão na primeira vez. false = negada (só nos Ajustes do iOS). */
export async function ensureNotificationPermission() {
  // Não pedimos permissão provisória, então "granted" basta.
  const allowed = (s: Notifications.NotificationPermissionsStatus) => s.granted;
  const current = await Notifications.getPermissionsAsync();
  if (allowed(current)) return true;
  if (!current.canAskAgain) return false;
  return allowed(
    await Notifications.requestPermissionsAsync({
      ios: { allowAlert: true, allowSound: true },
    }),
  );
}

/** Agenda (ou reagenda) o lembrete do item. Horário no passado não agenda. */
export async function scheduleReminder(opts: {
  itemId: string;
  title: string;
  listName: string;
  listId: string;
  at: number;
}) {
  if (opts.at <= Date.now()) return;
  await Notifications.scheduleNotificationAsync({
    identifier: opts.itemId,
    content: {
      title: opts.title,
      body: opts.listName,
      sound: true,
      data: { url: `/lists/${opts.listId}` },
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date: new Date(opts.at),
    },
  });
}

/** Resolve mesmo se não houver lembrete com esse id. */
export function cancelReminder(itemId: string) {
  void Notifications.cancelScheduledNotificationAsync(itemId);
}

function openFrom(response: Notifications.NotificationResponse | null) {
  const url = response?.notification.request.content.data?.url;
  if (typeof url === "string") router.push(url as never);
}

/** Tocar no lembrete abre a lista dele (também com o app fechado). Usar no _layout. */
export function useReminderTaps() {
  useEffect(() => {
    let active = true;
    void Notifications.getLastNotificationResponseAsync().then((response) => {
      if (!active || !response) return;
      openFrom(response);
      void Notifications.clearLastNotificationResponseAsync();
    });
    const sub = Notifications.addNotificationResponseReceivedListener(
      (response) => {
        openFrom(response);
        void Notifications.clearLastNotificationResponseAsync();
      },
    );
    return () => {
      active = false;
      sub.remove();
    };
  }, []);
}
