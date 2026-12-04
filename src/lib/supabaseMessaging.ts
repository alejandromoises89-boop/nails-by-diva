import { RealtimeChannel } from '@supabase/supabase-js';
import {
  Appointment,
  AppointmentStatus,
  ClientNotification,
  ClientNotificationType,
  PushSubscriptionRecord
} from '../../types';
import {
  CLIENT_NOTIFICATIONS_KEY,
  PUSH_SUBSCRIPTIONS_KEY,
  SENT_REMINDERS_KEY
} from '../../constants';
import { formatDate } from '../../utils';
import { supabase } from './supabase';
import { calculatePointsForServiceAmount } from './loyalty';

const CHANNEL_NAME = 'diva-push-messaging';
let sharedChannel: RealtimeChannel | null = null;

const readJson = <T>(key: string, fallback: T): T => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
};

const writeJson = (key: string, value: unknown) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors
  }
};

export const normalizePhoneDigits = (phone?: string): string => {
  const digits = (phone || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('09') && digits.length >= 9) {
    return `595${digits.slice(1)}`;
  }
  return digits;
};

export const phonesMatch = (a?: string, b?: string): boolean => {
  const da = normalizePhoneDigits(a);
  const db = normalizePhoneDigits(b);
  if (!da || !db) return false;
  if (da === db) return true;
  if (da.length >= 8 && db.length >= 8) {
    return da.slice(-8) === db.slice(-8);
  }
  return false;
};

export const getNotificationPermissionState = ():
  | 'granted'
  | 'denied'
  | 'default'
  | 'unsupported' => {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
};

export const detectClientPlatform = (): string => {
  if (typeof navigator === 'undefined') return 'PC / Web';
  const ua = navigator.userAgent.toLowerCase();
  if (/iphone|ipad|ipod/.test(ua)) return 'iPhone / iPad';
  if (/android/.test(ua)) return 'Android';
  return 'PC / Web';
};

export const showSystemPushNotification = async ({
  title,
  body,
  tag,
  url = '/'
}: {
  title: string;
  body: string;
  tag?: string;
  url?: string;
}): Promise<boolean> => {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return false;
  }
  if (Notification.permission !== 'granted') {
    return false;
  }

  const options: NotificationOptions & { renotify?: boolean } = {
    body,
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    tag: tag || 'nails-diva-push',
    renotify: true,
    data: { url }
  };

  try {
    if ('serviceWorker' in navigator) {
      const reg = await Promise.race([
        navigator.serviceWorker.ready,
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 1500))
      ]);
      if (reg && 'showNotification' in reg) {
        await reg.showNotification(title, options);
        return true;
      }
    }
    new Notification(title, options);
    return true;
  } catch {
    try {
      new Notification(title, { body, icon: '/pwa-192x192.png', tag });
      return true;
    } catch {
      return false;
    }
  }
};

export const mapRowToPushSubscription = (row: any): PushSubscriptionRecord => ({
  id: row.id,
  clientId: row.client_id || undefined,
  clientPhone: row.client_phone || '',
  clientName: row.client_name || undefined,
  channelTopic: row.channel_topic || '',
  permissionStatus: (row.permission_status as 'granted' | 'denied' | 'default') || 'default',
  platform: row.platform || 'PC / Web',
  notifyUpcoming: row.notify_upcoming !== false,
  notifyStatus: row.notify_status !== false,
  active: row.active !== false,
  lastSeenAt: row.last_seen_at ? new Date(row.last_seen_at).getTime() : Date.now()
});

export const mapRowToClientNotification = (row: any): ClientNotification => ({
  id: row.id,
  clientId: row.client_id || undefined,
  clientPhone: row.client_phone || '',
  appointmentId: row.appointment_id || undefined,
  type: (row.type as ClientNotificationType) || 'STATUS_CHANGE',
  title: row.title || 'Nails by Diva',
  body: row.body || '',
  statusLabel: row.status_label || undefined,
  read: Boolean(row.read),
  deliveredPush: Boolean(row.delivered_push),
  createdAt: row.created_at ? new Date(row.created_at).getTime() : Date.now()
});

export const subscribeClientToSupabasePush = async ({
  clientPhone,
  clientName,
  clientId
}: {
  clientPhone: string;
  clientName?: string;
  clientId?: string;
}): Promise<{
  subscription: PushSubscriptionRecord;
  permission: 'granted' | 'denied' | 'default' | 'unsupported';
  savedToSupabase: boolean;
}> => {
  let permission = getNotificationPermissionState();
  if (permission === 'default' && typeof window !== 'undefined' && 'Notification' in window) {
    try {
      permission = await Notification.requestPermission();
    } catch {
      permission = getNotificationPermissionState();
    }
  }

  const digits = normalizePhoneDigits(clientPhone) || String(Date.now());
  const normalizedPerm: 'granted' | 'denied' | 'default' =
    permission === 'granted' ? 'granted' : permission === 'denied' ? 'denied' : 'default';

  const subscription: PushSubscriptionRecord = {
    id: `SUB-${digits}`,
    clientId,
    clientPhone: clientPhone.trim(),
    clientName: clientName?.trim() || undefined,
    channelTopic: `client:${digits}`,
    permissionStatus: normalizedPerm,
    platform: detectClientPlatform(),
    notifyUpcoming: true,
    notifyStatus: true,
    active: true,
    lastSeenAt: Date.now()
  };

  const prevSubs = readJson<PushSubscriptionRecord[]>(PUSH_SUBSCRIPTIONS_KEY, []);
  const nextSubs = prevSubs.some((s) => s.id === subscription.id)
    ? prevSubs.map((s) => (s.id === subscription.id ? subscription : s))
    : [subscription, ...prevSubs];
  writeJson(PUSH_SUBSCRIPTIONS_KEY, nextSubs);

  const { error } = await supabase.from('push_subscriptions').upsert(
    {
      id: subscription.id,
      client_id: subscription.clientId || null,
      client_phone: subscription.clientPhone,
      client_name: subscription.clientName || null,
      channel_topic: subscription.channelTopic,
      permission_status: subscription.permissionStatus,
      platform: subscription.platform,
      notify_upcoming: subscription.notifyUpcoming,
      notify_status: subscription.notifyStatus,
      active: true,
      last_seen_at: new Date().toISOString()
    },
    { onConflict: 'id' }
  );

  if (normalizedPerm === 'granted') {
    await showSystemPushNotification({
      title: 'Alertas Nails by Diva activadas ✨',
      body: 'Te avisaremos por este dispositivo cuando tu turno cambie de estado o esté próximo.',
      tag: `welcome-${subscription.id}`
    });
  }

  return {
    subscription,
    permission,
    savedToSupabase: !error
  };
};

export const unsubscribeClientFromSupabasePush = async (clientPhone: string) => {
  const digits = normalizePhoneDigits(clientPhone);
  if (!digits) return;
  const subId = `SUB-${digits}`;

  const prevSubs = readJson<PushSubscriptionRecord[]>(PUSH_SUBSCRIPTIONS_KEY, []);
  writeJson(
    PUSH_SUBSCRIPTIONS_KEY,
    prevSubs.map((s) => (s.id === subId ? { ...s, active: false } : s))
  );

  await supabase
    .from('push_subscriptions')
    .update({ active: false, last_seen_at: new Date().toISOString() })
    .eq('id', subId);
};

export const sendSupabasePushMessage = async ({
  clientId,
  clientPhone,
  appointmentId,
  type,
  title,
  body,
  statusLabel
}: {
  clientId?: string;
  clientPhone: string;
  appointmentId?: string;
  type: ClientNotificationType;
  title: string;
  body: string;
  statusLabel?: string;
}): Promise<ClientNotification> => {
  const notif: ClientNotification = {
    id: `NTF-${Date.now()}-${Math.random().toString(36).substring(2, 6).toUpperCase()}`,
    clientId,
    clientPhone,
    appointmentId,
    type,
    title,
    body,
    statusLabel,
    read: false,
    deliveredPush: true,
    createdAt: Date.now()
  };

  const prev = readJson<ClientNotification[]>(CLIENT_NOTIFICATIONS_KEY, []);
  writeJson(CLIENT_NOTIFICATIONS_KEY, [notif, ...prev].slice(0, 120));

  await supabase.from('client_notifications').insert({
    id: notif.id,
    client_id: notif.clientId || null,
    client_phone: notif.clientPhone,
    appointment_id: notif.appointmentId || null,
    type: notif.type,
    title: notif.title,
    body: notif.body,
    status_label: notif.statusLabel || null,
    read: false,
    delivered_push: true
  });

  // Broadcast via Supabase Messaging channel for instant delivery across devices
  try {
    if (sharedChannel) {
      await sharedChannel.send({
        type: 'broadcast',
        event: 'push_alert',
        payload: notif
      });
    } else {
      const tempChannel = supabase.channel(CHANNEL_NAME);
      tempChannel.subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          await tempChannel.send({
            type: 'broadcast',
            event: 'push_alert',
            payload: notif
          });
          setTimeout(() => supabase.removeChannel(tempChannel), 500);
        }
      });
    }
  } catch {
    // Non-blocking broadcast error
  }

  return notif;
};

export const subscribeToSupabaseMessaging = (
  onMessage: (notification: ClientNotification) => void
): (() => void) => {
  const seenIds = new Set<string>();

  const emitOnce = (notif: ClientNotification) => {
    if (!notif?.id || seenIds.has(notif.id)) return;
    seenIds.add(notif.id);
    onMessage(notif);
  };

  const channel = supabase
    .channel(CHANNEL_NAME, { config: { broadcast: { self: true } } })
    .on('broadcast', { event: 'push_alert' }, ({ payload }) => {
      if (payload && payload.id) {
        emitOnce(payload as ClientNotification);
      }
    })
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'client_notifications' },
      (payload) => {
        if (payload.new) {
          emitOnce(mapRowToClientNotification(payload.new));
        }
      }
    )
    .subscribe();

  sharedChannel = channel;

  return () => {
    if (sharedChannel === channel) {
      sharedChannel = null;
    }
    supabase.removeChannel(channel);
  };
};

export const buildStatusNotificationContent = (
  apt: Appointment,
  status: AppointmentStatus
): { title: string; body: string } => {
  const firstName = (apt.clientName || 'Diva').split(' ')[0];
  const dateLabel = apt.date ? formatDate(apt.date) : 'tu fecha reservada';

  switch (status) {
    case AppointmentStatus.CONFIRMED:
      return {
        title: `Turno confirmado · ${apt.service}`,
        body: `¡Hola ${firstName}! Tu cita para el ${dateLabel} a las ${apt.time} hs está confirmada. ¡Te esperamos!`
      };
    case AppointmentStatus.IN_REVIEW:
      return {
        title: `Comprobante en revisión · ${apt.service}`,
        body: `Hola ${firstName}, estamos verificando tu pago para la cita del ${apt.date} a las ${apt.time} hs.`
      };
    case AppointmentStatus.COMPLETED: {
      const earnedPts = calculatePointsForServiceAmount(apt.amount || 0);
      return {
        title: `Servicio finalizado · +${earnedPts} pts Diva`,
        body: `¡Gracias por visitarnos, ${firstName}! Sumaste ${earnedPts} puntos de fidelidad por tu ${apt.service}.`
      };
    }
    case AppointmentStatus.CANCELLED:
      return {
        title: `Turno cancelado · ${apt.service}`,
        body: `Hola ${firstName}, tu turno del ${apt.date} a las ${apt.time} hs fue cancelado y el horario quedó liberado.`
      };
    default:
      return {
        title: `Actualización de cita · ${apt.service}`,
        body: `Hola ${firstName}, el estado de tu cita del ${apt.date} a las ${apt.time} hs es: ${status}.`
      };
  }
};

export const buildUpcomingReminderContent = (
  apt: Appointment,
  hoursUntil: number
): { title: string; body: string } => {
  const firstName = (apt.clientName || 'Diva').split(' ')[0];
  if (hoursUntil <= 3) {
    return {
      title: `Tu cita es hoy a las ${apt.time} hs`,
      body: `Hola ${firstName}, te recordamos tu turno de ${apt.service} hoy en Nails by Diva.`
    };
  }
  return {
    title: `Recordatorio de cita próxima · ${apt.date}`,
    body: `Hola ${firstName}, tienes reservado ${apt.service} para el ${formatDate(
      apt.date
    )} a las ${apt.time} hs.`
  };
};

export const collectDueUpcomingReminders = (
  appointments: Appointment[]
): Array<{ appointment: Appointment; windowKey: '24h' | '2h'; hoursUntil: number }> => {
  const sentMap = readJson<Record<string, number>>(SENT_REMINDERS_KEY, {});
  const nowMs = Date.now();
  const due: Array<{ appointment: Appointment; windowKey: '24h' | '2h'; hoursUntil: number }> = [];

  for (const apt of appointments) {
    if (
      apt.status === AppointmentStatus.CANCELLED ||
      apt.status === AppointmentStatus.COMPLETED
    ) {
      continue;
    }
    if (!apt.date || !apt.time) continue;
    const target = new Date(`${apt.date}T${apt.time}:00`);
    if (Number.isNaN(target.getTime())) continue;

    const diffMs = target.getTime() - nowMs;
    if (diffMs <= 0 || diffMs > 24 * 60 * 60 * 1000) continue;

    const hoursUntil = diffMs / (1000 * 60 * 60);
    const windowKey: '24h' | '2h' = hoursUntil <= 2.5 ? '2h' : '24h';
    const dedupeKey = `${apt.id}:${windowKey}`;

    if (!sentMap[dedupeKey]) {
      due.push({ appointment: apt, windowKey, hoursUntil });
    }
  }

  return due;
};

export const markUpcomingReminderSent = (appointmentId: string, windowKey: '24h' | '2h') => {
  const sentMap = readJson<Record<string, number>>(SENT_REMINDERS_KEY, {});
  sentMap[`${appointmentId}:${windowKey}`] = Date.now();
  writeJson(SENT_REMINDERS_KEY, sentMap);
};
