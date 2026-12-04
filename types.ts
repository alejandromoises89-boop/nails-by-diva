
export enum PaymentMethod {
  TRANSFER = "Transferencia",
  PIX = "Pix",
  CASH = "Efectivo",
  CARD = "Tarjeta"
}

export enum PaymentStatus {
  PENDING = "PENDIENTE",
  IN_REVIEW = "EN REVISIÓN",
  PAID = "PAGADO",
  PARTIAL = "PAGO PARCIAL",
  REFUNDED = "REEMBOLSADO"
}

export enum AppointmentStatus {
  PENDING = "PENDIENTE",
  IN_REVIEW = "EN REVISIÓN",
  CONFIRMED = "CONFIRMADO",
  COMPLETED = "COMPLETADO",
  CANCELLED = "CANCELADO"
}

export enum ServiceType {
  SPA_MANOS = "Spa de manos",
  RETIRO = "Retiro",
  TRADICIONAL = "Tradicional",
  SEMIPERMANENTE = "Semipermanente",
  MANTENIMIENTO = "Mantenimiento",
  SOFT_GEL = "Soft gel",
  ESCULPIDAS = "Esculpidas en gel",
  CURSO = "Curso Técnica de Uñas"
}

export interface Appointment {
  id: string;
  user_id?: string;
  clientId?: string;
  service_id?: string;
  clientName: string;
  clientEmail?: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:MM
  service: string; 
  paymentMethod: PaymentMethod;
  paymentStatus?: PaymentStatus;
  paymentReference?: string;
  payerName?: string;
  phone: string;
  status: AppointmentStatus;
  createdAt: number;
  amount?: number;
  amountPaid?: number;
  paymentProof?: string; 
  thankYouSent?: boolean;
  notes?: string; 
  nailShape?: string;
  discountApplied?: number;
  pointsRedeemed?: number;
  loyaltyVoucherCode?: string;
  staffId?: string;
  staffName?: string;
  serviceDurationMinutes?: number;
}

export interface PaymentRecord {
  id: string;
  appointmentId: string;
  clientId?: string;
  clientName: string;
  clientPhone: string;
  clientEmail?: string;
  serviceId?: string;
  serviceTitle: string;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  totalAmount: number;
  paidAmount: number;
  currency: string;
  payerName?: string;
  referenceNumber?: string;
  bankName?: string;
  proofUrl?: string;
  notes?: string;
  paidAt?: string;
  createdAt: number;
}

export interface LoyaltyVoucher {
  code: string;
  label: string;
  pointsCost: number;
  discountAmount: number;
  createdAt: number;
  serviceKey?: string;
  serviceTitle?: string;
  status?: 'ACTIVO' | 'CANJEADO';
  used?: boolean;
  usedAt?: number;
  appointmentId?: string;
}

export interface LoyaltyServiceCycle {
  serviceKey: string;
  serviceTitle: string;
  manualPoints?: number;
  redeemedCycles: number;
  lastRedeemedAt?: number;
  lastStatus?: 'ACUMULANDO' | 'LISTO_CANJE' | 'CANJEADO';
  archivedAppointmentIds: string[];
}

export interface ClientProfile {
  id: string;
  authUserId?: string;
  fullName: string;
  phone: string;
  email?: string;
  birthDate?: string;
  preferredService?: string;
  preferredPayment?: PaymentMethod;
  nailShape?: string;
  allergiesNotes?: string;
  totalVisits: number;
  totalSpent: number;
  loyaltyPoints?: number;
  loyaltyPointsRedeemed?: number;
  loyaltyVouchers?: LoyaltyVoucher[];
  loyaltyServiceCycles?: Record<string, LoyaltyServiceCycle>;
  lastVisit?: string;
  createdAt: number;
  updatedAt?: number;
}

export interface Profile {
  id: string;
  full_name: string;
  role: 'admin' | 'client';
  phone?: string;
}

export interface FavoriteBooking {
  clientName: string;
  service: string;
  time: string;
  paymentMethod: PaymentMethod;
}

export interface Expense {
  id: string;
  description: string;
  amount: number;
  date: string;
  category: string;
  provider?: string;
  notes?: string;
  image?: string; 
}

export interface Review {
  id: string;
  clientName: string;
  rating: number; 
  comment: string;
  date: string;
}

export interface ClientHistory {
  [phoneNumber: string]: number[]; 
}

export interface CatalogItem {
  id: string; 
  title: string;
  price: number;
  description: string;
  image: string;
  durationMinutes?: number;
  active?: boolean;
  sortOrder?: number;
}

export interface AppSettings {
  paymentQr?: string; 
  paymentQrSecondary?: string; 
  slotInterval: 60 | 90; 
  googleSheetWebhookUrl?: string; 
  googleSheetViewUrl?: string;
  businessPhone?: string;
  bankFamiliarAccount?: string;
  bankUenoAlias?: string;
}

export interface ToastNotification {
  id: string;
  message: string;
  type: 'success' | 'error' | 'info';
}

export interface FinancialStats {
  income: number;
  expenses: number;
  net: number;
}

export interface InventoryItem {
  id: string;
  name: string;
  category: string;
  serviceType?: string;
  currentStock: number;
  minStock: number;
  unit: string;
  supplier?: string;
  notes?: string;
  updatedAt: number;
}

export type ClientNotificationType = 'STATUS_CHANGE' | 'UPCOMING_REMINDER' | 'LOYALTY_REWARD';

export interface PushSubscriptionRecord {
  id: string;
  clientId?: string;
  clientPhone: string;
  clientName?: string;
  channelTopic: string;
  permissionStatus: 'granted' | 'denied' | 'default';
  platform: string;
  notifyUpcoming: boolean;
  notifyStatus: boolean;
  active: boolean;
  lastSeenAt: number;
}

export interface ClientNotification {
  id: string;
  clientId?: string;
  clientPhone: string;
  appointmentId?: string;
  type: ClientNotificationType;
  title: string;
  body: string;
  statusLabel?: string;
  read: boolean;
  deliveredPush?: boolean;
  createdAt: number;
}

export interface StaffMember {
  id: string;
  name: string;
  role: string;
  specialty?: string;
  active: boolean;
  createdAt?: number;
}

export interface DatabaseStatus {
  connected: boolean;
  schemaReady: boolean;
  checking?: boolean;
  missingTables: string[];
  missingUpdates?: string[];
  projectRef: string;
  lastChecked: number;
  error?: string;
}
