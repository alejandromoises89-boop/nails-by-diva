import React, { useState } from 'react';
import {
  Appointment,
  PaymentMethod,
  PaymentStatus,
  AppSettings,
  FavoriteBooking,
  AppointmentStatus
} from '../types';
import { generateWhatsAppLink, formatCurrency, formatDate } from '../utils';
import { uploadImageAsset } from '../src/lib/database';
import { BANKING_DETAILS } from '../constants';
import {
  CheckCircle,
  MessageCircle,
  ArrowLeft,
  Copy,
  Check,
  CreditCard,
  Clock,
  Upload,
  X,
  ChevronRight,
  Package,
  ShieldCheck,
  Heart,
  Sparkles,
  AlertCircle,
  ZoomIn,
  Receipt
} from 'lucide-react';

interface ConfirmationProps {
  appointment: Appointment;
  onBack: () => void;
  settings: AppSettings;
  onUploadProof: (id: string, proof: string) => Promise<void> | void;
  onSaveFavorite: (phone: string, fav: FavoriteBooking) => void;
}

const Confirmation: React.FC<ConfirmationProps> = ({
  appointment,
  onBack,
  settings,
  onUploadProof,
  onSaveFavorite
}) => {
  const [copied, setCopied] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [showProofModal, setShowProofModal] = useState(false);
  const [isFavoriteSaved, setIsFavoriteSaved] = useState(false);

  const handleCopy = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    setCopied(label);
    setTimeout(() => setCopied(null), 2000);
  };

  const handleSaveFavorite = () => {
    onSaveFavorite(appointment.phone.replace(/\D/g, ''), {
      clientName: appointment.clientName,
      service: appointment.service,
      time: appointment.time,
      paymentMethod: appointment.paymentMethod
    });
    setIsFavoriteSaved(true);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      setIsUploading(true);
      try {
        const proofUrl = await uploadImageAsset(
          e.target.files[0],
          'proofs',
          appointment.id
        );
        await onUploadProof(appointment.id, proofUrl);
      } catch (error) {
        console.error('Error al procesar comprobante:', error);
      } finally {
        setIsUploading(false);
      }
    }
  };

  const isTransfer =
    appointment.paymentMethod === PaymentMethod.TRANSFER ||
    appointment.paymentMethod === PaymentMethod.PIX;

  const qrData = `NailsDiva-${appointment.id}-${appointment.clientName}-${appointment.date}`;
  const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(
    qrData
  )}`;

  const familiarAccount = settings.bankFamiliarAccount || BANKING_DETAILS.FAMILIAR.account;
  const uenoAlias = settings.bankUenoAlias || BANKING_DETAILS.UENO.alias;

  const isPaidOrProof = Boolean(
    appointment.paymentProof ||
      appointment.paymentReference ||
      appointment.paymentStatus === PaymentStatus.PAID ||
      appointment.paymentStatus === PaymentStatus.PARTIAL ||
      appointment.paymentStatus === PaymentStatus.IN_REVIEW
  );
  const isConfirmed =
    appointment.status === AppointmentStatus.CONFIRMED ||
    appointment.status === AppointmentStatus.COMPLETED;
  const isCompleted = appointment.status === AppointmentStatus.COMPLETED;

  const steps = [
    { id: 'received', label: 'Recibido', icon: Package, state: 'completed' as const },
    {
      id: 'payment',
      label: 'Pago',
      icon: CreditCard,
      state: isPaidOrProof || !isTransfer ? ('completed' as const) : ('active' as const)
    },
    {
      id: 'confirmed',
      label: 'Confirmado',
      icon: ShieldCheck,
      state: isConfirmed
        ? ('completed' as const)
        : isPaidOrProof
        ? ('active' as const)
        : ('pending' as const)
    },
    {
      id: 'ready',
      label: 'En Studio',
      icon: Sparkles,
      state: isCompleted ? ('completed' as const) : ('pending' as const)
    }
  ];

  const totalAmount = appointment.amount || 0;
  const paidAmount = appointment.amountPaid || 0;
  const pendingBalance = Math.max(0, totalAmount - paidAmount);

  const statusHeading = isCompleted
    ? '¡Servicio Finalizado!'
    : isConfirmed
    ? '¡Tu Turno Está Confirmado!'
    : isTransfer && !isPaidOrProof
    ? 'Pedido Recibido · Falta Comprobante'
    : 'Pedido Recibido · En Seguimiento';

  return (
    <div className="w-full max-w-xl mx-auto pb-24 px-3 sm:px-4 animate-in fade-in slide-in-from-bottom-5">
      {/* Tracker Vivo Estilo PedidosYa */}
      <div className="pt-4 pb-5">
        <div className="bg-white rounded-[2rem] p-6 sm:p-7 shadow-lg border border-brand-200 relative overflow-hidden">
          {isConfirmed && (
            <div className="absolute top-5 right-5">
              <CheckCircle className="w-7 h-7 text-green-600 fill-green-50" />
            </div>
          )}

          <div className="flex items-center gap-4 mb-7">
            <div
              className={`w-13 h-13 rounded-2xl flex items-center justify-center shrink-0 ${
                isConfirmed ? 'bg-green-600' : 'bg-brand-900'
              }`}
            >
              <ShieldCheck className="text-white w-7 h-7" />
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-gold-600">
                Pedido #{appointment.id}
              </p>
              <h2 className="font-serif text-2xl sm:text-3xl text-brand-900 leading-tight">
                {statusHeading}
              </h2>
            </div>
          </div>

          <div className="relative flex justify-between px-1 mb-2">
            <div className="absolute top-4 left-4 right-4 h-0.5 bg-brand-100" />
            {steps.map((step) => (
              <div
                key={step.id}
                className="flex flex-col items-center gap-2 relative z-10 w-1/4"
              >
                <div
                  className={`w-9 h-9 rounded-full flex items-center justify-center transition-all ${
                    step.state === 'completed'
                      ? 'bg-green-600 text-white shadow-sm'
                      : step.state === 'active'
                      ? 'bg-brand-900 text-gold-400 ring-4 ring-brand-100'
                      : 'bg-white border-2 border-brand-200 text-brand-300'
                  }`}
                >
                  <step.icon className="w-4 h-4" />
                </div>
                <span
                  className={`text-[11px] font-bold text-center ${
                    step.state === 'pending' ? 'text-brand-300' : 'text-brand-900'
                  }`}
                >
                  {step.label}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Ticket de Pedido y Pago */}
      <div className="bg-white rounded-[2rem] p-6 sm:p-7 mb-5 border border-brand-200 shadow-sm space-y-5">
        <div className="flex items-center justify-between border-b border-brand-100 pb-4">
          <div className="flex items-center gap-2 text-brand-900">
            <Receipt className="w-5 h-5 text-gold-600" />
            <h3 className="font-serif text-xl">Ticket de Pedido y Pago</h3>
          </div>
          <span className="px-3 py-1 rounded-full bg-brand-50 border border-brand-200 text-xs font-bold text-brand-800">
            {appointment.status}
          </span>
        </div>

        <div className="flex justify-between items-start gap-4">
          <div>
            <h4 className="font-serif text-2xl text-brand-900">{appointment.service}</h4>
            <p className="text-xs font-semibold text-brand-400 mt-1 capitalize">
              {formatDate(appointment.date)} · {appointment.time} hs
              {appointment.nailShape ? ` · Forma ${appointment.nailShape}` : ''}
            </p>
            <p className="text-xs text-brand-800 mt-1">
              Clienta: <strong>{appointment.clientName}</strong> ({appointment.phone})
            </p>
          </div>
          <div className="text-right shrink-0">
            <p className="text-[11px] font-bold uppercase text-brand-400">Total</p>
            <p className="font-mono tabular-nums font-black text-xl text-brand-900">
              {formatCurrency(totalAmount)}
            </p>
          </div>
        </div>

        {appointment.notes && (
          <div className="bg-brand-50 px-4 py-3 rounded-xl text-xs text-brand-800 italic">
            Nota de diseño: "{appointment.notes}"
          </div>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs pt-2 border-t border-brand-100">
          <div className="bg-brand-50 p-3 rounded-xl">
            <p className="text-[11px] font-bold uppercase text-brand-400">Método</p>
            <p className="font-bold text-brand-900 mt-0.5">{appointment.paymentMethod}</p>
          </div>
          <div className="bg-brand-50 p-3 rounded-xl">
            <p className="text-[11px] font-bold uppercase text-brand-400">Estado Pago</p>
            <p className="font-bold text-brand-900 mt-0.5">
              {appointment.paymentStatus || PaymentStatus.PENDING}
            </p>
          </div>
          <div className="bg-brand-50 p-3 rounded-xl col-span-2 sm:col-span-1">
            <p className="text-[11px] font-bold uppercase text-brand-400">
              {paidAmount > 0 ? 'Abonado / Saldo' : 'Por Abonar'}
            </p>
            <p className="font-mono tabular-nums font-bold text-brand-900 mt-0.5">
              {paidAmount > 0
                ? `${formatCurrency(paidAmount)} / ${formatCurrency(pendingBalance)}`
                : formatCurrency(totalAmount)}
            </p>
          </div>
        </div>

        {appointment.paymentReference && (
          <div className="text-xs text-brand-800 flex items-center justify-between bg-brand-50 px-4 py-2.5 rounded-xl">
            <span>Referencia registrada</span>
            <span className="font-mono font-bold">{appointment.paymentReference}</span>
          </div>
        )}

        {appointment.paymentProof && (
          <button
            type="button"
            onClick={() => setShowProofModal(true)}
            className="w-full py-3 bg-brand-50 hover:bg-brand-100 rounded-xl text-xs font-bold uppercase tracking-wider text-brand-900 flex items-center justify-center gap-2 transition-colors min-h-[44px]"
          >
            <ZoomIn className="w-4 h-4 text-gold-600" /> Ver Comprobante Adjunto
          </button>
        )}
      </div>

      {/* Datos Bancarios si aún falta comprobante */}
      {isTransfer && !appointment.paymentProof && (
        <div className="bg-white rounded-[2rem] p-5 sm:p-6 mb-5 border border-brand-200 shadow-sm space-y-3">
          <p className="text-xs font-bold uppercase tracking-wider text-brand-400 text-center">
            Datos para Transferencia / Pix
          </p>
          <div className="flex items-center justify-between bg-brand-50 p-3.5 rounded-xl">
            <div>
              <p className="text-xs font-bold text-brand-400">Banco Familiar</p>
              <p className="font-mono font-bold text-sm text-brand-900">{familiarAccount}</p>
            </div>
            <button
              type="button"
              onClick={() => handleCopy(familiarAccount, 'familiar')}
              className="p-2.5 bg-white rounded-lg border border-brand-200 min-w-[40px] min-h-[40px] flex items-center justify-center"
            >
              {copied === 'familiar' ? (
                <Check className="w-4 h-4 text-green-600" />
              ) : (
                <Copy className="w-4 h-4" />
              )}
            </button>
          </div>
          <div className="flex items-center justify-between bg-brand-50 p-3.5 rounded-xl">
            <div>
              <p className="text-xs font-bold text-brand-400">Ueno Bank (Alias)</p>
              <p className="font-mono font-bold text-sm text-brand-900">{uenoAlias}</p>
            </div>
            <button
              type="button"
              onClick={() => handleCopy(uenoAlias, 'ueno')}
              className="p-2.5 bg-white rounded-lg border border-brand-200 min-w-[40px] min-h-[40px] flex items-center justify-center"
            >
              {copied === 'ueno' ? (
                <Check className="w-4 h-4 text-green-600" />
              ) : (
                <Copy className="w-4 h-4" />
              )}
            </button>
          </div>
        </div>
      )}

      {/* QR de Check-in */}
      <div className="bg-white rounded-[2rem] p-6 mb-5 border border-brand-200 shadow-sm text-center">
        <p className="text-xs font-bold uppercase text-brand-400 tracking-wider mb-4">
          Pase QR en el Studio
        </p>
        <div className="relative inline-block p-3 bg-brand-50 rounded-2xl border border-brand-200">
          <img
            src={qrUrl}
            className="w-32 h-32 mx-auto"
            alt="QR Reserva"
            referrerPolicy="no-referrer"
          />
        </div>
      </div>

      {/* Acciones Finales */}
      <div className="space-y-3">
        {isTransfer && !appointment.paymentProof && (
          <div className="space-y-3">
            <div className="bg-amber-50 border border-amber-200 p-4 rounded-2xl flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <p className="text-xs font-bold text-amber-900 leading-relaxed">
                Sube tu comprobante ahora para validar tu pago y confirmar tu turno más rápido.
              </p>
            </div>
            <label
              className={`flex items-center justify-between w-full px-6 py-5 rounded-2xl cursor-pointer shadow-lg transition-all border-2 min-h-[64px] ${
                isUploading
                  ? 'bg-brand-100 border-brand-200 text-brand-400'
                  : 'bg-brand-900 border-brand-900 text-white hover:bg-black'
              }`}
            >
              <div className="flex items-center gap-3.5">
                {isUploading ? (
                  <Clock className="w-6 h-6 animate-spin" />
                ) : (
                  <Upload className="w-6 h-6 text-gold-400" />
                )}
                <div className="text-left">
                  <span className="font-bold text-sm uppercase tracking-wider block">
                    {isUploading ? 'Guardando Comprobante...' : 'Subir Comprobante Ahora'}
                  </span>
                  {!isUploading && (
                    <span className="text-xs opacity-75 block">
                      Selecciona captura o foto de tu galería
                    </span>
                  )}
                </div>
              </div>
              <ChevronRight className="w-5 h-5" />
              <input
                type="file"
                accept="image/*"
                onChange={handleFileChange}
                className="hidden"
                disabled={isUploading}
              />
            </label>
          </div>
        )}

        <a
          href={generateWhatsAppLink(appointment, false, undefined, settings.businessPhone)}
          target="_blank"
          rel="noopener noreferrer"
          className="w-full py-4 rounded-2xl font-bold text-xs sm:text-sm uppercase tracking-wider bg-[#25D366] text-white shadow-lg flex items-center justify-center gap-2.5 active:scale-[0.99] min-h-[52px]"
        >
          <MessageCircle className="w-5 h-5" /> Enviar Ticket por WhatsApp
        </a>

        {!isFavoriteSaved && (
          <button
            type="button"
            onClick={handleSaveFavorite}
            className="w-full flex items-center justify-center gap-2.5 py-3.5 bg-brand-100 text-brand-900 rounded-2xl text-xs font-bold uppercase tracking-wider hover:bg-brand-200 transition-all min-h-[48px]"
          >
            <Heart className="w-4 h-4 fill-brand-900" /> Guardar como Perfil Favorito
          </button>
        )}

        <button
          type="button"
          onClick={onBack}
          className="w-full bg-white border border-brand-200 text-brand-900 flex items-center justify-center gap-2 py-3.5 rounded-2xl text-xs font-bold uppercase tracking-wider shadow-sm hover:bg-brand-50 min-h-[48px]"
        >
          <ArrowLeft className="w-4 h-4" /> Volver al Inicio
        </button>
      </div>

      {showProofModal && appointment.paymentProof && (
        <div
          className="fixed inset-0 z-[150] bg-black/95 flex items-center justify-center p-4"
          onClick={() => setShowProofModal(false)}
        >
          <div className="relative max-w-2xl w-full">
            <img
              src={appointment.paymentProof}
              className="w-full h-auto rounded-3xl"
              alt="Proof"
              referrerPolicy="no-referrer"
            />
            <button
              type="button"
              onClick={() => setShowProofModal(false)}
              className="absolute -top-12 right-0 text-white"
            >
              <X className="w-8 h-8" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default Confirmation;
