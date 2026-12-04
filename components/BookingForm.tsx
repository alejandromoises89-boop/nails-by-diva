import React, { useState, useEffect, useMemo } from 'react';
import {
  Clock,
  CreditCard,
  User,
  Phone,
  Sparkles,
  ChevronLeft,
  ChevronRight,
  Mail,
  Upload,
  Copy,
  Check,
  FileText,
  Landmark,
  ShieldCheck,
  X,
  Banknote,
  QrCode,
  CheckCircle2,
  Calendar,
  ShoppingBag,
  Award,
  UserCheck,
  ShieldCheck as ShieldIcon
} from 'lucide-react';
import {
  PaymentMethod,
  PaymentStatus,
  PaymentRecord,
  Appointment,
  AppointmentStatus,
  CatalogItem,
  ClientProfile,
  FavoriteBooking,
  AppSettings,
  StaffMember
} from '../types';
import {
  BANKING_DETAILS,
  LOYALTY_FIRST_REDEMPTION_POINTS,
  NAIL_SHAPES,
  PAYMENT_METHODS
} from '../constants';
import { generateId, formatCurrency, formatDate, generateTimeSlots } from '../utils';
import { uploadImageAsset } from '../src/lib/database';
import { computeClientLoyaltySummary } from '../src/lib/loyalty';
import { phonesMatch } from '../src/lib/supabaseMessaging';

interface BookingFormProps {
  onCreateOrder: (appointment: Appointment, payment: PaymentRecord) => Promise<void>;
  onRefreshSlots?: () => Promise<void>;
  preSelectedService?: string;
  preSelectedPhone?: string;
  catalog: Record<string, CatalogItem>;
  existingAppointments: Appointment[];
  clients?: ClientProfile[];
  staffMembers?: StaffMember[];
  favorites: Record<string, FavoriteBooking>;
  settings: AppSettings;
}

const PAYMENT_META: Record<
  PaymentMethod,
  { title: string; subtitle: string; icon: React.ComponentType<{ className?: string }> }
> = {
  [PaymentMethod.TRANSFER]: {
    title: 'Transferencia Bancaria',
    subtitle: 'Banco Familiar o Alias Ueno Bank',
    icon: Landmark
  },
  [PaymentMethod.PIX]: {
    title: 'Pix / Transferencia Inmediata',
    subtitle: 'Pago rápido con Alias o clave Pix',
    icon: QrCode
  },
  [PaymentMethod.CARD]: {
    title: 'Tarjeta de Débito / Crédito',
    subtitle: 'Abonas con POS al llegar al studio',
    icon: CreditCard
  },
  [PaymentMethod.CASH]: {
    title: 'Efectivo en el Studio',
    subtitle: 'Reserva sin cargo previo, abonas en cita',
    icon: Banknote
  }
};

const BookingForm: React.FC<BookingFormProps> = ({
  onCreateOrder,
  onRefreshSlots,
  preSelectedService,
  preSelectedPhone,
  catalog,
  existingAppointments = [],
  clients = [],
  staffMembers = [],
  favorites = {},
  settings
}) => {
  const getLocalTodayStr = () => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
      now.getDate()
    ).padStart(2, '0')}`;
  };

  const activeServices = useMemo(() => {
    return (Object.values(catalog) as CatalogItem[])
      .filter((s) => s.active !== false)
      .sort((a, b) => (a.sortOrder ?? 99) - (b.sortOrder ?? 99));
  }, [catalog]);

  const activeStaff = useMemo(
    () => staffMembers.filter((m) => m.active !== false),
    [staffMembers]
  );

  const [formData, setFormData] = useState({
    name: '',
    email: '',
    date: getLocalTodayStr(),
    time: '',
    service: activeServices[0]?.id || Object.keys(catalog)[0] || '',
    nailShape: 'Almendra',
    staffId: '',
    payment: PaymentMethod.TRANSFER,
    paymentMode: 'full' as 'full' | 'deposit',
    payerName: '',
    paymentReference: '',
    notes: '',
    phone: ''
  });

  const [proofPreview, setProofPreview] = useState<string>('');
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [currentMonth, setCurrentMonth] = useState(new Date());
  const [appliedFichaId, setAppliedFichaId] = useState<string | null>(null);

  useEffect(() => {
    if (preSelectedService && catalog[preSelectedService]) {
      setFormData((prev) => ({ ...prev, service: preSelectedService }));
    } else if (!catalog[formData.service] && activeServices[0]) {
      setFormData((prev) => ({ ...prev, service: activeServices[0].id }));
    }
  }, [preSelectedService, catalog, activeServices, formData.service]);

  useEffect(() => {
    if (preSelectedPhone) {
      const targetClient = clients.find((c) => phonesMatch(c.phone, preSelectedPhone));
      setFormData((prev) => ({
        ...prev,
        phone: preSelectedPhone,
        name: targetClient?.fullName || prev.name,
        email: targetClient?.email || prev.email,
        nailShape: targetClient?.nailShape || prev.nailShape,
        payment: targetClient?.preferredPayment || prev.payment
      }));
      if (targetClient) {
        setAppliedFichaId(targetClient.id);
      }
    }
  }, [preSelectedPhone, clients]);

  const matchedFicha = useMemo(() => {
    const cleanPhone = formData.phone.replace(/\D/g, '');
    if (cleanPhone.length >= 6) {
      return (
        clients.find((c) => phonesMatch(c.phone, formData.phone)) || null
      );
    }
    return null;
  }, [clients, formData.phone]);

  const loyaltySummary = useMemo(() => {
    if (!matchedFicha) return null;
    const clientApts = existingAppointments.filter((a) =>
      phonesMatch(a.phone, matchedFicha.phone)
    );
    return computeClientLoyaltySummary(matchedFicha, clientApts, catalog);
  }, [matchedFicha, existingAppointments, catalog]);

  const clientFavorite = useMemo(() => {
    const cleanPhone = formData.phone.replace(/\D/g, '');
    if (cleanPhone.length >= 6) return favorites[cleanPhone];
    return null;
  }, [formData.phone, favorites]);

  const applyClientProfile = () => {
    if (matchedFicha) {
      setFormData((prev) => ({
        ...prev,
        name: matchedFicha.fullName || prev.name,
        phone: prev.phone || matchedFicha.phone,
        email: matchedFicha.email || prev.email,
        nailShape: matchedFicha.nailShape || prev.nailShape,
        service:
          matchedFicha.preferredService && catalog[matchedFicha.preferredService]
            ? matchedFicha.preferredService
            : prev.service,
        payment: matchedFicha.preferredPayment || prev.payment,
        notes: prev.notes || matchedFicha.allergiesNotes || ''
      }));
      setAppliedFichaId(matchedFicha.id);
      return;
    }

    if (clientFavorite) {
      setFormData((prev) => ({
        ...prev,
        name: clientFavorite.clientName,
        service: clientFavorite.service,
        payment: clientFavorite.paymentMethod
      }));
    }
  };

  const selectedServiceObj = catalog[formData.service] || activeServices[0];
  const servicePrice = selectedServiceObj?.price || 0;
  const finalPrice = servicePrice;
  const amountToPay =
    formData.paymentMode === 'deposit' ? Math.round(finalPrice * 0.5) : finalPrice;

  const remainingBalance =
    formData.paymentMode === 'deposit' ? Math.max(0, finalPrice - amountToPay) : 0;

  const dynamicTimeSlots = useMemo(
    () => generateTimeSlots(settings?.slotInterval || 90),
    [settings?.slotInterval]
  );

  const calendarDays = useMemo(() => {
    const year = currentMonth.getFullYear();
    const month = currentMonth.getMonth();
    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const todayStr = getLocalTodayStr();

    const days = [];
    for (let i = 0; i < firstDay; i++) days.push(null);
    for (let d = 1; d <= daysInMonth; d++) {
      const dateStr = `${year}-${(month + 1).toString().padStart(2, '0')}-${d
        .toString()
        .padStart(2, '0')}`;
      const isPast = dateStr < todayStr;

      const takenSet = new Set(
        existingAppointments
          .filter(
            (a) => a.date === dateStr && a.status !== AppointmentStatus.CANCELLED
          )
          .map((a) => a.time)
      );
      const isFull = takenSet.size >= dynamicTimeSlots.length;

      days.push({ date: dateStr, day: d, isPast, isFull });
    }
    return days;
  }, [currentMonth, existingAppointments, dynamicTimeSlots]);

  const availableSlots = useMemo(() => {
    const todayStr = getLocalTodayStr();
    const now = new Date();
    const nowHHMM = `${String(now.getHours()).padStart(2, '0')}:${String(
      now.getMinutes()
    ).padStart(2, '0')}`;

    const takenSlots = new Set(
      existingAppointments
        .filter(
          (apt) =>
            apt.date === formData.date && apt.status !== AppointmentStatus.CANCELLED
        )
        .map((apt) => apt.time)
    );

    return dynamicTimeSlots.map((slot) => {
      const isBooked = takenSlots.has(slot);
      const isPastTime = formData.date === todayStr && slot <= nowHHMM;
      return {
        time: slot,
        isBooked,
        isPastTime,
        isTaken: isBooked || isPastTime
      };
    });
  }, [existingAppointments, formData.date, dynamicTimeSlots]);

  useEffect(() => {
    if (!formData.time) return;
    const match = availableSlots.find((s) => s.time === formData.time);
    if (match?.isTaken) {
      setFormData((prev) => ({ ...prev, time: '' }));
    }
  }, [availableSlots, formData.time]);

  const handleCopy = (value: string, label: string) => {
    navigator.clipboard.writeText(value);
    setCopiedField(label);
    setTimeout(() => setCopiedField(null), 2000);
  };

  const handleProofSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setProofFile(file);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setProofPreview(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedServiceObj) {
      setError('Selecciona un servicio válido.');
      return;
    }
    if (!formData.time) {
      setError('Por favor, selecciona un horario disponible.');
      return;
    }
    if (!formData.name.trim() || !formData.phone.trim()) {
      setError('Completa tu nombre y número de WhatsApp.');
      return;
    }

    setError(null);
    setLoading(true);

    try {
      const appointmentId = generateId();
      const paymentId = `PAY-${appointmentId}`;
      let uploadedProofUrl: string | undefined = undefined;

      if (proofFile) {
        uploadedProofUrl = await uploadImageAsset(proofFile, 'proofs', appointmentId);
      }

      const hasProofOrRef = Boolean(uploadedProofUrl || formData.paymentReference.trim());
      const initialPaymentStatus: PaymentStatus =
        formData.payment === PaymentMethod.CASH || formData.payment === PaymentMethod.CARD
          ? PaymentStatus.PENDING
          : hasProofOrRef
          ? PaymentStatus.IN_REVIEW
          : PaymentStatus.PENDING;

      const initialAppointmentStatus: AppointmentStatus = hasProofOrRef
        ? AppointmentStatus.IN_REVIEW
        : AppointmentStatus.PENDING;

      const bankLabel =
        formData.payment === PaymentMethod.TRANSFER
          ? 'Banco Familiar / Transferencia'
          : formData.payment === PaymentMethod.PIX
          ? 'Ueno Bank / Pix'
          : formData.payment === PaymentMethod.CARD
          ? 'Tarjeta / POS en Studio'
          : 'Efectivo en Studio';

      const chosenStaff = activeStaff.find((m) => m.id === formData.staffId);
      const fallbackLeadStaff = !chosenStaff && activeStaff.length === 1 ? activeStaff[0] : undefined;
      const assignedStaff = chosenStaff || fallbackLeadStaff;

      const newAppointment: Appointment = {
        id: appointmentId,
        service_id: selectedServiceObj.id,
        service: selectedServiceObj.title,
        date: formData.date,
        time: formData.time,
        status: initialAppointmentStatus,
        amount: finalPrice,
        staffId: assignedStaff?.id,
        staffName: assignedStaff?.name,
        serviceDurationMinutes: selectedServiceObj.durationMinutes || 90,
        amountPaid: hasProofOrRef ? amountToPay : 0,
        clientName: formData.name.trim(),
        clientEmail: formData.email.trim() || undefined,
        phone: formData.phone.trim(),
        paymentMethod: formData.payment,
        paymentStatus: initialPaymentStatus,
        paymentReference: formData.paymentReference.trim() || undefined,
        payerName: formData.payerName.trim() || formData.name.trim(),
        paymentProof: uploadedProofUrl,
        nailShape: formData.nailShape || undefined,
        notes: formData.notes.trim() || undefined,
        createdAt: Date.now()
      };

      const newPayment: PaymentRecord = {
        id: paymentId,
        appointmentId,
        clientName: formData.name.trim(),
        clientPhone: formData.phone.trim(),
        clientEmail: formData.email.trim() || undefined,
        serviceId: selectedServiceObj.id,
        serviceTitle: selectedServiceObj.title,
        paymentMethod: formData.payment,
        paymentStatus: initialPaymentStatus,
        totalAmount: finalPrice,
        paidAmount: hasProofOrRef ? amountToPay : 0,
        currency: 'PYG',
        payerName: formData.payerName.trim() || formData.name.trim(),
        referenceNumber: formData.paymentReference.trim() || undefined,
        bankName: bankLabel,
        proofUrl: uploadedProofUrl,
        notes:
          formData.paymentMode === 'deposit'
            ? `Seña 50% (${formatCurrency(amountToPay)})`
            : `Pago total (${formatCurrency(finalPrice)})`,
        createdAt: Date.now()
      };

      await onCreateOrder(newAppointment, newPayment);
      setProofFile(null);
      setProofPreview('');
      setFormData((prev) => ({
        ...prev,
        time: '',
        paymentReference: '',
        notes: ''
      }));
    } catch (err: any) {
      setError(err.message || 'Ocurrió un error al registrar tu pedido.');
      setFormData((prev) => ({ ...prev, time: '' }));
      onRefreshSlots?.().catch(() => undefined);
    } finally {
      setLoading(false);
    }
  };

  const familiarAccount = settings.bankFamiliarAccount || BANKING_DETAILS.FAMILIAR.account;
  const uenoAlias = settings.bankUenoAlias || BANKING_DETAILS.UENO.alias;
  const isBankOrPix =
    formData.payment === PaymentMethod.TRANSFER || formData.payment === PaymentMethod.PIX;

  return (
    <div
      id="booking-section"
      className="w-full max-w-5xl mx-auto p-5 sm:p-8 md:p-10 bg-white rounded-[2.5rem] border border-brand-200 shadow-xl relative animate-in fade-in slide-in-from-bottom-5 duration-500"
    >
      <div className="text-center mb-8 sm:mb-10">
        <Sparkles className="w-8 h-8 text-gold-500 mx-auto mb-3" />
        <h3 className="font-serif text-3xl sm:text-4xl md:text-5xl text-brand-900 mb-2">
          Reserva tu Experiencia
        </h3>
        <p className="text-brand-400 text-xs font-semibold uppercase tracking-[0.22em]">
          Elige tu servicio, horario y finaliza tu pago en 3 pasos
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-10">
        {/* PASO 1 · IDENTIFICACIÓN Y FICHA DE CLIENTA */}
        <div className="bg-brand-50 p-5 sm:p-6 rounded-3xl border border-brand-200/70 space-y-4">
          <div className="flex flex-col md:flex-row gap-4 md:items-end justify-between">
            <div className="flex-1 w-full space-y-1.5">
              <label className="text-xs font-bold uppercase text-brand-400 tracking-wider ml-1">
                WhatsApp de Contacto * (ingresa tu número para ver tus puntos y ficha)
              </label>
              <div className="relative">
                <Phone className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-brand-300" />
                <input
                  type="tel"
                  required
                  className="w-full bg-white border border-brand-200 pl-11 pr-4 py-3.5 rounded-2xl outline-none focus:border-brand-900 font-bold transition-all min-h-[48px]"
                  value={formData.phone}
                  onChange={(e) => {
                    setFormData({ ...formData, phone: e.target.value });
                    setAppliedFichaId(null);
                  }}
                  placeholder="Ej: 0981 123 456"
                />
              </div>
            </div>

            {(matchedFicha || clientFavorite) && (
              <button
                type="button"
                onClick={applyClientProfile}
                className="w-full md:w-auto px-6 py-3.5 bg-gold-500 text-white rounded-2xl font-bold uppercase text-xs tracking-wider shadow-md flex items-center justify-center gap-2 hover:bg-gold-600 transition-all min-h-[48px]"
              >
                <CheckCircle2 className="w-4 h-4" />
                {appliedFichaId === matchedFicha?.id
                  ? 'Ficha Cargada'
                  : matchedFicha
                  ? `Cargar Ficha de ${matchedFicha.fullName.split(' ')[0]}`
                  : 'Cargar Perfil Diva'}
              </button>
            )}
          </div>

          {matchedFicha && loyaltySummary && (
            <div className="bg-white rounded-2xl border border-brand-200 p-4 sm:p-5 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 rounded-xl bg-brand-900 text-gold-400 shrink-0">
                    <Award className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-xs font-bold text-brand-900">
                      Tus Puntos Diva · {matchedFicha.fullName}
                    </p>
                    <p className="text-[11px] text-brand-400 flex items-center gap-1">
                      <ShieldIcon className="w-3 h-3 text-gold-600" /> Vista de consulta · Solo el estudio edita o marca Canjeado
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-3 py-1 rounded-full bg-brand-900 text-white font-mono tabular-nums text-xs font-bold">
                    {loyaltySummary.availablePoints} / {LOYALTY_FIRST_REDEMPTION_POINTS} pts
                  </span>
                  <span
                    className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${
                      loyaltySummary.firstRedemptionReady
                        ? 'bg-green-100 text-green-800'
                        : loyaltySummary.totalRedeemedCycles > 0 &&
                          loyaltySummary.availablePoints === 0
                        ? 'bg-gold-100 text-brand-900'
                        : 'bg-brand-50 text-brand-800 border border-brand-200'
                    }`}
                  >
                    {loyaltySummary.firstRedemptionReady
                      ? 'Listo para 1er Canje'
                      : loyaltySummary.totalRedeemedCycles > 0 &&
                        loyaltySummary.availablePoints === 0
                      ? 'CANJEADO · Cuenta Reiniciada'
                      : `${loyaltySummary.totalRedeemedCycles} canje(s) realizados`}
                  </span>
                </div>
              </div>

              {loyaltySummary.serviceBreakdown.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 pt-1 border-t border-brand-100">
                  {loyaltySummary.serviceBreakdown.map((svc) => (
                    <div
                      key={svc.serviceKey}
                      className="px-3 py-2 rounded-xl bg-brand-50 border border-brand-100 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-brand-900 truncate">
                          {svc.serviceTitle}
                        </p>
                        <p className="text-[10px] text-brand-400 font-mono tabular-nums">
                          {svc.currentPoints}/{LOYALTY_FIRST_REDEMPTION_POINTS} pts · {svc.redeemedCycles} canje(s)
                        </p>
                      </div>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full whitespace-nowrap shrink-0 ${
                          svc.status === 'CANJEADO'
                            ? 'bg-green-100 text-green-800'
                            : svc.status === 'LISTO_CANJE'
                            ? 'bg-gold-500 text-brand-900'
                            : 'bg-white text-brand-800 border border-brand-200'
                        }`}
                      >
                        {svc.status === 'CANJEADO'
                          ? 'CANJEADO'
                          : svc.status === 'LISTO_CANJE'
                          ? '1er Canje Listo'
                          : 'Acumulando'}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* PASO 1 & 2 · SERVICIO + HORARIO */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          {/* Datos Personales y Servicio */}
          <div className="space-y-6">
            <div className="flex items-center gap-2 border-b border-brand-100 pb-2">
              <span className="w-6 h-6 rounded-full bg-brand-900 text-white text-xs font-bold flex items-center justify-center">
                1
              </span>
              <h4 className="font-serif text-xl text-brand-900">
                Tus Datos y Servicio
              </h4>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-bold uppercase text-brand-400 tracking-wider ml-1">
                  Nombre Completo *
                </label>
                <div className="relative">
                  <User className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-brand-300" />
                  <input
                    type="text"
                    required
                    placeholder="Tu nombre y apellido"
                    className="w-full bg-brand-50 border border-brand-200 pl-10 pr-3 py-3.5 rounded-2xl outline-none focus:border-brand-900 font-bold min-h-[48px]"
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold uppercase text-brand-400 tracking-wider ml-1">
                  Email (Opcional)
                </label>
                <div className="relative">
                  <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-brand-300" />
                  <input
                    type="email"
                    placeholder="correo@ejemplo.com"
                    className="w-full bg-brand-50 border border-brand-200 pl-10 pr-3 py-3.5 rounded-2xl outline-none focus:border-brand-900 font-medium min-h-[48px]"
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  />
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-bold uppercase text-brand-400 tracking-wider ml-1">
                Servicio Deseado *
              </label>
              <div className="grid grid-cols-1 gap-2.5 max-h-[340px] overflow-y-auto pr-1">
                {activeServices.map((s) => {
                  const selected = formData.service === s.id;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setFormData({ ...formData, service: s.id })}
                      className={`p-3 rounded-2xl border-2 text-left transition-all flex items-center gap-3.5 min-h-[64px] ${
                        selected
                          ? 'bg-brand-900 text-white border-brand-900 shadow-lg'
                          : 'bg-white border-brand-100 text-brand-800 hover:border-brand-300'
                      }`}
                    >
                      <img
                        src={s.image}
                        alt={s.title}
                        referrerPolicy="no-referrer"
                        className="w-12 h-12 rounded-xl object-cover shrink-0 border border-white/20"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="font-bold text-sm truncate">{s.title}</div>
                        <div
                          className={`text-xs mt-0.5 ${
                            selected ? 'text-gold-400' : 'text-brand-400'
                          }`}
                        >
                          {s.durationMinutes || 90} min
                        </div>
                      </div>
                      <span className="font-mono tabular-nums font-bold text-sm shrink-0">
                        {formatCurrency(s.price)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-bold uppercase text-brand-400 tracking-wider ml-1">
                Forma de Uña Preferida
              </label>
              <div className="grid grid-cols-3 gap-2">
                {NAIL_SHAPES.map((shape) => {
                  const active = formData.nailShape === shape;
                  return (
                    <button
                      key={shape}
                      type="button"
                      onClick={() => setFormData({ ...formData, nailShape: shape })}
                      className={`py-2.5 px-2 rounded-xl text-xs font-bold border transition-all min-h-[42px] ${
                        active
                          ? 'bg-brand-900 text-white border-brand-900 shadow-sm'
                          : 'bg-brand-50 text-brand-800 border-brand-200 hover:border-brand-400'
                      }`}
                    >
                      {shape}
                    </button>
                  );
                })}
              </div>
            </div>

            {activeStaff.length > 0 && (
              <div className="space-y-1.5">
                <label className="text-xs font-bold uppercase text-brand-400 tracking-wider ml-1 flex items-center gap-1.5">
                  <UserCheck className="w-3.5 h-3.5 text-gold-600" /> Especialista Preferida (Opcional)
                </label>
                <select
                  value={formData.staffId}
                  onChange={(e) => setFormData({ ...formData, staffId: e.target.value })}
                  className="w-full bg-brand-50 border border-brand-200 px-3.5 py-3 rounded-2xl outline-none focus:border-brand-900 text-sm font-semibold text-brand-900 min-h-[48px]"
                >
                  <option value="">Cualquier especialista disponible</option>
                  {activeStaff.map((member) => (
                    <option key={member.id} value={member.id}>
                      {member.name} · {member.role}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="space-y-1.5">
              <label className="text-xs font-bold uppercase text-brand-400 tracking-wider ml-1">
                Notas o Diseño Deseado (Opcional)
              </label>
              <div className="relative">
                <FileText className="absolute left-3.5 top-3.5 h-4 w-4 text-brand-300" />
                <textarea
                  rows={2}
                  placeholder="Ej: Tono milky, francesita fina, sin cutícula sensible..."
                  className="w-full bg-brand-50 border border-brand-200 pl-10 pr-3 py-3 rounded-2xl outline-none focus:border-brand-900 text-sm resize-none"
                  value={formData.notes}
                  onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                />
              </div>
            </div>
          </div>

          {/* Calendario y Horarios */}
          <div className="space-y-5">
            <div className="flex items-center gap-2 border-b border-brand-100 pb-2">
              <span className="w-6 h-6 rounded-full bg-brand-900 text-white text-xs font-bold flex items-center justify-center">
                2
              </span>
              <h4 className="font-serif text-xl text-brand-900">
                Fecha y Horario Disponible
              </h4>
            </div>

            <div className="bg-brand-50 p-5 sm:p-6 rounded-3xl border border-brand-200/70">
              <div className="flex justify-between items-center mb-4">
                <button
                  type="button"
                  onClick={() =>
                    setCurrentMonth(
                      new Date(currentMonth.getFullYear(), currentMonth.getMonth() - 1, 1)
                    )
                  }
                  className="p-2.5 hover:bg-white rounded-full min-w-[40px] min-h-[40px] flex items-center justify-center"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <h4 className="font-serif text-lg text-brand-900 capitalize">
                  {currentMonth.toLocaleString('es-ES', { month: 'long', year: 'numeric' })}
                </h4>
                <button
                  type="button"
                  onClick={() =>
                    setCurrentMonth(
                      new Date(currentMonth.getFullYear(), currentMonth.getMonth() + 1, 1)
                    )
                  }
                  className="p-2.5 hover:bg-white rounded-full min-w-[40px] min-h-[40px] flex items-center justify-center"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-7 gap-1 mb-2">
                {['D', 'L', 'M', 'M', 'J', 'V', 'S'].map((d, idx) => (
                  <div
                    key={`weekday-${idx}`}
                    className="text-center text-xs font-bold text-brand-300 py-1"
                  >
                    {d}
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-7 gap-1.5">
                {calendarDays.map((day, i) => (
                  <button
                    key={i}
                    type="button"
                    disabled={!day || day.isPast || day.isFull}
                    onClick={() =>
                      day && setFormData({ ...formData, date: day.date, time: '' })
                    }
                    className={`h-10 rounded-xl text-xs font-bold flex items-center justify-center transition-all
                      ${
                        !day
                          ? 'opacity-0 pointer-events-none'
                          : day.isPast
                          ? 'text-brand-200 cursor-not-allowed'
                          : day.isFull
                          ? 'bg-red-50 text-red-300 cursor-not-allowed line-through'
                          : formData.date === day.date
                          ? 'bg-brand-900 text-white shadow-md scale-105 z-10'
                          : 'bg-white text-brand-800 hover:bg-brand-200'
                      }`}
                  >
                    {day?.day}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-bold uppercase text-brand-400 tracking-wider ml-1">
                Horarios Disponibles *
              </label>
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                {availableSlots.map((s) => (
                  <button
                    key={s.time}
                    type="button"
                    disabled={s.isTaken}
                    onClick={() => setFormData({ ...formData, time: s.time })}
                    className={`py-2.5 px-2 rounded-xl text-xs font-bold transition-all border-2 min-h-[48px] flex flex-col items-center justify-center ${
                      s.isTaken
                        ? 'opacity-45 bg-brand-50 border-brand-100 text-brand-400 cursor-not-allowed line-through'
                        : formData.time === s.time
                        ? 'bg-brand-900 text-white border-brand-900 shadow-md'
                        : 'bg-white text-brand-800 border-brand-100 hover:border-brand-300'
                    }`}
                  >
                    <span>{s.time}</span>
                    {s.isBooked && (
                      <span className="text-[9px] font-semibold uppercase tracking-wider text-red-500 no-underline">
                        Reservado
                      </span>
                    )}
                  </button>
                ))}
              </div>
              <p className="text-[11px] text-brand-400 ml-1">
                Los horarios reservados o confirmados se bloquean automáticamente para evitar cruces.
              </p>
            </div>
          </div>
        </div>

        {/* PASO 3 · CHECKOUT FINAL ESTILO PEDIDOS YA */}
        <div className="bg-brand-50 p-5 sm:p-8 rounded-[2rem] border border-brand-200 space-y-6">
          <div className="flex items-center gap-2 border-b border-brand-200 pb-4">
            <span className="w-6 h-6 rounded-full bg-brand-900 text-white text-xs font-bold flex items-center justify-center">
              3
            </span>
            <div>
              <h4 className="font-serif text-2xl text-brand-900">
                Finalizar Pedido y Pago
              </h4>
              <p className="text-xs text-brand-400">
                Revisa tu resumen de compra y selecciona cómo pagar al confirmar
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Ticket de Pedido (PedidosYa Summary Card) */}
            <div className="lg:col-span-5 bg-white rounded-3xl border border-brand-200 p-5 sm:p-6 shadow-sm space-y-4">
              <div className="flex items-center justify-between border-b border-brand-100 pb-3">
                <span className="text-xs font-bold uppercase tracking-wider text-brand-800 flex items-center gap-2">
                  <ShoppingBag className="w-4 h-4 text-gold-600" /> Tu Resumen
                </span>
                <span className="text-xs font-semibold text-brand-400">1 servicio</span>
              </div>

              {selectedServiceObj && (
                <div className="flex items-center gap-3.5">
                  <img
                    src={selectedServiceObj.image}
                    alt={selectedServiceObj.title}
                    referrerPolicy="no-referrer"
                    className="w-16 h-16 rounded-2xl object-cover border border-brand-100 shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="font-serif text-lg text-brand-900 leading-tight truncate">
                      {selectedServiceObj.title}
                    </p>
                    <p className="text-xs text-brand-400 mt-0.5">
                      {selectedServiceObj.durationMinutes || 90} min · Forma{' '}
                      {formData.nailShape}
                    </p>
                  </div>
                </div>
              )}

              <div className="bg-brand-50 rounded-2xl p-3.5 space-y-2 text-xs text-brand-800">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-brand-400">
                    <Calendar className="w-3.5 h-3.5" /> Fecha
                  </span>
                  <span className="font-bold capitalize">{formatDate(formData.date)}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-brand-400">
                    <Clock className="w-3.5 h-3.5" /> Horario
                  </span>
                  <span className="font-bold">
                    {formData.time ? `${formData.time} hs` : 'Por elegir'}
                  </span>
                </div>
              </div>

              {/* Modalidad Total vs Seña */}
              <div className="space-y-2">
                <p className="text-xs font-bold uppercase tracking-wider text-brand-400">
                  Modalidad de Pago
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setFormData({ ...formData, paymentMode: 'full' })}
                    className={`py-2.5 px-3 rounded-xl text-xs font-bold border transition-all min-h-[42px] ${
                      formData.paymentMode === 'full'
                        ? 'bg-gold-500 text-white border-gold-500 shadow-sm'
                        : 'bg-brand-50 text-brand-800 border-brand-200'
                    }`}
                  >
                    Total (100%)
                  </button>
                  <button
                    type="button"
                    onClick={() => setFormData({ ...formData, paymentMode: 'deposit' })}
                    className={`py-2.5 px-3 rounded-xl text-xs font-bold border transition-all min-h-[42px] ${
                      formData.paymentMode === 'deposit'
                        ? 'bg-gold-500 text-white border-gold-500 shadow-sm'
                        : 'bg-brand-50 text-brand-800 border-brand-200'
                    }`}
                  >
                    Seña (50%)
                  </button>
                </div>
              </div>

              {loyaltySummary && (
                <div className="border-t border-brand-100 pt-3 flex items-center justify-between text-xs text-brand-800">
                  <span className="flex items-center gap-1.5 text-brand-400">
                    <Award className="w-3.5 h-3.5 text-gold-600" /> Puntos acumulados
                  </span>
                  <span className="font-mono tabular-nums font-bold text-brand-900">
                    {loyaltySummary.availablePoints} / {LOYALTY_FIRST_REDEMPTION_POINTS} pts
                  </span>
                </div>
              )}

              <div className="border-t border-brand-100 pt-4 space-y-2 text-sm">
                <div className="flex justify-between text-brand-400">
                  <span>Valor del servicio</span>
                  <span className="font-mono tabular-nums">
                    {formatCurrency(servicePrice)}
                  </span>
                </div>
                {remainingBalance > 0 && (
                  <div className="flex justify-between text-brand-400 text-xs">
                    <span>Saldo restante en el studio</span>
                    <span className="font-mono tabular-nums">
                      {formatCurrency(remainingBalance)}
                    </span>
                  </div>
                )}
                <div className="flex justify-between items-baseline pt-2 border-t border-brand-100">
                  <span className="font-bold text-brand-900">
                    {formData.paymentMode === 'deposit' ? 'Seña a pagar ahora' : 'Total a pagar'}
                  </span>
                  <span className="font-mono tabular-nums font-black text-2xl text-brand-900">
                    {formatCurrency(amountToPay)}
                  </span>
                </div>
              </div>
            </div>

            {/* Selector Vertical de Métodos de Pago (PedidosYa Radio List) */}
            <div className="lg:col-span-7 space-y-4">
              <div className="space-y-2.5">
                {PAYMENT_METHODS.map((m) => {
                  const meta = PAYMENT_META[m];
                  const Icon = meta.icon;
                  const active = formData.payment === m;

                  return (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setFormData({ ...formData, payment: m })}
                      className={`w-full p-4 rounded-2xl border-2 text-left flex items-center justify-between gap-4 transition-all min-h-[68px] ${
                        active
                          ? 'bg-white border-brand-900 shadow-md'
                          : 'bg-white/75 border-brand-200 hover:border-brand-400'
                      }`}
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <div
                          className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${
                            active
                              ? 'bg-brand-900 text-gold-400'
                              : 'bg-brand-50 text-brand-800'
                          }`}
                        >
                          <Icon className="w-5 h-5" />
                        </div>
                        <div className="min-w-0">
                          <p className="font-bold text-sm text-brand-900 truncate">
                            {meta.title}
                          </p>
                          <p className="text-xs text-brand-400 truncate">{meta.subtitle}</p>
                        </div>
                      </div>
                      <div
                        className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                          active ? 'border-brand-900 bg-brand-900' : 'border-brand-300'
                        }`}
                      >
                        {active && <div className="w-2 h-2 rounded-full bg-white" />}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Detalles según método elegido */}
              {isBankOrPix ? (
                <div className="bg-white p-5 rounded-2xl border border-brand-200 space-y-4">
                  <p className="text-xs font-bold uppercase tracking-wider text-brand-800">
                    Cuentas Habilitadas para Transferencia / Pix
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="bg-brand-50 p-3.5 rounded-xl border border-brand-200 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[11px] font-bold uppercase text-brand-400">
                          {BANKING_DETAILS.FAMILIAR.bank}
                        </p>
                        <p className="font-mono font-bold text-sm text-brand-900 truncate">
                          {familiarAccount}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCopy(familiarAccount, 'familiar')}
                        className="p-2.5 rounded-lg bg-white border border-brand-200 text-brand-900 hover:bg-brand-100 min-w-[40px] min-h-[40px] flex items-center justify-center"
                        title="Copiar cuenta"
                      >
                        {copiedField === 'familiar' ? (
                          <Check className="w-4 h-4 text-green-600" />
                        ) : (
                          <Copy className="w-4 h-4" />
                        )}
                      </button>
                    </div>

                    <div className="bg-brand-50 p-3.5 rounded-xl border border-brand-200 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[11px] font-bold uppercase text-brand-400">
                          {BANKING_DETAILS.UENO.bank} (Alias)
                        </p>
                        <p className="font-mono font-bold text-sm text-brand-900 truncate">
                          {uenoAlias}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCopy(uenoAlias, 'ueno')}
                        className="p-2.5 rounded-lg bg-white border border-brand-200 text-brand-900 hover:bg-brand-100 min-w-[40px] min-h-[40px] flex items-center justify-center"
                        title="Copiar alias"
                      >
                        {copiedField === 'ueno' ? (
                          <Check className="w-4 h-4 text-green-600" />
                        ) : (
                          <Copy className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-[11px] font-bold uppercase text-brand-400">
                        Nombre del Pagador
                      </label>
                      <input
                        type="text"
                        placeholder={formData.name || 'Titular de la cuenta'}
                        className="w-full bg-brand-50 border border-brand-200 p-3 rounded-xl outline-none focus:border-brand-900 text-sm"
                        value={formData.payerName}
                        onChange={(e) =>
                          setFormData({ ...formData, payerName: e.target.value })
                        }
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-bold uppercase text-brand-400">
                        Nro. de Comprobante (Opcional)
                      </label>
                      <input
                        type="text"
                        placeholder="Ej: OP-948201"
                        className="w-full bg-brand-50 border border-brand-200 p-3 rounded-xl outline-none focus:border-brand-900 font-mono text-sm"
                        value={formData.paymentReference}
                        onChange={(e) =>
                          setFormData({ ...formData, paymentReference: e.target.value })
                        }
                      />
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <label className="flex-1 flex items-center justify-center gap-2.5 p-3.5 bg-brand-50 border-2 border-dashed border-brand-300 hover:border-gold-500 rounded-xl cursor-pointer transition-colors min-h-[48px]">
                      <Upload className="w-4 h-4 text-gold-600" />
                      <span className="text-xs font-bold text-brand-800 truncate">
                        {proofFile
                          ? proofFile.name
                          : 'Subir captura del comprobante (opcional)'}
                      </span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={handleProofSelect}
                      />
                    </label>
                    {proofPreview && (
                      <div className="relative w-14 h-14 rounded-xl overflow-hidden border border-brand-200 shrink-0">
                        <img
                          src={proofPreview}
                          alt="Comprobante"
                          className="w-full h-full object-cover"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            setProofFile(null);
                            setProofPreview('');
                          }}
                          className="absolute top-0.5 right-0.5 p-0.5 bg-brand-900 text-white rounded-full"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div className="bg-white p-4 rounded-2xl border border-brand-200 text-xs text-brand-800 flex items-start gap-3">
                  <ShieldCheck className="w-5 h-5 text-gold-600 shrink-0 mt-0.5" />
                  <p className="leading-relaxed">
                    Tu pedido y turno quedarán registrados ahora mismo en nuestra agenda.
                    Realizas el abono de <strong>{formatCurrency(amountToPay)}</strong> con{' '}
                    <strong>{formData.payment}</strong> directamente en el studio al llegar.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>

        {error && (
          <div className="p-4 bg-red-50 text-red-700 rounded-2xl text-xs font-bold text-center border border-red-200">
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={loading}
          className="w-full py-5 bg-brand-900 text-white rounded-2xl font-bold uppercase tracking-[0.2em] text-xs sm:text-sm shadow-xl hover:bg-black transition-all transform active:scale-[0.99] disabled:opacity-50 flex items-center justify-center gap-3 min-h-[56px]"
        >
          {loading ? (
            <>
              <Clock className="w-5 h-5 animate-spin" /> Confirmando Pedido...
            </>
          ) : (
            <>
              <ShieldCheck className="w-5 h-5 text-gold-400" />
              Confirmar Pedido · {formatCurrency(amountToPay)}
            </>
          )}
        </button>
      </form>
    </div>
  );
};

export default BookingForm;
