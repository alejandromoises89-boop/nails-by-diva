import React, { useState, useMemo, useEffect } from 'react';
import {
  User,
  Phone,
  Mail,
  Sparkles,
  Calendar,
  Save,
  Search,
  CheckCircle,
  CreditCard,
  Clock,
  Award,
  Bell,
  BellOff,
  CheckCheck,
  ShieldCheck,
  Trash2
} from 'lucide-react';
import {
  Appointment,
  CatalogItem,
  ClientNotification,
  ClientProfile,
  PaymentMethod,
  PaymentRecord,
  PushSubscriptionRecord
} from '../types';
import {
  LOYALTY_FIRST_REDEMPTION_POINTS,
  NAIL_SHAPES,
  PAYMENT_METHODS
} from '../constants';
import { formatCurrency } from '../utils';
import { normalizePhoneId } from '../src/lib/database';
import {
  computeClientLoyaltySummary,
  freezeClientLoyaltySnapshot
} from '../src/lib/loyalty';
import {
  getNotificationPermissionState,
  phonesMatch
} from '../src/lib/supabaseMessaging';

const LAST_FICHA_PHONE_KEY = 'nails_by_diva_last_ficha_phone';

interface ClientPortalProps {
  clients: ClientProfile[];
  appointments: Appointment[];
  payments: PaymentRecord[];
  catalog: Record<string, CatalogItem>;
  pushSubscriptions?: PushSubscriptionRecord[];
  clientNotifications?: ClientNotification[];
  onSaveClient: (client: ClientProfile) => Promise<void>;
  onSubscribePush?: (
    phone: string,
    fullName?: string,
    clientId?: string
  ) => Promise<void>;
  onUnsubscribePush?: (phone: string) => Promise<void>;
  onMarkNotificationRead?: (id: string) => Promise<void>;
  onMarkAllNotificationsRead?: (phone: string) => Promise<void>;
  onClearTestAppointments?: (
    clientId: string,
    clientPhone: string,
    preservedClient: ClientProfile
  ) => Promise<void>;
  onGoToBooking: (serviceId?: string) => void;
}

const ClientPortal: React.FC<ClientPortalProps> = ({
  clients,
  appointments,
  payments,
  catalog,
  pushSubscriptions = [],
  clientNotifications = [],
  onSaveClient,
  onSubscribePush,
  onUnsubscribePush,
  onMarkNotificationRead,
  onMarkAllNotificationsRead,
  onClearTestAppointments,
  onGoToBooking
}) => {
  const [phoneQuery, setPhoneQuery] = useState(() => {
    try {
      return localStorage.getItem(LAST_FICHA_PHONE_KEY) || '';
    } catch {
      return '';
    }
  });
  const [activeClientId, setActiveClientId] = useState<string | null>(() => {
    try {
      const saved = localStorage.getItem(LAST_FICHA_PHONE_KEY);
      if (saved && saved.replace(/\D/g, '').length >= 6) {
        return normalizePhoneId(saved);
      }
      return null;
    } catch {
      return null;
    }
  });
  const [saving, setSaving] = useState(false);
  const [confirmClearTestHistory, setConfirmClearTestHistory] = useState(false);
  const [clearingTestHistory, setClearingTestHistory] = useState(false);
  const [togglingPush, setTogglingPush] = useState(false);
  const [pushPermState, setPushPermState] = useState(() =>
    getNotificationPermissionState()
  );

  const matchedClient = useMemo(() => {
    if (!activeClientId) return null;
    return (
      clients.find(
        (c) => c.id === activeClientId || phonesMatch(c.phone, phoneQuery)
      ) || null
    );
  }, [clients, activeClientId, phoneQuery]);

  const [form, setForm] = useState<Partial<ClientProfile>>({});

  useEffect(() => {
    if (matchedClient) {
      setForm(matchedClient);
    } else if (activeClientId && phoneQuery.trim()) {
      setForm((prev) =>
        prev.id === activeClientId
          ? prev
          : {
              id: activeClientId,
              fullName: '',
              phone: phoneQuery.trim(),
              nailShape: 'Almendra',
              preferredPayment: PaymentMethod.TRANSFER,
              totalVisits: 0,
              totalSpent: 0,
              loyaltyPoints: 0,
              loyaltyPointsRedeemed: 0,
              loyaltyVouchers: []
            }
      );
    }
  }, [matchedClient, activeClientId, phoneQuery]);

  const activePhone = form.phone || matchedClient?.phone || phoneQuery.trim();

  const clientAppointments = useMemo(() => {
    if (!activePhone.replace(/\D/g, '')) return [];
    return appointments.filter((a) => phonesMatch(a.phone, activePhone));
  }, [appointments, activePhone]);

  const loyaltySummary = useMemo(() => {
    return computeClientLoyaltySummary(
      matchedClient || form,
      clientAppointments,
      catalog
    );
  }, [matchedClient, form, clientAppointments, catalog]);

  const activePushSub = useMemo(() => {
    if (!activePhone.replace(/\D/g, '')) return null;
    return (
      pushSubscriptions.find(
        (s) => s.active && phonesMatch(s.clientPhone, activePhone)
      ) || null
    );
  }, [pushSubscriptions, activePhone]);

  const myNotifications = useMemo(() => {
    if (!activePhone.replace(/\D/g, '')) return [];
    return clientNotifications
      .filter((n) => phonesMatch(n.clientPhone, activePhone))
      .slice()
      .sort((a, b) => b.createdAt - a.createdAt);
  }, [clientNotifications, activePhone]);

  const unreadNotificationsCount = useMemo(
    () => myNotifications.filter((n) => !n.read).length,
    [myNotifications]
  );

  const handleLookupPhone = (e: React.FormEvent) => {
    e.preventDefault();
    const digits = phoneQuery.replace(/\D/g, '');
    if (digits.length < 6) return;
    const id = normalizePhoneId(digits);
    try {
      localStorage.setItem(LAST_FICHA_PHONE_KEY, phoneQuery.trim());
    } catch {
      // Ignore storage error
    }
    const existing = clients.find(
      (c) => c.id === id || phonesMatch(c.phone, digits)
    );
    if (existing) {
      setActiveClientId(existing.id);
      setForm(existing);
    } else {
      setActiveClientId(id);
      setForm({
        id,
        fullName: '',
        phone: phoneQuery.trim(),
        email: '',
        nailShape: 'Almendra',
        preferredPayment: PaymentMethod.TRANSFER,
        totalVisits: 0,
        totalSpent: 0,
        loyaltyPoints: 0,
        loyaltyPointsRedeemed: 0,
        loyaltyVouchers: []
      });
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.fullName?.trim() || !form.phone?.trim()) return;
    setSaving(true);
    try {
      const id = form.id || normalizePhoneId(form.phone);
      const record: ClientProfile = {
        id,
        fullName: form.fullName.trim(),
        phone: form.phone.trim(),
        email: form.email?.trim() || undefined,
        birthDate: form.birthDate || undefined,
        preferredService: form.preferredService || undefined,
        preferredPayment: form.preferredPayment || PaymentMethod.TRANSFER,
        nailShape: form.nailShape || undefined,
        allergiesNotes: form.allergiesNotes?.trim() || undefined,
        totalVisits: form.totalVisits || clientAppointments.length || 0,
        totalSpent: form.totalSpent || 0,
        loyaltyPoints: loyaltySummary.availablePoints,
        loyaltyPointsRedeemed: loyaltySummary.redeemedPoints,
        loyaltyVouchers: form.loyaltyVouchers || matchedClient?.loyaltyVouchers || [],
        loyaltyServiceCycles:
          form.loyaltyServiceCycles || matchedClient?.loyaltyServiceCycles || {},
        lastVisit: form.lastVisit,
        createdAt: form.createdAt || Date.now(),
        updatedAt: Date.now()
      };
      await onSaveClient(record);
      setActiveClientId(record.id);
      try {
        localStorage.setItem(LAST_FICHA_PHONE_KEY, record.phone);
      } catch {
        // Ignore storage error
      }
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePush = async () => {
    if (!activePhone.replace(/\D/g, '')) return;
    setTogglingPush(true);
    try {
      if (activePushSub && onUnsubscribePush) {
        await onUnsubscribePush(activePhone);
      } else if (onSubscribePush) {
        await onSubscribePush(
          activePhone,
          form.fullName || matchedClient?.fullName,
          matchedClient?.id || form.id || normalizePhoneId(activePhone)
        );
      }
      setPushPermState(getNotificationPermissionState());
    } finally {
      setTogglingPush(false);
    }
  };

  const serviceOptions = useMemo(() => Object.values(catalog || {}), [catalog]);
  const hasActiveForm = Boolean(matchedClient || activeClientId);

  return (
    <div className="w-full max-w-5xl mx-auto px-2 sm:px-4 pb-20 space-y-8 animate-in fade-in duration-500">
      <div className="text-center space-y-2">
        <p className="text-xs font-semibold tracking-[0.28em] uppercase text-brand-800/75">
          Perfil Personalizado · Sin Login
        </p>
        <h2 className="font-serif text-3xl sm:text-4xl text-brand-900">
          Mi Ficha de Clienta
        </h2>
        <p className="text-sm text-brand-800 max-w-xl mx-auto">
          Ingresa tu WhatsApp para consultar tus turnos, historial de pagos y guardar tus
          preferencias de uñas directamente sin contraseñas.
        </p>
      </div>

      {/* Buscador rápido por WhatsApp */}
      <div className="bg-white p-6 md:p-8 rounded-3xl border border-brand-200 shadow-sm">
        <form
          onSubmit={handleLookupPhone}
          className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-end"
        >
          <div className="flex-1 space-y-1.5">
            <label className="text-xs font-semibold uppercase tracking-wider text-brand-400">
              Buscar o Crear Ficha con tu WhatsApp
            </label>
            <div className="relative">
              <Phone className="w-4 h-4 text-brand-300 absolute left-4 top-1/2 -translate-y-1/2" />
              <input
                type="tel"
                value={phoneQuery}
                onChange={(e) => setPhoneQuery(e.target.value)}
                placeholder="Ej: 0981 123 456"
                className="w-full bg-brand-50 border border-brand-200 pl-11 pr-4 py-3.5 rounded-2xl outline-none focus:border-brand-900 font-semibold"
              />
            </div>
          </div>
          <button
            type="submit"
            className="px-6 py-3.5 bg-brand-900 text-white rounded-2xl text-xs font-bold uppercase tracking-wider hover:bg-black transition-colors flex items-center justify-center gap-2 min-h-[48px]"
          >
            <Search className="w-4 h-4 text-gold-400" /> Abrir Mi Ficha
          </button>
        </form>
      </div>

      {hasActiveForm && (
        <div className="space-y-8">
          {/* PROGRAMA DE PUNTOS DE FIDELIDAD DIVA CLUB */}
          <div className="bg-white p-6 md:p-8 rounded-3xl border border-brand-200 space-y-6">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-brand-100 pb-5">
              <div className="flex items-start gap-3.5">
                <div className="p-3 bg-brand-900 text-gold-400 rounded-2xl shrink-0">
                  <Award className="w-6 h-6" />
                </div>
                <div>
                  <p className="text-xs font-semibold text-gold-600 flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5" /> Programa de Fidelidad Diva Club · Nivel {loyaltySummary.tier} · Solo Lectura
                  </p>
                  <h3 className="font-serif text-2xl md:text-3xl text-brand-900">
                    Tus Puntos y Canjes por Servicio
                  </h3>
                  <p className="text-xs text-brand-400 mt-0.5">
                    Al alcanzar {LOYALTY_FIRST_REDEMPTION_POINTS} pts para tu primer canje, el estudio marca el servicio o cuenta como <strong>CANJEADO</strong> y reinicia el contador desde 0.
                  </p>
                </div>
              </div>

              <div className="bg-brand-50 border border-brand-200 rounded-2xl px-4 py-3 min-w-[235px] space-y-1.5">
                <div className="flex items-center justify-between text-xs font-semibold text-brand-800">
                  <span>
                    {loyaltySummary.firstRedemptionReady
                      ? '¡1er Canje Disponible!'
                      : 'Meta 1er Canje'}
                  </span>
                  <span className="font-mono tabular-nums text-brand-900">
                    {loyaltySummary.availablePoints}/{LOYALTY_FIRST_REDEMPTION_POINTS} pts
                  </span>
                </div>
                <div className="h-2 bg-brand-200 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-gold-500 rounded-full transition-all duration-500"
                    style={{
                      width: `${Math.min(
                        100,
                        Math.round(
                          (loyaltySummary.availablePoints /
                            LOYALTY_FIRST_REDEMPTION_POINTS) *
                            100
                        )
                      )}%`
                    }}
                  />
                </div>
              </div>
            </div>

            {/* KPIs de Fidelidad (Solo Lectura) */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
              <div className="bg-brand-900 text-white p-5 rounded-2xl">
                <p className="text-xs font-semibold text-gold-400">Puntos en Ciclo Actual</p>
                <p className="text-3xl font-mono tabular-nums font-bold mt-1.5">
                  {loyaltySummary.availablePoints}
                </p>
                <p className="text-[11px] text-brand-200/80 mt-1">
                  {loyaltySummary.firstRedemptionReady
                    ? 'Meta cumplida · solicitar en studio'
                    : `Meta: ${LOYALTY_FIRST_REDEMPTION_POINTS} pts`}
                </p>
              </div>
              <div className="bg-brand-50 border border-brand-200 p-5 rounded-2xl">
                <p className="text-xs font-semibold text-brand-400">Servicios Finalizados</p>
                <p className="text-3xl font-mono tabular-nums font-bold text-brand-900 mt-1.5">
                  {loyaltySummary.completedCount}
                </p>
                <p className="text-[11px] text-brand-400 mt-1 font-mono tabular-nums">
                  {loyaltySummary.earnedPoints} pts históricos
                </p>
              </div>
              <div className="bg-brand-50 border border-brand-200 p-5 rounded-2xl">
                <p className="text-xs font-semibold text-brand-400">Puntos en Camino</p>
                <p className="text-3xl font-mono tabular-nums font-bold text-gold-600 mt-1.5">
                  +{loyaltySummary.pendingPoints}
                </p>
                <p className="text-[11px] text-brand-400 mt-1">Al finalizar citas activas</p>
              </div>
              <div className="bg-brand-50 border border-brand-200 p-5 rounded-2xl">
                <p className="text-xs font-semibold text-brand-400">Canjes Completados</p>
                <p className="text-3xl font-mono tabular-nums font-bold text-brand-800 mt-1.5">
                  {loyaltySummary.totalRedeemedCycles}
                </p>
                <p className="text-[11px] text-brand-400 mt-1 font-mono tabular-nums">
                  {loyaltySummary.redeemedPoints} pts canjeados
                  {loyaltySummary.lastRedemptionAt
                    ? ` · ${new Date(loyaltySummary.lastRedemptionAt).toLocaleDateString('es-ES')}`
                    : ''}
                </p>
              </div>
            </div>

            {/* Desglose por Servicio (Solo Lectura) */}
            <div className="space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <h4 className="font-serif text-xl text-brand-900">
                  Puntos y Estado por Servicio
                </h4>
                <span className="text-[11px] text-brand-400">
                  El administrador gestiona edición, estado CANJEADO y reinicio de cuenta
                </span>
              </div>

              {loyaltySummary.serviceBreakdown.length === 0 ? (
                <div className="p-5 rounded-2xl bg-brand-50 border border-brand-200 text-xs text-brand-800">
                  Aún no registras puntos por servicio en este ciclo. Tus puntos se sumarán automáticamente al finalizar tus citas.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                  {loyaltySummary.serviceBreakdown.map((svc) => (
                    <div
                      key={svc.serviceKey}
                      className={`p-4 rounded-2xl border space-y-2.5 ${
                        svc.status === 'CANJEADO'
                          ? 'bg-green-50/70 border-green-300'
                          : svc.status === 'LISTO_CANJE'
                          ? 'bg-amber-50/70 border-gold-400'
                          : 'bg-brand-50 border-brand-200'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="font-serif text-lg text-brand-900 leading-tight">
                          {svc.serviceTitle}
                        </p>
                        <span
                          className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full whitespace-nowrap shrink-0 ${
                            svc.status === 'CANJEADO'
                              ? 'bg-green-700 text-white'
                              : svc.status === 'LISTO_CANJE'
                              ? 'bg-gold-500 text-brand-900'
                              : 'bg-white text-brand-800 border border-brand-200'
                          }`}
                        >
                          {svc.status === 'CANJEADO'
                            ? 'CANJEADO'
                            : svc.status === 'LISTO_CANJE'
                            ? 'Listo para Canje'
                            : 'Acumulando'}
                        </span>
                      </div>

                      <div className="flex items-baseline justify-between text-xs">
                        <span className="font-mono tabular-nums font-bold text-brand-900 text-base">
                          {svc.currentPoints} / {LOYALTY_FIRST_REDEMPTION_POINTS} pts
                        </span>
                        <span className="text-[11px] text-brand-400 font-mono tabular-nums">
                          {svc.redeemedCycles} canje(s) · {svc.completedInCycle} cita(s)
                        </span>
                      </div>

                      <div className="h-1.5 bg-white rounded-full overflow-hidden border border-brand-200/70">
                        <div
                          className={`h-full rounded-full transition-all ${
                            svc.status === 'CANJEADO' ? 'bg-green-600' : 'bg-gold-500'
                          }`}
                          style={{ width: `${svc.progressPct}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Historial de Canjes Realizados (CANJEADO) */}
            {loyaltySummary.usedVouchers.length > 0 && (
              <div className="space-y-3 pt-2 border-t border-brand-100">
                <h4 className="font-serif text-lg text-brand-900">
                  Historial de Canjes Marcados por el Studio
                </h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {loyaltySummary.usedVouchers.map((voucher) => (
                    <div
                      key={voucher.code}
                      className="p-4 rounded-2xl bg-green-50 border border-green-200 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-green-800 font-mono">
                          CANJEADO · {voucher.pointsCost} pts
                        </p>
                        <p className="font-serif text-lg text-brand-900 truncate">
                          {voucher.label}
                        </p>
                        <p className="text-[11px] text-brand-800/80">
                          {voucher.serviceTitle || 'Cuenta general'} ·{' '}
                          {new Date(voucher.usedAt || voucher.createdAt).toLocaleDateString('es-ES')}
                        </p>
                      </div>
                      <span className="px-3 py-1 rounded-full bg-green-700 text-white text-[10px] font-bold uppercase shrink-0">
                        Canjeado
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Movimientos de Puntos */}
            {loyaltySummary.history.length > 0 && (
              <div className="space-y-2.5 pt-2 border-t border-brand-100">
                <p className="text-xs font-semibold text-brand-400">
                  Movimientos de Puntos Recientes
                </p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2 max-h-[210px] overflow-y-auto pr-1">
                  {loyaltySummary.history.slice(0, 8).map((entry) => (
                    <div
                      key={entry.id}
                      className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-brand-50 border border-brand-100 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-brand-900 truncate">
                          {entry.title}
                        </p>
                        <p className="text-[11px] text-brand-400">
                          {entry.date} · {entry.detail}
                        </p>
                      </div>
                      <span
                        className={`font-mono tabular-nums font-bold whitespace-nowrap shrink-0 ${
                          entry.type === 'EARNED'
                            ? 'text-green-700'
                            : entry.type === 'REDEEMED'
                            ? 'text-red-600'
                            : 'text-gold-600'
                        }`}
                      >
                        {entry.type === 'REDEEMED' ? 'CANJEADO -' : '+'}
                        {entry.points} pts
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Formulario de Ficha Personal */}
            <form
              onSubmit={handleSave}
              className="lg:col-span-7 bg-white p-6 md:p-8 rounded-3xl border border-brand-200 shadow-sm space-y-5"
            >
              <div className="flex items-center justify-between border-b border-brand-100 pb-4">
                <div>
                  <h3 className="font-serif text-2xl text-brand-900">Datos de la Ficha</h3>
                  <p className="text-xs text-brand-400">
                    Guardado en Supabase · {form.totalVisits || 0} visitas registradas
                  </p>
                </div>
                <span className="font-mono text-xs text-brand-400">{form.id}</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold uppercase tracking-wider text-brand-400">
                    Nombre Completo *
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-brand-300 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      required
                      value={form.fullName || ''}
                      onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                      className="w-full bg-brand-50 border border-brand-200 pl-10 pr-4 py-3 rounded-xl outline-none focus:border-brand-900 font-semibold"
                      placeholder="Tu nombre"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold uppercase tracking-wider text-brand-400">
                    WhatsApp *
                  </label>
                  <div className="relative">
                    <Phone className="w-4 h-4 text-brand-300 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="tel"
                      required
                      value={form.phone || ''}
                      onChange={(e) => setForm({ ...form, phone: e.target.value })}
                      className="w-full bg-brand-50 border border-brand-200 pl-10 pr-4 py-3 rounded-xl outline-none focus:border-brand-900 font-semibold"
                      placeholder="0981 123 456"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold uppercase tracking-wider text-brand-400">
                    Email
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-brand-300 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      value={form.email || ''}
                      onChange={(e) => setForm({ ...form, email: e.target.value })}
                      className="w-full bg-brand-50 border border-brand-200 pl-10 pr-4 py-3 rounded-xl outline-none focus:border-brand-900"
                      placeholder="correo@ejemplo.com"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold uppercase tracking-wider text-brand-400">
                    Fecha de Cumpleaños
                  </label>
                  <input
                    type="date"
                    value={form.birthDate || ''}
                    onChange={(e) => setForm({ ...form, birthDate: e.target.value })}
                    className="w-full bg-brand-50 border border-brand-200 px-4 py-3 rounded-xl outline-none focus:border-brand-900"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold uppercase tracking-wider text-brand-400">
                    Forma de Uña Favorita
                  </label>
                  <select
                    value={form.nailShape || ''}
                    onChange={(e) => setForm({ ...form, nailShape: e.target.value })}
                    className="w-full bg-brand-50 border border-brand-200 px-4 py-3 rounded-xl outline-none focus:border-brand-900 font-semibold"
                  >
                    <option value="">Seleccionar forma...</option>
                    {NAIL_SHAPES.map((shape) => (
                      <option key={shape} value={shape}>
                        {shape}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold uppercase tracking-wider text-brand-400">
                    Servicio Favorito
                  </label>
                  <select
                    value={form.preferredService || ''}
                    onChange={(e) =>
                      setForm({ ...form, preferredService: e.target.value })
                    }
                    className="w-full bg-brand-50 border border-brand-200 px-4 py-3 rounded-xl outline-none focus:border-brand-900 font-semibold"
                  >
                    <option value="">Seleccionar servicio...</option>
                    {serviceOptions.map((srv) => (
                      <option key={srv.id} value={srv.id}>
                        {srv.title}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5 sm:col-span-2">
                  <label className="text-xs font-semibold uppercase tracking-wider text-brand-400">
                    Forma de Pago Habitual
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {PAYMENT_METHODS.map((pm) => (
                      <button
                        key={pm}
                        type="button"
                        onClick={() => setForm({ ...form, preferredPayment: pm })}
                        className={`py-2.5 px-3 rounded-xl text-xs font-bold border transition-colors min-h-[42px] ${
                          form.preferredPayment === pm
                            ? 'bg-brand-900 text-white border-brand-900'
                            : 'bg-brand-50 text-brand-800 border-brand-200'
                        }`}
                      >
                        {pm}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5 sm:col-span-2">
                  <label className="text-xs font-semibold uppercase tracking-wider text-brand-400">
                    Alergias, Sensibilidad o Tonos Preferidos
                  </label>
                  <textarea
                    rows={3}
                    value={form.allergiesNotes || ''}
                    onChange={(e) => setForm({ ...form, allergiesNotes: e.target.value })}
                    placeholder="Ej: Cutícula sensible, tonos milky y francesita fina..."
                    className="w-full bg-brand-50 border border-brand-200 p-3.5 rounded-xl outline-none focus:border-brand-900 text-sm resize-none"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-3 pt-2">
                <button
                  type="submit"
                  disabled={saving}
                  className="flex-1 py-4 bg-brand-900 text-white rounded-2xl text-xs font-bold uppercase tracking-wider hover:bg-black transition-colors flex items-center justify-center gap-2 min-h-[48px] disabled:opacity-50"
                >
                  <Save className="w-4 h-4 text-gold-400" />
                  {saving ? 'Guardando...' : 'Guardar Mi Ficha'}
                </button>
                <button
                  type="button"
                  onClick={() => onGoToBooking(form.preferredService)}
                  className="px-6 py-4 bg-gold-500 text-white rounded-2xl text-xs font-bold uppercase tracking-wider hover:bg-gold-600 transition-colors min-h-[48px]"
                >
                  Reservar Turno
                </button>
              </div>
            </form>

            {/* Columna Derecha: Notificaciones Push (Supabase Messaging) + Historial */}
            <div className="lg:col-span-5 space-y-6">
              {/* Notificaciones Push vía Supabase Messaging */}
              <div className="bg-white p-6 md:p-7 rounded-3xl border border-brand-200 shadow-sm space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold text-gold-600">
                      Supabase Messaging · Tiempo Real
                    </p>
                    <h3 className="font-serif text-xl text-brand-900">
                      Notificaciones Push de Turnos
                    </h3>
                  </div>
                  <span
                    className={`text-xs font-semibold whitespace-nowrap ${
                      activePushSub ? 'text-green-700' : 'text-brand-400'
                    }`}
                  >
                    {activePushSub ? 'Activas' : 'Inactivas'}
                  </span>
                </div>

                <p className="text-xs text-brand-800 leading-relaxed">
                  Recibe avisos instantáneos en tu PC, Android o iPhone (PWA) cuando confirmemos
                  tu pago, cambie el estado de tu cita o falte poco para tu horario.
                </p>

                {onSubscribePush && (
                  <button
                    type="button"
                    disabled={togglingPush}
                    onClick={handleTogglePush}
                    className={`w-full py-3 px-4 rounded-xl text-xs font-semibold transition-colors flex items-center justify-center gap-2 ${
                      activePushSub
                        ? 'bg-brand-50 border border-brand-200 text-brand-900 hover:bg-brand-100'
                        : 'bg-brand-900 text-white hover:bg-black'
                    }`}
                  >
                    {activePushSub ? (
                      <>
                        <BellOff className="w-4 h-4 text-brand-400" />
                        {togglingPush ? 'Actualizando...' : 'Pausar Notificaciones Push'}
                      </>
                    ) : (
                      <>
                        <Bell className="w-4 h-4 text-gold-400" />
                        {togglingPush
                          ? 'Activando alertas...'
                          : 'Activar Alertas Push en Este Dispositivo'}
                      </>
                    )}
                  </button>
                )}

                {pushPermState === 'denied' && (
                  <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 px-3 py-2 rounded-xl">
                    Los avisos del navegador están bloqueados; seguirás viendo todas tus
                    alertas aquí en tu bandeja de Supabase Messaging.
                  </p>
                )}

                {myNotifications.length > 0 && (
                  <div className="space-y-2 pt-2 border-t border-brand-100">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-brand-800">
                        Bandeja de Alertas ({myNotifications.length})
                      </span>
                      {unreadNotificationsCount > 0 && onMarkAllNotificationsRead && (
                        <button
                          type="button"
                          onClick={() => onMarkAllNotificationsRead(activePhone)}
                          className="text-[11px] font-semibold text-gold-600 hover:text-brand-900 flex items-center gap-1"
                        >
                          <CheckCheck className="w-3.5 h-3.5" /> Marcar leídas
                        </button>
                      )}
                    </div>

                    <div className="space-y-2 max-h-[220px] overflow-y-auto pr-1">
                      {myNotifications.slice(0, 10).map((ntf) => (
                        <button
                          key={ntf.id}
                          type="button"
                          onClick={() => !ntf.read && onMarkNotificationRead?.(ntf.id)}
                          className={`w-full text-left p-3 rounded-2xl border transition-colors space-y-1 ${
                            ntf.read
                              ? 'bg-brand-50/50 border-brand-100'
                              : 'bg-amber-50/60 border-amber-200'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-brand-900 truncate">
                              {ntf.title}
                            </span>
                            {!ntf.read && (
                              <span className="w-2 h-2 rounded-full bg-gold-500 shrink-0" />
                            )}
                          </div>
                          <p className="text-xs text-brand-800 leading-snug">{ntf.body}</p>
                          <p className="text-[10px] text-brand-400 font-mono">
                            {new Date(ntf.createdAt).toLocaleString('es-ES')}
                          </p>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Historial de Turnos y Pagos de la Clienta */}
              <div className="bg-white p-6 md:p-8 rounded-3xl border border-brand-200 shadow-sm space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-brand-100 pb-4">
                  <h3 className="font-serif text-2xl text-brand-900">
                    Historial de Pedidos
                  </h3>
                  {clientAppointments.length > 0 &&
                    onClearTestAppointments &&
                    !confirmClearTestHistory && (
                      <button
                        type="button"
                        onClick={() => setConfirmClearTestHistory(true)}
                        className="px-3 py-2 bg-amber-50 border border-amber-200 text-amber-900 rounded-xl text-[11px] font-bold hover:bg-amber-100 transition-colors flex items-center gap-1.5"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Limpiar Historial de Pruebas
                      </button>
                    )}
                </div>

                {confirmClearTestHistory &&
                  clientAppointments.length > 0 &&
                  onClearTestAppointments && (
                    <div className="p-4 rounded-2xl bg-amber-50 border border-amber-300 space-y-3">
                      <p className="text-xs text-amber-950 font-medium leading-relaxed">
                        Se eliminarán únicamente tus <strong>{clientAppointments.length} cita(s)</strong> de prueba. Tu ficha personal y tus <strong>{loyaltySummary.availablePoints} pts</strong> de fidelidad actuales se conservarán intactos.
                      </p>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={clearingTestHistory}
                          onClick={async () => {
                            if (!activePhone.trim()) return;
                            setClearingTestHistory(true);
                            try {
                              const resolvedId =
                                matchedClient?.id ||
                                form.id ||
                                normalizePhoneId(activePhone);
                              const baseProfile: ClientProfile = {
                                id: resolvedId,
                                authUserId: matchedClient?.authUserId || form.authUserId,
                                fullName:
                                  (form.fullName || matchedClient?.fullName || 'Cliente').trim(),
                                phone: activePhone.trim(),
                                email: form.email || matchedClient?.email,
                                birthDate: form.birthDate || matchedClient?.birthDate,
                                preferredService:
                                  form.preferredService || matchedClient?.preferredService,
                                preferredPayment:
                                  form.preferredPayment ||
                                  matchedClient?.preferredPayment ||
                                  PaymentMethod.TRANSFER,
                                nailShape: form.nailShape || matchedClient?.nailShape,
                                allergiesNotes:
                                  form.allergiesNotes || matchedClient?.allergiesNotes,
                                totalVisits:
                                  form.totalVisits ?? matchedClient?.totalVisits ?? 0,
                                totalSpent:
                                  form.totalSpent ?? matchedClient?.totalSpent ?? 0,
                                loyaltyPoints:
                                  matchedClient?.loyaltyPoints ?? form.loyaltyPoints ?? 0,
                                loyaltyPointsRedeemed:
                                  matchedClient?.loyaltyPointsRedeemed ??
                                  form.loyaltyPointsRedeemed ??
                                  0,
                                loyaltyVouchers:
                                  matchedClient?.loyaltyVouchers ??
                                  form.loyaltyVouchers ??
                                  [],
                                loyaltyServiceCycles:
                                  matchedClient?.loyaltyServiceCycles ??
                                  form.loyaltyServiceCycles ??
                                  {},
                                lastVisit: form.lastVisit || matchedClient?.lastVisit,
                                createdAt:
                                  matchedClient?.createdAt || form.createdAt || Date.now(),
                                updatedAt: Date.now()
                              };
                              const preserved = freezeClientLoyaltySnapshot(
                                baseProfile,
                                clientAppointments,
                                catalog
                              );
                              await onClearTestAppointments(
                                preserved.id,
                                preserved.phone,
                                preserved
                              );
                              setConfirmClearTestHistory(false);
                            } finally {
                              setClearingTestHistory(false);
                            }
                          }}
                          className="px-4 py-2 bg-red-600 text-white rounded-xl text-xs font-bold hover:bg-red-700 disabled:opacity-50"
                        >
                          {clearingTestHistory
                            ? 'Limpiando...'
                            : 'Confirmar Limpiar Citas'}
                        </button>
                        <button
                          type="button"
                          disabled={clearingTestHistory}
                          onClick={() => setConfirmClearTestHistory(false)}
                          className="px-4 py-2 bg-white border border-brand-200 text-brand-800 rounded-xl text-xs font-semibold hover:bg-brand-50"
                        >
                          Cancelar
                        </button>
                      </div>
                    </div>
                  )}

                {clientAppointments.length === 0 ? (
                  <div className="py-10 text-center space-y-3 text-brand-400">
                    <Sparkles className="w-8 h-8 mx-auto text-gold-500" />
                    <p className="text-sm">
                      Aún no tienes turnos registrados con este número.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1">
                    {clientAppointments.map((apt) => {
                      const pay = payments.find((p) => p.appointmentId === apt.id);
                      return (
                        <div
                          key={apt.id}
                          className="p-4 rounded-2xl bg-brand-50 border border-brand-200 space-y-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-serif text-lg text-brand-900">
                              {apt.service}
                            </span>
                            <span className="font-mono tabular-nums font-bold text-sm text-brand-900">
                              {formatCurrency(apt.amount || 0)}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-3 text-xs text-brand-800">
                            <span className="flex items-center gap-1">
                              <Calendar className="w-3.5 h-3.5 text-gold-600" /> {apt.date}
                            </span>
                            <span className="flex items-center gap-1">
                              <Clock className="w-3.5 h-3.5 text-gold-600" /> {apt.time} hs
                            </span>
                            <span className="flex items-center gap-1">
                              <CreditCard className="w-3.5 h-3.5 text-gold-600" />{' '}
                              {apt.paymentMethod}
                            </span>
                          </div>
                          {apt.discountApplied && apt.discountApplied > 0 && (
                            <p className="text-[11px] font-semibold text-green-700 font-mono tabular-nums">
                              Descuento fidelidad aplicado: -{formatCurrency(apt.discountApplied)}
                            </p>
                          )}
                          <div className="flex items-center justify-between pt-2 border-t border-brand-200/70 text-xs">
                            <span className="font-semibold text-brand-800 flex items-center gap-1">
                              <CheckCircle className="w-3.5 h-3.5 text-green-600" />
                              Turno: {apt.status}
                            </span>
                            <span className="font-semibold text-brand-800">
                              Pago: {pay?.paymentStatus || apt.paymentStatus || 'PENDIENTE'}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ClientPortal;
