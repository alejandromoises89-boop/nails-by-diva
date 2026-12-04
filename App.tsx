import React, { useState, useEffect, useCallback } from 'react';
import Header from './components/Header';
import BookingForm from './components/BookingForm';
import AdminPanel from './components/AdminPanel';
import AdminGate from './components/AdminGate';
import Confirmation from './components/Confirmation';
import ServiceCatalog from './components/ServiceCatalog';
import ReviewSection from './components/ReviewSection';
import ClientPortal from './components/ClientPortal';
import PWAInstallButton from './components/PWAInstallButton';
import OfflineIndicator from './components/OfflineIndicator';
import {
  Appointment,
  AppointmentStatus,
  AppSettings,
  Expense,
  Review,
  CatalogItem,
  ToastNotification,
  FavoriteBooking,
  PaymentRecord,
  DatabaseStatus,
  ClientProfile,
  InventoryItem,
  PushSubscriptionRecord,
  ClientNotification,
  StaffMember
} from './types';
import {
  CATALOG as DEFAULT_CATALOG,
  BANKING_DETAILS,
  BUSINESS_PHONE,
  FAVORITES_KEY,
  DEFAULT_INVENTORY,
  DEFAULT_STAFF,
  PUSH_SUBSCRIPTIONS_KEY
} from './constants';
import {
  ShieldCheck,
  Home,
  CheckCircle,
  AlertCircle,
  X,
  ClipboardList,
  Sparkles,
  Calendar
} from 'lucide-react';
import { SUPABASE_PROJECT_REF } from './src/lib/supabase';
import {
  loadAllFromDatabase,
  createOrderWithPaymentInDb,
  updateAppointmentStatusInDb,
  updateAppointmentAmountInDb,
  updateAppointmentNotesInDb,
  deleteAppointmentInDb,
  savePaymentProofInDb,
  updatePaymentRecordInDb,
  upsertServiceInDb,
  deleteServiceInDb,
  seedDefaultServicesInDb,
  upsertClientInDb,
  subscribeToBookingUpdates,
  addExpenseInDb,
  deleteExpenseInDb,
  addReviewInDb,
  saveSettingsInDb,
  upsertInventoryItemInDb,
  deleteInventoryItemInDb,
  seedDefaultInventoryInDb,
  markNotificationReadInDb,
  markAllClientNotificationsReadInDb,
  upsertStaffMemberInDb,
  deleteStaffMemberInDb,
  updateAppointmentStaffInDb,
  deletePaymentInDb,
  clearClientTestAppointmentsInDb,
  deleteClientHistoryInDb,
  deleteClientProfileInDb,
  deleteStaffHistoryInDb
} from './src/lib/database';
import { computeClientLoyaltySummary } from './src/lib/loyalty';
import {
  subscribeToSupabaseMessaging,
  sendSupabasePushMessage,
  subscribeClientToSupabasePush,
  unsubscribeClientFromSupabasePush,
  showSystemPushNotification,
  buildStatusNotificationContent,
  buildUpcomingReminderContent,
  collectDueUpcomingReminders,
  markUpcomingReminderSent,
  phonesMatch
} from './src/lib/supabaseMessaging';

const LAST_FICHA_PHONE_KEY = 'nails_by_diva_last_ficha_phone';

const App: React.FC = () => {
  const [adminToken, setAdminToken] = useState<string | null>(null);

  const [currentView, setCurrentView] = useState<
    'booking' | 'ficha' | 'admin' | 'success'
  >('booking');

  const [clients, setClients] = useState<ClientProfile[]>([]);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [inventory, setInventory] = useState<InventoryItem[]>(DEFAULT_INVENTORY);
  const [staffMembers, setStaffMembers] = useState<StaffMember[]>(DEFAULT_STAFF);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [pushSubscriptions, setPushSubscriptions] = useState<PushSubscriptionRecord[]>([]);
  const [clientNotifications, setClientNotifications] = useState<ClientNotification[]>([]);
  const [settings, setSettings] = useState<AppSettings>({
    slotInterval: 90,
    businessPhone: BUSINESS_PHONE,
    bankFamiliarAccount: BANKING_DETAILS.FAMILIAR.account,
    bankUenoAlias: BANKING_DETAILS.UENO.alias
  });
  const [favorites, setFavorites] = useState<Record<string, FavoriteBooking>>(() => {
    try {
      const saved = localStorage.getItem(FAVORITES_KEY);
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });
  const [toasts, setToasts] = useState<ToastNotification[]>([]);
  const [catalog, setCatalog] = useState<Record<string, CatalogItem>>(DEFAULT_CATALOG);
  const [lastAppointment, setLastAppointment] = useState<Appointment | null>(null);
  const [preSelectedService, setPreSelectedService] = useState<string | undefined>(
    undefined
  );
  const [preSelectedPhone, setPreSelectedPhone] = useState<string | undefined>(undefined);
  const [dbStatus, setDbStatus] = useState<DatabaseStatus>({
    connected: true,
    schemaReady: false,
    checking: true,
    missingTables: [],
    missingUpdates: [],
    projectRef: SUPABASE_PROJECT_REF,
    lastChecked: Date.now()
  });

  const addToast = useCallback(
    (message: string, type: 'success' | 'error' | 'info' = 'info') => {
      const id = Math.random().toString(36).substring(2, 9);
      setToasts((prev) => [...prev, { id, message, type }]);
      setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 4500);
    },
    []
  );

  const fetchAllData = useCallback(async () => {
    const result = await loadAllFromDatabase();
    setDbStatus(result.status);
    setCatalog(result.catalog);
    setClients(result.clients);
    setAppointments(result.appointments);
    setPayments(result.payments);
    setExpenses(result.expenses);
    setInventory(result.inventory);
    setStaffMembers(result.staffMembers);
    setReviews(result.reviews);
    setSettings(result.settings);
    setPushSubscriptions(result.pushSubscriptions);
    setClientNotifications(result.clientNotifications);
  }, []);

  useEffect(() => {
    fetchAllData();

    const unsubscribeRealtime = subscribeToBookingUpdates(() => {
      fetchAllData();
    });

    const unsubscribeMessaging = subscribeToSupabaseMessaging((notif) => {
      setClientNotifications((prev) =>
        prev.some((n) => n.id === notif.id) ? prev : [notif, ...prev].slice(0, 120)
      );

      let matchesDevice = false;
      try {
        const lastPhone = localStorage.getItem(LAST_FICHA_PHONE_KEY) || '';
        if (lastPhone && phonesMatch(lastPhone, notif.clientPhone)) {
          matchesDevice = true;
        }
        const savedSubs = JSON.parse(
          localStorage.getItem(PUSH_SUBSCRIPTIONS_KEY) || '[]'
        ) as PushSubscriptionRecord[];
        if (
          savedSubs.some(
            (s) => s.active && phonesMatch(s.clientPhone, notif.clientPhone)
          )
        ) {
          matchesDevice = true;
        }
      } catch {
        // Ignore storage read errors
      }

      if (matchesDevice) {
        showSystemPushNotification({
          title: notif.title,
          body: notif.body,
          tag: notif.id
        });
      }
    });

    return () => {
      unsubscribeRealtime();
      unsubscribeMessaging();
    };
  }, [fetchAllData]);

  // Programador automático de recordatorios para citas próximas (24h y 2h antes)
  useEffect(() => {
    if (!appointments.length) return;

    const processDueReminders = async () => {
      const dueList = collectDueUpcomingReminders(appointments);
      for (const item of dueList) {
        markUpcomingReminderSent(item.appointment.id, item.windowKey);
        const content = buildUpcomingReminderContent(item.appointment, item.hoursUntil);
        const notif = await sendSupabasePushMessage({
          clientId: item.appointment.clientId,
          clientPhone: item.appointment.phone,
          appointmentId: item.appointment.id,
          type: 'UPCOMING_REMINDER',
          title: content.title,
          body: content.body,
          statusLabel: item.windowKey
        });
        setClientNotifications((prev) =>
          prev.some((n) => n.id === notif.id) ? prev : [notif, ...prev].slice(0, 120)
        );
      }
    };

    processDueReminders();
    const timer = window.setInterval(processDueReminders, 60000);
    return () => window.clearInterval(timer);
  }, [appointments]);

  const handleCreateOrder = async (
    newAppointment: Appointment,
    newPayment: PaymentRecord
  ) => {
    const { savedToSupabase, conflict, error, clientFicha } =
      await createOrderWithPaymentInDb(newAppointment, newPayment);

    if (conflict) {
      await fetchAllData();
      const msg =
        error ||
        'Ese horario acaba de ser reservado. Por favor selecciona otro disponible.';
      addToast(msg, 'error');
      throw new Error(msg);
    }

    if (clientFicha) {
      setClients((prev) => {
        const exists = prev.some((c) => c.id === clientFicha.id);
        return exists
          ? prev.map((c) => (c.id === clientFicha.id ? clientFicha : c))
          : [clientFicha, ...prev];
      });
    }

    const linkedAppointment: Appointment = clientFicha
      ? { ...newAppointment, clientId: clientFicha.id }
      : newAppointment;
    const linkedPayment: PaymentRecord = clientFicha
      ? { ...newPayment, clientId: clientFicha.id }
      : newPayment;

    setAppointments((prev) => [linkedAppointment, ...prev]);
    setPayments((prev) => [linkedPayment, ...prev]);
    setLastAppointment(linkedAppointment);
    setCurrentView('success');
    window.scrollTo({ top: 0, behavior: 'smooth' });

    if (savedToSupabase) {
      addToast('¡Pedido y pago guardados en Supabase!', 'success');
    } else if (error) {
      addToast(
        'Pedido guardado localmente. Ejecuta el SQL en Admin para sincronizar Supabase.',
        'info'
      );
    }
  };

  const handleSaveClient = async (client: ClientProfile) => {
    setClients((prev) => {
      const exists = prev.some((c) => c.id === client.id);
      return exists
        ? prev.map((c) => (c.id === client.id ? client : c))
        : [client, ...prev];
    });
    const { error } = await upsertClientInDb(client);
    addToast(
      error ? 'Ficha guardada localmente' : 'Ficha de clienta guardada en Supabase',
      'success'
    );
  };

  const handleSelectService = (serviceId: string) => {
    setPreSelectedService(serviceId);
    setCurrentView('booking');
    setTimeout(() => {
      const bookingSection = document.getElementById('booking-section');
      if (bookingSection) {
        bookingSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }, 60);
  };

  const scrollToSection = (sectionId: string) => {
    setCurrentView('booking');
    setTimeout(() => {
      const el = document.getElementById(sectionId);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      } else {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    }, 60);
  };

  const handleUpdateStatus = async (id: string, status: AppointmentStatus) => {
    const targetApt = appointments.find((a) => a.id === id);
    const updatedAppointments = appointments.map((a) =>
      a.id === id ? { ...a, status } : a
    );
    setAppointments(updatedAppointments);

    if (targetApt) {
      setClients((prev) =>
        prev.map((c) => {
          if (
            (targetApt.clientId && c.id === targetApt.clientId) ||
            phonesMatch(c.phone, targetApt.phone)
          ) {
            const clientApts = updatedAppointments.filter((a) =>
              phonesMatch(a.phone, c.phone)
            );
            const summary = computeClientLoyaltySummary(c, clientApts, catalog);
            return {
              ...c,
              loyaltyPoints: summary.availablePoints
            };
          }
          return c;
        })
      );
    }

    const { error } = await updateAppointmentStatusInDb(id, status);
    addToast(
      error ? 'Estado actualizado localmente' : 'Estado actualizado en Supabase',
      'info'
    );

    if (targetApt && targetApt.phone) {
      const content = buildStatusNotificationContent(targetApt, status);
      const notif = await sendSupabasePushMessage({
        clientId: targetApt.clientId,
        clientPhone: targetApt.phone,
        appointmentId: targetApt.id,
        type: 'STATUS_CHANGE',
        title: content.title,
        body: content.body,
        statusLabel: status
      });
      setClientNotifications((prev) =>
        prev.some((n) => n.id === notif.id) ? prev : [notif, ...prev].slice(0, 120)
      );
    }
  };

  const handleSubscribePush = async (
    phone: string,
    fullName?: string,
    clientId?: string
  ) => {
    const { subscription, permission } = await subscribeClientToSupabasePush({
      clientPhone: phone,
      clientName: fullName,
      clientId
    });
    setPushSubscriptions((prev) => {
      const exists = prev.some((s) => s.id === subscription.id);
      return exists
        ? prev.map((s) => (s.id === subscription.id ? subscription : s))
        : [subscription, ...prev];
    });
    if (permission === 'granted') {
      addToast('Notificaciones push activadas con Supabase Messaging', 'success');
    } else if (permission === 'denied') {
      addToast(
        'Suscripción guardada, pero el navegador bloqueó avisos del sistema. Verás tus alertas en la bandeja.',
        'info'
      );
    } else {
      addToast('Suscripción registrada en Supabase Messaging', 'success');
    }
  };

  const handleUnsubscribePush = async (phone: string) => {
    await unsubscribeClientFromSupabasePush(phone);
    setPushSubscriptions((prev) =>
      prev.map((s) =>
        phonesMatch(s.clientPhone, phone) ? { ...s, active: false } : s
      )
    );
    addToast('Notificaciones push pausadas para este teléfono', 'info');
  };

  const handleMarkNotificationRead = async (id: string) => {
    setClientNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, read: true } : n))
    );
    await markNotificationReadInDb(id);
  };

  const handleMarkAllNotificationsRead = async (phone: string) => {
    setClientNotifications((prev) =>
      prev.map((n) => (phonesMatch(n.clientPhone, phone) ? { ...n, read: true } : n))
    );
    await markAllClientNotificationsReadInDb(phone);
    addToast('Alertas marcadas como leídas', 'success');
  };

  const handleSendManualPushReminder = async (apt: Appointment) => {
    if (!apt.phone) {
      addToast('Esta cita no tiene teléfono registrado para push', 'error');
      return;
    }
    const targetMs = new Date(`${apt.date}T${apt.time || '09:00'}:00`).getTime();
    const hoursUntil = Number.isNaN(targetMs)
      ? 12
      : Math.max(0.5, (targetMs - Date.now()) / (1000 * 60 * 60));
    const content = buildUpcomingReminderContent(apt, hoursUntil);
    const notif = await sendSupabasePushMessage({
      clientId: apt.clientId,
      clientPhone: apt.phone,
      appointmentId: apt.id,
      type: 'UPCOMING_REMINDER',
      title: content.title,
      body: content.body,
      statusLabel: apt.status
    });
    setClientNotifications((prev) =>
      prev.some((n) => n.id === notif.id) ? prev : [notif, ...prev].slice(0, 120)
    );
    addToast(`Alerta push enviada a ${apt.clientName}`, 'success');
  };

  const handleUpdateAmount = async (id: string, amount: number) => {
    setAppointments((prev) =>
      prev.map((a) => (a.id === id ? { ...a, amount } : a))
    );
    await updateAppointmentAmountInDb(id, amount);
  };

  const handleUpdatePayment = async (
    paymentId: string,
    appointmentId: string,
    patch: Partial<
      Pick<PaymentRecord, 'paymentStatus' | 'paidAmount' | 'referenceNumber' | 'notes'>
    >
  ) => {
    setPayments((prev) =>
      prev.map((p) => (p.id === paymentId ? { ...p, ...patch } : p))
    );
    if (patch.paymentStatus || patch.paidAmount !== undefined) {
      setAppointments((prev) =>
        prev.map((a) =>
          a.id === appointmentId
            ? {
                ...a,
                ...(patch.paymentStatus ? { paymentStatus: patch.paymentStatus } : {}),
                ...(patch.paidAmount !== undefined
                  ? { amountPaid: patch.paidAmount }
                  : {}),
                ...(patch.paymentStatus === 'PAGADO'
                  ? { status: AppointmentStatus.CONFIRMED }
                  : {})
              }
            : a
        )
      );
    }
    const { error } = await updatePaymentRecordInDb(paymentId, appointmentId, patch);
    addToast(
      error ? 'Pago actualizado localmente' : 'Pago actualizado en Supabase',
      'success'
    );
  };


  const handleUpdateSettings = async (newSettings: AppSettings) => {
    setSettings(newSettings);
    const { error } = await saveSettingsInDb(newSettings);
    addToast(
      error ? 'Ajustes guardados localmente' : 'Ajustes guardados en Supabase',
      'success'
    );
  };

  const handleSaveService = async (item: CatalogItem) => {
    setCatalog((prev) => ({ ...prev, [item.id]: item }));
    const { error } = await upsertServiceInDb(item);
    addToast(
      error
        ? 'Servicio y foto actualizados localmente'
        : 'Servicio y foto guardados en Supabase',
      'success'
    );
  };

  const handleDeleteService = async (id: string) => {
    setCatalog((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
    await deleteServiceInDb(id);
    addToast('Servicio eliminado', 'info');
  };

  const handleRestoreDefaultCatalog = async () => {
    const seeded = await seedDefaultServicesInDb();
    setCatalog(seeded);
    addToast('Catálogo y fotos reales restauradas', 'success');
  };

  const handleAddExpense = async (exp: Expense) => {
    setExpenses((prev) => [...prev, exp]);
    await addExpenseInDb(exp);
    addToast('Gasto registrado', 'success');
  };

  const handleDeleteExpense = async (id: string) => {
    setExpenses((prev) => prev.filter((e) => e.id !== id));
    await deleteExpenseInDb(id);
    addToast('Gasto eliminado', 'info');
  };

  const handleSaveInventoryItem = async (item: InventoryItem) => {
    setInventory((prev) => {
      const exists = prev.some((i) => i.id === item.id);
      return exists
        ? prev.map((i) => (i.id === item.id ? item : i))
        : [item, ...prev];
    });
    const { error } = await upsertInventoryItemInDb(item);
    addToast(
      error
        ? 'Insumo guardado localmente'
        : 'Insumo actualizado en Supabase',
      item.currentStock <= item.minStock ? 'info' : 'success'
    );
  };

  const handleDeleteInventoryItem = async (id: string) => {
    setInventory((prev) => prev.filter((i) => i.id !== id));
    await deleteInventoryItemInDb(id);
    addToast('Insumo eliminado del inventario', 'info');
  };

  const handleRestoreDefaultInventory = async () => {
    const seeded = await seedDefaultInventoryInDb();
    setInventory(seeded);
    addToast('Inventario base de insumos restaurado', 'success');
  };

  const handleSaveStaffMember = async (member: StaffMember) => {
    setStaffMembers((prev) => {
      const exists = prev.some((m) => m.id === member.id);
      return exists
        ? prev.map((m) => (m.id === member.id ? member : m))
        : [...prev, member];
    });
    const { error } = await upsertStaffMemberInDb(member);
    addToast(
      error
        ? 'Especialista guardado localmente'
        : 'Especialista guardado en Supabase',
      'success'
    );
  };

  const handleDeleteStaffMember = async (id: string) => {
    setStaffMembers((prev) => prev.filter((m) => m.id !== id));
    await deleteStaffMemberInDb(id);
    addToast('Especialista eliminado del equipo', 'info');
  };

  const handleAssignAppointmentStaff = async (
    appointmentId: string,
    staffId?: string,
    staffName?: string,
    durationMinutes?: number
  ) => {
    setAppointments((prev) =>
      prev.map((a) =>
        a.id === appointmentId
          ? {
              ...a,
              staffId: staffId || undefined,
              staffName: staffName || undefined,
              serviceDurationMinutes:
                durationMinutes !== undefined ? durationMinutes : a.serviceDurationMinutes
            }
          : a
      )
    );
    const { error } = await updateAppointmentStaffInDb(
      appointmentId,
      staffId,
      staffName,
      durationMinutes
    );
    addToast(
      error
        ? 'Asignación de técnico guardada localmente'
        : 'Asignación de técnico actualizada',
      'success'
    );
  };

  const handleUpdateNotes = async (id: string, notes: string) => {
    setAppointments((prev) =>
      prev.map((a) => (a.id === id ? { ...a, notes } : a))
    );
    await updateAppointmentNotesInDb(id, notes);
    addToast('Notas guardadas', 'success');
  };

  const handleUploadProof = async (id: string, proof: string) => {
    setAppointments((prev) =>
      prev.map((a) => (a.id === id ? { ...a, paymentProof: proof } : a))
    );
    setPayments((prev) =>
      prev.map((p) => (p.appointmentId === id ? { ...p, proofUrl: proof } : p))
    );
    if (lastAppointment?.id === id) {
      setLastAppointment({ ...lastAppointment, paymentProof: proof });
    }
    const { error } = await savePaymentProofInDb(id, proof);
    addToast(
      error
        ? 'Comprobante guardado localmente'
        : 'Comprobante guardado en Supabase',
      'success'
    );
  };

  const handleDeletePayment = async (paymentId: string) => {
    setPayments((prev) => prev.filter((p) => p.id !== paymentId));
    await deletePaymentInDb(paymentId);
    addToast('Pago eliminado del historial', 'info');
  };

  const handleClearClientTestAppointments = async (
    clientId: string,
    clientPhone: string,
    preservedClient: ClientProfile
  ) => {
    setClients((prev) => {
      const exists = prev.some((c) => c.id === preservedClient.id);
      return exists
        ? prev.map((c) => (c.id === preservedClient.id ? preservedClient : c))
        : [preservedClient, ...prev];
    });
    setAppointments((prev) =>
      prev.filter(
        (a) =>
          !(
            (clientId && a.clientId === clientId) ||
            (clientPhone && phonesMatch(a.phone, clientPhone))
          )
      )
    );
    const { deletedCount, error } = await clearClientTestAppointmentsInDb(
      clientId,
      clientPhone,
      preservedClient
    );
    addToast(
      error
        ? `Citas de prueba limpiadas localmente (${deletedCount}). Perfil y fidelidad conservados.`
        : `Se limpiaron ${deletedCount} cita(s) de prueba. Perfil y fidelidad conservados.`,
      'success'
    );
  };

  const handleDeleteClientHistory = async (clientId: string, clientPhone: string) => {
    setAppointments((prev) =>
      prev.filter((a) => a.clientId !== clientId && !phonesMatch(a.phone, clientPhone))
    );
    setPayments((prev) =>
      prev.filter((p) => p.clientId !== clientId && !phonesMatch(p.clientPhone, clientPhone))
    );
    setClientNotifications((prev) =>
      prev.filter((n) => n.clientId !== clientId && !phonesMatch(n.clientPhone, clientPhone))
    );
    setClients((prev) =>
      prev.map((c) =>
        c.id === clientId || phonesMatch(c.phone, clientPhone)
          ? {
              ...c,
              totalVisits: 0,
              totalSpent: 0,
              loyaltyPoints: 0,
              loyaltyPointsRedeemed: 0,
              loyaltyVouchers: [],
              loyaltyServiceCycles: {},
              lastVisit: undefined,
              updatedAt: Date.now()
            }
          : c
      )
    );
    await deleteClientHistoryInDb(clientId, clientPhone);
    addToast('Historial de prueba y puntos reiniciados en Supabase', 'success');
  };

  const handleDeleteClientProfile = async (clientId: string, clientPhone: string) => {
    setAppointments((prev) =>
      prev.filter((a) => a.clientId !== clientId && !phonesMatch(a.phone, clientPhone))
    );
    setPayments((prev) =>
      prev.filter((p) => p.clientId !== clientId && !phonesMatch(p.clientPhone, clientPhone))
    );
    setClientNotifications((prev) =>
      prev.filter((n) => n.clientId !== clientId && !phonesMatch(n.clientPhone, clientPhone))
    );
    setClients((prev) =>
      prev.filter((c) => c.id !== clientId && !phonesMatch(c.phone, clientPhone))
    );
    await deleteClientProfileInDb(clientId, clientPhone);
    addToast('Ficha completa e historial eliminados', 'info');
  };

  const handleDeleteStaffHistory = async (staffId: string, staffName?: string) => {
    const { deletedIds } = await deleteStaffHistoryInDb(staffId, staffName);
    if (deletedIds.length > 0) {
      setAppointments((prev) => prev.filter((a) => !deletedIds.includes(a.id)));
      setPayments((prev) => prev.filter((p) => !deletedIds.includes(p.appointmentId)));
    }
    addToast(
      `Se borraron ${deletedIds.length} cita(s) del historial de ${staffName || 'técnico'}`,
      'info'
    );
  };

  const handleAdminLoyaltyUpdate = async (
    updatedClient: ClientProfile,
    canjeLabel?: string
  ) => {
    await handleSaveClient(updatedClient);
    if (canjeLabel && updatedClient.phone) {
      const notif = await sendSupabasePushMessage({
        clientId: updatedClient.id,
        clientPhone: updatedClient.phone,
        type: 'LOYALTY_REWARD',
        title: 'Canje Diva Completado',
        body: `${updatedClient.fullName}: ${canjeLabel}. ¡Gracias por elegir Nails by Diva!`,
        statusLabel: 'CANJEADO'
      });
      setClientNotifications((prev) =>
        prev.some((n) => n.id === notif.id) ? prev : [notif, ...prev].slice(0, 120)
      );
      addToast(`Marcado CANJEADO: ${canjeLabel}`, 'success');
    }
  };

  const handleSaveFavorite = (phone: string, fav: FavoriteBooking) => {
    const next = { ...favorites, [phone]: fav };
    setFavorites(next);
    try {
      localStorage.setItem(FAVORITES_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage errors
    }
    addToast('Perfil Diva guardado', 'success');
  };

  const resetView = () => {
    setLastAppointment(null);
    setPreSelectedService(undefined);
    setPreSelectedPhone(undefined);
    setCurrentView('booking');
  };

  return (
    <div className="min-h-screen bg-brand-50 text-brand-900 font-sans flex flex-col pb-16 md:pb-0">
      <Header />

      {/* Barra Superior Compacta — accesible sin login */}
      <div className="bg-white/95 backdrop-blur-md border-b border-brand-200 px-3 sm:px-5 py-2 flex justify-between items-center gap-2 sticky top-0 z-50">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            onClick={() => setCurrentView('booking')}
            className="text-xs font-serif font-bold tracking-wider text-brand-900 hover:text-gold-600 transition-colors truncate"
          >
            NAILS by Diva · Reservas Online
          </button>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <PWAInstallButton />

          <button
            onClick={() =>
              setCurrentView(currentView === 'ficha' ? 'booking' : 'ficha')
            }
            className={`hidden sm:flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold transition-all min-h-[40px] ${
              currentView === 'ficha'
                ? 'bg-brand-900 text-white'
                : 'bg-brand-50 border border-brand-200 text-brand-900 hover:bg-brand-100'
            }`}
          >
            <ClipboardList className="w-3.5 h-3.5 text-gold-600" />
            <span>Mi Ficha</span>
          </button>

          <button
            onClick={() =>
              setCurrentView(currentView === 'admin' ? 'booking' : 'admin')
            }
            className="hidden md:flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-brand-100 text-brand-900 text-xs font-bold hover:bg-brand-200 transition-all min-h-[40px]"
          >
            {currentView === 'admin' ? (
              <Home className="w-4 h-4" />
            ) : (
              <ShieldCheck className="w-4 h-4 text-gold-600" />
            )}
            <span>{currentView === 'admin' ? 'Ver Sitio Web' : 'Panel Admin'}</span>
          </button>
        </div>
      </div>

      {/* Toasts */}
      <div className="fixed top-16 right-4 z-[100] flex flex-col gap-2 max-w-xs w-full pointer-events-none">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={`pointer-events-auto flex items-center gap-3 p-4 rounded-xl shadow-2xl border animate-in slide-in-from-right-10 duration-300 ${
              toast.type === 'success'
                ? 'bg-green-50 border-green-200 text-green-800'
                : toast.type === 'error'
                ? 'bg-red-50 border-red-200 text-red-800'
                : 'bg-blue-50 border-blue-200 text-blue-800'
            }`}
          >
            {toast.type === 'success' && <CheckCircle className="w-5 h-5 shrink-0" />}
            {toast.type === 'error' && <AlertCircle className="w-5 h-5 shrink-0" />}
            <span className="text-sm font-medium flex-1">{toast.message}</span>
            <button onClick={() => setToasts((prev) => prev.filter((t) => t.id !== toast.id))}>
              <X className="w-4 h-4" />
            </button>
          </div>
        ))}
      </div>

      <main className="flex-grow container mx-auto px-3 sm:px-4 py-8 relative">
        {currentView === 'booking' && (
          <div className="animate-in fade-in duration-700 space-y-12">
            <PWAInstallButton variant="banner" />
            <div id="catalog-section">
              <ServiceCatalog catalog={catalog} onSelectService={handleSelectService} />
            </div>
            <div id="booking-section">
              <BookingForm
                catalog={catalog}
                onCreateOrder={handleCreateOrder}
                onRefreshSlots={fetchAllData}
                preSelectedService={preSelectedService}
                preSelectedPhone={preSelectedPhone}
                existingAppointments={appointments}
                clients={clients}
                staffMembers={staffMembers}
                favorites={favorites}
                settings={settings}
              />
            </div>
            <ReviewSection
              reviews={reviews}
              onAddReview={async (rev) => {
                setReviews((prev) => [rev, ...prev]);
                const { error } = await addReviewInDb(rev);
                addToast(
                  error ? 'Reseña guardada localmente' : '¡Gracias por tu reseña!',
                  'success'
                );
              }}
            />
          </div>
        )}

        {currentView === 'ficha' && (
          <ClientPortal
            clients={clients}
            appointments={appointments}
            payments={payments}
            catalog={catalog}
            pushSubscriptions={pushSubscriptions}
            clientNotifications={clientNotifications}
            onSaveClient={handleSaveClient}
            onSubscribePush={handleSubscribePush}
            onUnsubscribePush={handleUnsubscribePush}
            onMarkNotificationRead={handleMarkNotificationRead}
            onMarkAllNotificationsRead={handleMarkAllNotificationsRead}
            onClearTestAppointments={handleClearClientTestAppointments}
            onGoToBooking={(srvId) => {
              if (srvId) {
                handleSelectService(srvId);
              } else {
                scrollToSection('booking-section');
              }
            }}
          />
        )}

        {currentView === 'success' && lastAppointment && (
          <Confirmation
            appointment={lastAppointment}
            onBack={resetView}
            settings={settings}
            onUploadProof={handleUploadProof}
            onSaveFavorite={handleSaveFavorite}
          />
        )}

        {currentView === 'admin' &&
          (!adminToken ? (
            <AdminGate
              onAuthenticated={(token) => setAdminToken(token)}
              onCancel={() => setCurrentView('booking')}
            />
          ) : (
            <AdminPanel
              appointments={appointments}
              payments={payments}
              clients={clients}
              settings={settings}
              expenses={expenses}
              inventory={inventory}
              catalog={catalog}
              staffMembers={staffMembers}
              pushSubscriptions={pushSubscriptions}
              dbStatus={dbStatus}
              onRefreshData={fetchAllData}
              onUpdateStatus={handleUpdateStatus}
              onSendPushReminder={handleSendManualPushReminder}
              onUpdateAmount={handleUpdateAmount}
              onUpdatePayment={handleUpdatePayment}
              onSaveClient={handleSaveClient}
              onAdminLoyaltyUpdate={handleAdminLoyaltyUpdate}
              onDeletePayment={handleDeletePayment}
              onClearTestAppointments={handleClearClientTestAppointments}
              onDeleteClientHistory={handleDeleteClientHistory}
              onDeleteClientProfile={handleDeleteClientProfile}
              onDeleteStaffHistory={handleDeleteStaffHistory}
              onSaveStaffMember={handleSaveStaffMember}
              onDeleteStaffMember={handleDeleteStaffMember}
              onAssignAppointmentStaff={handleAssignAppointmentStaff}
              onUpdateSettings={handleUpdateSettings}
              onSaveService={handleSaveService}
              onDeleteService={handleDeleteService}
              onRestoreDefaultCatalog={handleRestoreDefaultCatalog}
              onSaveInventoryItem={handleSaveInventoryItem}
              onDeleteInventoryItem={handleDeleteInventoryItem}
              onRestoreDefaultInventory={handleRestoreDefaultInventory}
              onDelete={async (id) => {
                setAppointments((prev) => prev.filter((a) => a.id !== id));
                setPayments((prev) => prev.filter((p) => p.appointmentId !== id));
                await deleteAppointmentInDb(id);
                addToast('Pedido eliminado', 'info');
              }}
              onAddExpense={handleAddExpense}
              onDeleteExpense={handleDeleteExpense}
              onUpdateNotes={handleUpdateNotes}
              onSaveFavorite={handleSaveFavorite}
            />
          ))}
      </main>

      <footer className="border-t border-brand-300 bg-brand-100 py-10 mt-10 text-center">
        <div className="flex flex-wrap justify-center gap-8 mb-6 border-t border-brand-200 pt-6 w-fit mx-auto px-4">
          <button
            onClick={() => setCurrentView('booking')}
            className={`text-xs uppercase tracking-widest flex items-center gap-2 ${
              currentView === 'booking'
                ? 'text-brand-900 font-bold border-b-2 border-brand-900 pb-1'
                : 'text-brand-400'
            }`}
          >
            <Home className="w-4 h-4" /> Inicio
          </button>
          <button
            onClick={() => setCurrentView('ficha')}
            className={`text-xs uppercase tracking-widest flex items-center gap-2 ${
              currentView === 'ficha'
                ? 'text-brand-900 font-bold border-b-2 border-brand-900 pb-1'
                : 'text-brand-400'
            }`}
          >
            <ClipboardList className="w-4 h-4" /> Mi Ficha
          </button>
          <button
            onClick={() => setCurrentView('admin')}
            className={`text-xs uppercase tracking-widest flex items-center gap-2 ${
              currentView === 'admin'
                ? 'text-brand-900 font-bold border-b-2 border-brand-900 pb-1'
                : 'text-brand-400'
            }`}
          >
            <ShieldCheck className="w-4 h-4" /> Admin
          </button>
        </div>
        <p className="text-brand-400 text-[10px] uppercase tracking-widest">
          © {new Date().getFullYear()} Nails by Diva. Studio Premium.
        </p>
      </footer>

      {/* Navegación móvil fija inferior (Android / iPhone) */}
      <nav
        aria-label="Navegación principal móvil"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-md border-t border-brand-200 pb-safe"
      >
        <div className="grid grid-cols-4 h-14">
          <button
            type="button"
            onClick={() => scrollToSection('catalog-section')}
            className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold ${
              currentView === 'booking' ? 'text-brand-900' : 'text-brand-400'
            }`}
          >
            <Sparkles className="w-4 h-4" />
            <span>Servicios</span>
          </button>
          <button
            type="button"
            onClick={() => scrollToSection('booking-section')}
            className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold ${
              currentView === 'booking' ? 'text-brand-900' : 'text-brand-400'
            }`}
          >
            <Calendar className="w-4 h-4" />
            <span>Reservar</span>
          </button>
          <button
            type="button"
            onClick={() => setCurrentView('ficha')}
            className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold ${
              currentView === 'ficha' ? 'text-brand-900' : 'text-brand-400'
            }`}
          >
            <ClipboardList className="w-4 h-4" />
            <span>Mi Ficha</span>
          </button>
          <button
            type="button"
            onClick={() => setCurrentView('admin')}
            className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold ${
              currentView === 'admin' ? 'text-brand-900' : 'text-brand-400'
            }`}
          >
            <ShieldCheck className="w-4 h-4" />
            <span>Admin</span>
          </button>
        </div>
      </nav>

      <OfflineIndicator />
    </div>
  );
};

export default App;
