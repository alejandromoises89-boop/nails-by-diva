import { supabase, SUPABASE_PROJECT_REF } from './supabase';
import {
  Appointment,
  AppointmentStatus,
  AppSettings,
  CatalogItem,
  ClientNotification,
  ClientProfile,
  DatabaseStatus,
  Expense,
  InventoryItem,
  LoyaltyServiceCycle,
  LoyaltyVoucher,
  PaymentMethod,
  PaymentRecord,
  PaymentStatus,
  PushSubscriptionRecord,
  Review,
  StaffMember
} from '../../types';
import {
  BANKING_DETAILS,
  BUSINESS_PHONE,
  CATALOG as DEFAULT_CATALOG,
  CATALOG_KEY,
  CLIENT_NOTIFICATIONS_KEY,
  CLIENTS_KEY,
  DEFAULT_INVENTORY,
  DEFAULT_STAFF,
  EXPENSES_KEY,
  INVENTORY_KEY,
  PAYMENTS_KEY,
  PUSH_SUBSCRIPTIONS_KEY,
  REVIEWS_KEY,
  SETTINGS_KEY,
  STAFF_KEY,
  STORAGE_KEY
} from '../../constants';
import { compressImage } from '../../utils';
import { computeClientLoyaltySummary } from './loyalty';
import {
  mapRowToClientNotification,
  mapRowToPushSubscription,
  phonesMatch
} from './supabaseMessaging';

const TABLES_TO_CHECK = [
  'services',
  'clients',
  'appointments',
  'payments',
  'expenses',
  'reviews',
  'app_settings'
] as const;

const isMissingTableError = (error: any): boolean => {
  if (!error) return false;
  const code = String(error.code || '');
  const msg = String(error.message || '').toLowerCase();
  return (
    code === 'PGRST205' ||
    code === '42P01' ||
    msg.includes('could not find the table') ||
    msg.includes('does not exist')
  );
};

const isMissingColumnError = (error: any): boolean => {
  if (!error) return false;
  const code = String(error.code || '');
  const msg = String(error.message || '').toLowerCase();
  return (
    code === '42703' ||
    code === 'PGRST204' ||
    (msg.includes('column') && msg.includes('does not exist')) ||
    msg.includes('could not find the')
  );
};

const readLocal = <T>(key: string, fallback: T): T => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
};

const writeLocal = (key: string, value: unknown) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors
  }
};

const mapRowToAppointment = (row: any): Appointment => ({
  id: row.id,
  user_id: row.user_id || undefined,
  clientId: row.client_id || undefined,
  service_id: row.service_id || undefined,
  clientName: row.client_name || row.clientName || 'Cliente',
  clientEmail: row.client_email || undefined,
  date: row.date,
  time: row.time,
  service: row.service,
  paymentMethod: (row.payment_method as PaymentMethod) || PaymentMethod.TRANSFER,
  paymentStatus: (row.payment_status as PaymentStatus) || PaymentStatus.PENDING,
  paymentReference: row.payment_reference || undefined,
  payerName: row.payer_name || undefined,
  phone: row.phone || '',
  status: (row.status as AppointmentStatus) || AppointmentStatus.PENDING,
  createdAt: row.created_at ? new Date(row.created_at).getTime() : Date.now(),
  amount: Number(row.amount || 0),
  amountPaid: Number(row.amount_paid || 0),
  paymentProof: row.payment_proof || undefined,
  nailShape: row.nail_shape || undefined,
  notes: row.notes || undefined,
  discountApplied: Number(row.discount_applied || 0) || undefined,
  pointsRedeemed: Number(row.points_redeemed || 0) || undefined,
  loyaltyVoucherCode: row.loyalty_voucher_code || undefined,
  staffId: row.staff_id || undefined,
  staffName: row.staff_name || undefined,
  serviceDurationMinutes: row.service_duration_minutes
    ? Number(row.service_duration_minutes)
    : undefined
});

const mapAppointmentToRow = (apt: Appointment) => ({
  id: apt.id,
  user_id: apt.user_id || null,
  client_id: apt.clientId || null,
  service_id: apt.service_id || null,
  client_name: apt.clientName,
  client_email: apt.clientEmail || null,
  phone: apt.phone,
  date: apt.date,
  time: apt.time,
  service: apt.service,
  status: apt.status,
  amount: apt.amount || 0,
  amount_paid: apt.amountPaid || 0,
  payment_method: apt.paymentMethod,
  payment_status: apt.paymentStatus || PaymentStatus.PENDING,
  payment_reference: apt.paymentReference || null,
  payer_name: apt.payerName || null,
  payment_proof: apt.paymentProof || null,
  nail_shape: apt.nailShape || null,
  notes: apt.notes || null,
  discount_applied: apt.discountApplied || 0,
  points_redeemed: apt.pointsRedeemed || 0,
  loyalty_voucher_code: apt.loyaltyVoucherCode || null,
  staff_id: apt.staffId || null,
  staff_name: apt.staffName || null,
  service_duration_minutes: apt.serviceDurationMinutes || null
});

export const normalizePhoneId = (phone: string): string => {
  const digits = (phone || '').replace(/\D/g, '');
  return digits ? `CLI-${digits}` : `CLI-${Date.now()}`;
};

const parseVouchers = (raw: unknown): LoyaltyVoucher[] => {
  if (Array.isArray(raw)) return raw as LoyaltyVoucher[];
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
};

const parseServiceCycles = (
  raw: unknown
): Record<string, LoyaltyServiceCycle> => {
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    return raw as Record<string, LoyaltyServiceCycle>;
  }
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
        ? (parsed as Record<string, LoyaltyServiceCycle>)
        : {};
    } catch {
      return {};
    }
  }
  return {};
};

const mapRowToClient = (row: any): ClientProfile => ({
  id: row.id,
  authUserId: row.auth_user_id || undefined,
  fullName: row.full_name || 'Cliente',
  phone: row.phone || '',
  email: row.email || undefined,
  birthDate: row.birth_date || undefined,
  preferredService: row.preferred_service || undefined,
  preferredPayment: (row.preferred_payment as PaymentMethod) || undefined,
  nailShape: row.nail_shape || undefined,
  allergiesNotes: row.allergies_notes || undefined,
  totalVisits: Number(row.total_visits || 0),
  totalSpent: Number(row.total_spent || 0),
  loyaltyPoints: Number(row.loyalty_points || 0),
  loyaltyPointsRedeemed: Number(row.loyalty_points_redeemed || 0),
  loyaltyVouchers: parseVouchers(row.loyalty_vouchers),
  loyaltyServiceCycles: parseServiceCycles(row.loyalty_service_cycles),
  lastVisit: row.last_visit || undefined,
  createdAt: row.created_at ? new Date(row.created_at).getTime() : Date.now(),
  updatedAt: row.updated_at ? new Date(row.updated_at).getTime() : Date.now()
});

const mapClientToRow = (c: ClientProfile) => ({
  id: c.id,
  auth_user_id: c.authUserId || null,
  full_name: c.fullName,
  phone: c.phone,
  email: c.email || null,
  birth_date: c.birthDate || null,
  preferred_service: c.preferredService || null,
  preferred_payment: c.preferredPayment || null,
  nail_shape: c.nailShape || null,
  allergies_notes: c.allergiesNotes || null,
  total_visits: c.totalVisits || 0,
  total_spent: c.totalSpent || 0,
  loyalty_points: c.loyaltyPoints ?? 0,
  loyalty_points_redeemed: c.loyaltyPointsRedeemed ?? 0,
  loyalty_vouchers: c.loyaltyVouchers || [],
  loyalty_service_cycles: c.loyaltyServiceCycles || {},
  last_visit: c.lastVisit || null,
  updated_at: new Date().toISOString()
});

const mapRowToPayment = (row: any): PaymentRecord => ({
  id: row.id,
  appointmentId: row.appointment_id || '',
  clientId: row.client_id || undefined,
  clientName: row.client_name,
  clientPhone: row.client_phone,
  clientEmail: row.client_email || undefined,
  serviceId: row.service_id || undefined,
  serviceTitle: row.service_title,
  paymentMethod: (row.payment_method as PaymentMethod) || PaymentMethod.TRANSFER,
  paymentStatus: (row.payment_status as PaymentStatus) || PaymentStatus.PENDING,
  totalAmount: Number(row.total_amount || 0),
  paidAmount: Number(row.paid_amount || 0),
  currency: row.currency || 'PYG',
  payerName: row.payer_name || undefined,
  referenceNumber: row.reference_number || undefined,
  bankName: row.bank_name || undefined,
  proofUrl: row.proof_url || undefined,
  notes: row.notes || undefined,
  paidAt: row.paid_at || undefined,
  createdAt: row.created_at ? new Date(row.created_at).getTime() : Date.now()
});

const mapPaymentToRow = (pay: PaymentRecord) => ({
  id: pay.id,
  appointment_id: pay.appointmentId,
  client_id: pay.clientId || null,
  client_name: pay.clientName,
  client_phone: pay.clientPhone,
  client_email: pay.clientEmail || null,
  service_id: pay.serviceId || null,
  service_title: pay.serviceTitle,
  payment_method: pay.paymentMethod,
  payment_status: pay.paymentStatus,
  total_amount: pay.totalAmount,
  paid_amount: pay.paidAmount,
  currency: pay.currency || 'PYG',
  payer_name: pay.payerName || null,
  reference_number: pay.referenceNumber || null,
  bank_name: pay.bankName || null,
  proof_url: pay.proofUrl || null,
  notes: pay.notes || null,
  paid_at: pay.paidAt || null
});

const mapRowToService = (row: any): CatalogItem => {
  const fallback = DEFAULT_CATALOG[row.id];
  const rawImage = row.image || '';
  const isStaleLocalAsset =
    rawImage.includes('images.unsplash.com') || rawImage.startsWith('/src/assets/');
  const resolvedImage =
    rawImage && !isStaleLocalAsset ? rawImage : fallback?.image || rawImage;

  return {
    id: row.id,
    title: row.title,
    price: Number(row.price || 0),
    description: row.description || fallback?.description || '',
    image: resolvedImage,
    durationMinutes: row.duration_minutes
      ? Number(row.duration_minutes)
      : fallback?.durationMinutes || 90,
    active: row.active !== undefined ? Boolean(row.active) : true,
    sortOrder:
      row.sort_order !== undefined ? Number(row.sort_order) : fallback?.sortOrder || 99
  };
};

const mapServiceToRow = (item: CatalogItem) => ({
  id: item.id,
  title: item.title,
  price: Number(item.price || 0),
  description: item.description || '',
  image: item.image || '',
  duration_minutes: item.durationMinutes || 90,
  active: item.active !== false,
  sort_order: item.sortOrder ?? 99,
  updated_at: new Date().toISOString()
});

const mapRowToInventory = (row: any): InventoryItem => ({
  id: row.id,
  name: row.name || 'Insumo',
  category: row.category || 'Geles y Acrílicos',
  serviceType: row.service_type || undefined,
  currentStock: Number(row.current_stock ?? 0),
  minStock: Number(row.min_stock ?? 3),
  unit: row.unit || 'unidades',
  supplier: row.supplier || undefined,
  notes: row.notes || undefined,
  updatedAt: row.updated_at ? new Date(row.updated_at).getTime() : Date.now()
});

const mapInventoryToRow = (item: InventoryItem) => ({
  id: item.id,
  name: item.name,
  category: item.category || 'Geles y Acrílicos',
  service_type: item.serviceType || null,
  current_stock: Number(item.currentStock ?? 0),
  min_stock: Number(item.minStock ?? 3),
  unit: item.unit || 'unidades',
  supplier: item.supplier || null,
  notes: item.notes || null,
  updated_at: new Date().toISOString()
});

const mapRowToStaffMember = (row: any): StaffMember => ({
  id: row.id,
  name: row.name || 'Especialista',
  role: row.role || 'Técnica de Uñas',
  specialty: row.specialty || undefined,
  active: row.active !== false,
  createdAt: row.created_at ? new Date(row.created_at).getTime() : Date.now()
});

const mapStaffMemberToRow = (member: StaffMember) => ({
  id: member.id,
  name: member.name,
  role: member.role || 'Técnica de Uñas',
  specialty: member.specialty || null,
  active: member.active !== false,
  updated_at: new Date().toISOString()
});

export const checkDatabaseHealth = async (): Promise<DatabaseStatus> => {
  const missingTables: string[] = [];
  const missingUpdates: string[] = [];
  let connected = true;
  let lastError: string | undefined;

  const tableChecks = await Promise.all(
    TABLES_TO_CHECK.map(async (table) => {
      try {
        const { error } = await supabase.from(table).select('id').limit(1);
        return { table, error };
      } catch (err: any) {
        return { table, error: { message: err?.message || 'Error de conexión' } };
      }
    })
  );

  for (const { table, error } of tableChecks) {
    if (error) {
      if (isMissingTableError(error)) {
        missingTables.push(table);
      } else {
        connected = false;
        lastError = error.message;
      }
    }
  }

  if (connected && missingTables.length === 0) {
    const [
      aptColsRes,
      payColsRes,
      invCheckRes,
      clientLoyaltyRes,
      pushSubRes,
      notifRes,
      staffTableRes,
      aptStaffColsRes
    ] = await Promise.all([
      supabase
        .from('appointments')
        .select('id, client_id, nail_shape, discount_applied')
        .limit(1),
      supabase.from('payments').select('id, client_id').limit(1),
      supabase.from('inventory').select('id').limit(1),
      supabase.from('clients').select('id, loyalty_points, loyalty_service_cycles').limit(1),
      supabase.from('push_subscriptions').select('id').limit(1),
      supabase.from('client_notifications').select('id').limit(1),
      supabase.from('staff_members').select('id').limit(1),
      supabase
        .from('appointments')
        .select('id, staff_id, staff_name, service_duration_minutes')
        .limit(1)
    ]);

    if (aptColsRes.error && isMissingColumnError(aptColsRes.error)) {
      missingUpdates.push('citas (client_id, nail_shape, descuentos de fidelidad)');
    }
    if (aptStaffColsRes.error && isMissingColumnError(aptStaffColsRes.error)) {
      missingUpdates.push('citas (staff_id, staff_name y duración real del servicio)');
    }
    if (payColsRes.error && isMissingColumnError(payColsRes.error)) {
      missingUpdates.push('pagos (client_id)');
    }
    if (invCheckRes.error && isMissingTableError(invCheckRes.error)) {
      missingUpdates.push('inventario (tabla inventory para stock e insumos)');
    }
    if (clientLoyaltyRes.error && isMissingColumnError(clientLoyaltyRes.error)) {
      missingUpdates.push('fidelidad (loyalty_points, loyalty_vouchers y loyalty_service_cycles en clients)');
    }
    if (
      (pushSubRes.error && isMissingTableError(pushSubRes.error)) ||
      (notifRes.error && isMissingTableError(notifRes.error))
    ) {
      missingUpdates.push('notificaciones push (tablas push_subscriptions y client_notifications)');
    }
    if (staffTableRes.error && isMissingTableError(staffTableRes.error)) {
      missingUpdates.push('personal (tabla staff_members para rendimiento de técnicos)');
    }
  }

  return {
    connected,
    schemaReady: connected && missingTables.length === 0,
    checking: false,
    missingTables,
    missingUpdates,
    projectRef: SUPABASE_PROJECT_REF,
    lastChecked: Date.now(),
    error: lastError
  };
};

export const seedDefaultServicesInDb = async (): Promise<Record<string, CatalogItem>> => {
  const rows = Object.values(DEFAULT_CATALOG).map(mapServiceToRow);
  await supabase.from('services').upsert(rows, { onConflict: 'id' });
  writeLocal(CATALOG_KEY, DEFAULT_CATALOG);
  return { ...DEFAULT_CATALOG };
};

export const seedDefaultInventoryInDb = async (): Promise<InventoryItem[]> => {
  const rows = DEFAULT_INVENTORY.map(mapInventoryToRow);
  await supabase.from('inventory').upsert(rows, { onConflict: 'id' });
  writeLocal(INVENTORY_KEY, DEFAULT_INVENTORY);
  return [...DEFAULT_INVENTORY];
};

export const seedDefaultStaffInDb = async (): Promise<StaffMember[]> => {
  const rows = DEFAULT_STAFF.map(mapStaffMemberToRow);
  await supabase.from('staff_members').upsert(rows, { onConflict: 'id' });
  writeLocal(STAFF_KEY, DEFAULT_STAFF);
  return [...DEFAULT_STAFF];
};

export const loadAllFromDatabase = async (): Promise<{
  status: DatabaseStatus;
  catalog: Record<string, CatalogItem>;
  clients: ClientProfile[];
  appointments: Appointment[];
  payments: PaymentRecord[];
  expenses: Expense[];
  reviews: Review[];
  inventory: InventoryItem[];
  staffMembers: StaffMember[];
  pushSubscriptions: PushSubscriptionRecord[];
  clientNotifications: ClientNotification[];
  settings: AppSettings;
}> => {
  const status = await checkDatabaseHealth();

  const defaultSettings: AppSettings = {
    slotInterval: 90,
    businessPhone: BUSINESS_PHONE,
    bankFamiliarAccount: BANKING_DETAILS.FAMILIAR.account,
    bankUenoAlias: BANKING_DETAILS.UENO.alias
  };

  const localInventoryFallback = readLocal<InventoryItem[]>(INVENTORY_KEY, DEFAULT_INVENTORY);
  const localStaffFallback = readLocal<StaffMember[]>(STAFF_KEY, DEFAULT_STAFF);
  const localPushSubsFallback = readLocal<PushSubscriptionRecord[]>(PUSH_SUBSCRIPTIONS_KEY, []);
  const localNotificationsFallback = readLocal<ClientNotification[]>(
    CLIENT_NOTIFICATIONS_KEY,
    []
  );

  if (!status.schemaReady) {
    return {
      status,
      catalog: readLocal<Record<string, CatalogItem>>(CATALOG_KEY, DEFAULT_CATALOG),
      clients: readLocal<ClientProfile[]>(CLIENTS_KEY, []),
      appointments: readLocal<Appointment[]>(STORAGE_KEY, []),
      payments: readLocal<PaymentRecord[]>(PAYMENTS_KEY, []),
      expenses: readLocal<Expense[]>(EXPENSES_KEY, []),
      reviews: readLocal<Review[]>(REVIEWS_KEY, []),
      inventory: localInventoryFallback,
      staffMembers: localStaffFallback,
      pushSubscriptions: localPushSubsFallback,
      clientNotifications: localNotificationsFallback,
      settings: readLocal<AppSettings>(SETTINGS_KEY, defaultSettings)
    };
  }

  const [
    servicesRes,
    clientsRes,
    aptsRes,
    paysRes,
    expsRes,
    revsRes,
    settingsRes,
    invRes,
    pushSubsRes,
    notifsRes,
    staffRes
  ] = await Promise.all([
    supabase.from('services').select('*').order('sort_order', { ascending: true }),
    supabase.from('clients').select('*').order('updated_at', { ascending: false }),
    supabase.from('appointments').select('*').order('created_at', { ascending: false }),
    supabase.from('payments').select('*').order('created_at', { ascending: false }),
    supabase.from('expenses').select('*').order('date', { ascending: false }),
    supabase.from('reviews').select('*').order('date', { ascending: false }),
    supabase.from('app_settings').select('*').eq('id', 'default').maybeSingle(),
    supabase.from('inventory').select('*').order('name', { ascending: true }),
    supabase.from('push_subscriptions').select('*').order('last_seen_at', { ascending: false }),
    supabase
      .from('client_notifications')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(120),
    supabase.from('staff_members').select('*').order('name', { ascending: true })
  ]);

  let catalog: Record<string, CatalogItem> = {};
  if (servicesRes.data && servicesRes.data.length > 0) {
    servicesRes.data.forEach((row: any) => {
      const mapped = mapRowToService(row);
      catalog[mapped.id] = mapped;
    });
  } else {
    catalog = await seedDefaultServicesInDb();
  }

  let inventory: InventoryItem[] = localInventoryFallback;
  if (!invRes.error) {
    if (invRes.data && invRes.data.length > 0) {
      inventory = invRes.data.map(mapRowToInventory);
    } else {
      inventory = await seedDefaultInventoryInDb();
    }
  }

  const localClients = readLocal<ClientProfile[]>(CLIENTS_KEY, []);
  const clients = (clientsRes.data || []).map((row: any) => {
    const mapped = mapRowToClient(row);
    const localMatch = localClients.find((lc) => lc.id === mapped.id);
    if (
      localMatch &&
      (!mapped.loyaltyVouchers || mapped.loyaltyVouchers.length === 0) &&
      localMatch.loyaltyVouchers &&
      localMatch.loyaltyVouchers.length > 0
    ) {
      return {
        ...mapped,
        loyaltyPoints: localMatch.loyaltyPoints ?? mapped.loyaltyPoints,
        loyaltyPointsRedeemed:
          localMatch.loyaltyPointsRedeemed ?? mapped.loyaltyPointsRedeemed,
        loyaltyVouchers: localMatch.loyaltyVouchers
      };
    }
    return mapped;
  });

  const appointments = (aptsRes.data || []).map(mapRowToAppointment);
  const payments = (paysRes.data || []).map(mapRowToPayment);
  const expenses: Expense[] = (expsRes.data || []).map((e: any) => ({
    id: e.id,
    description: e.description,
    amount: Number(e.amount || 0),
    date: e.date,
    category: e.category || 'Insumos',
    provider: e.provider || undefined,
    notes: e.notes || undefined
  }));
  const reviews: Review[] = (revsRes.data || []).map((r: any) => ({
    id: r.id,
    clientName: r.client_name || 'Cliente',
    rating: Number(r.rating || 5),
    comment: r.comment,
    date: r.date
  }));

  const pushSubscriptions = !pushSubsRes.error
    ? (pushSubsRes.data || []).map(mapRowToPushSubscription)
    : localPushSubsFallback;

  const clientNotifications = !notifsRes.error
    ? (notifsRes.data || []).map(mapRowToClientNotification)
    : localNotificationsFallback;

  let staffMembers: StaffMember[] = localStaffFallback;
  if (!staffRes.error) {
    if (staffRes.data && staffRes.data.length > 0) {
      staffMembers = staffRes.data.map(mapRowToStaffMember);
    } else {
      staffMembers = await seedDefaultStaffInDb();
    }
  }

  const sRow = settingsRes.data;
  const settings: AppSettings = sRow
    ? {
        slotInterval: (sRow.slot_interval === 60 ? 60 : 90) as 60 | 90,
        businessPhone: sRow.business_phone || BUSINESS_PHONE,
        bankFamiliarAccount: sRow.bank_familiar_account || BANKING_DETAILS.FAMILIAR.account,
        bankUenoAlias: sRow.bank_ueno_alias || BANKING_DETAILS.UENO.alias,
        paymentQr: sRow.payment_qr || undefined,
        paymentQrSecondary: sRow.payment_qr_secondary || undefined
      }
    : defaultSettings;

  writeLocal(CATALOG_KEY, catalog);
  writeLocal(CLIENTS_KEY, clients);
  writeLocal(STORAGE_KEY, appointments);
  writeLocal(PAYMENTS_KEY, payments);
  writeLocal(EXPENSES_KEY, expenses);
  writeLocal(REVIEWS_KEY, reviews);
  writeLocal(INVENTORY_KEY, inventory);
  writeLocal(STAFF_KEY, staffMembers);
  writeLocal(PUSH_SUBSCRIPTIONS_KEY, pushSubscriptions);
  writeLocal(CLIENT_NOTIFICATIONS_KEY, clientNotifications);
  writeLocal(SETTINGS_KEY, settings);

  return {
    status,
    catalog,
    clients,
    appointments,
    payments,
    expenses,
    reviews,
    inventory,
    staffMembers,
    pushSubscriptions,
    clientNotifications,
    settings
  };
};

export const upsertClientInDb = async (client: ClientProfile) => {
  const prev = readLocal<ClientProfile[]>(CLIENTS_KEY, []);
  const exists = prev.some((c) => c.id === client.id);
  const next = exists
    ? prev.map((c) => (c.id === client.id ? { ...c, ...client } : c))
    : [client, ...prev];
  writeLocal(CLIENTS_KEY, next);

  const clientRow = mapClientToRow(client);
  let { error } = await supabase
    .from('clients')
    .upsert(clientRow, { onConflict: 'id' });

  if (error && isMissingColumnError(error)) {
    const {
      loyalty_points: _lp,
      loyalty_points_redeemed: _lpr,
      loyalty_vouchers: _lv,
      loyalty_service_cycles: _lsc,
      ...legacyClientRow
    } = clientRow;
    const retry = await supabase
      .from('clients')
      .upsert(legacyClientRow, { onConflict: 'id' });
    error = retry.error;
  }

  return { error };
};

export const createOrderWithPaymentInDb = async (
  appointment: Appointment,
  payment: PaymentRecord
): Promise<{
  savedToSupabase: boolean;
  conflict?: boolean;
  error?: string;
  clientFicha?: ClientProfile;
}> => {
  const prevApts = readLocal<Appointment[]>(STORAGE_KEY, []);

  // 1. Verificar disponibilidad en tiempo real en Supabase (todos los estados excepto CANCELADO bloquean el horario)
  const { data: remoteConflict, error: conflictCheckErr } = await supabase
    .from('appointments')
    .select('id, status')
    .eq('date', appointment.date)
    .eq('time', appointment.time)
    .neq('status', AppointmentStatus.CANCELLED)
    .limit(1);

  if (!conflictCheckErr && remoteConflict && remoteConflict.length > 0) {
    return {
      savedToSupabase: false,
      conflict: true,
      error:
        'Este horario ya fue reservado o confirmado. Por favor selecciona otro horario disponible.'
    };
  }

  // Si aún faltan tablas en Supabase, validar conflicto contra caché local
  if (conflictCheckErr && isMissingTableError(conflictCheckErr)) {
    const localConflict = prevApts.some(
      (a) =>
        a.date === appointment.date &&
        a.time === appointment.time &&
        a.status !== AppointmentStatus.CANCELLED
    );
    if (localConflict) {
      return {
        savedToSupabase: false,
        conflict: true,
        error:
          'Este horario ya está ocupado en la agenda. Por favor selecciona otro horario disponible.'
      };
    }
  }

  // 2. Preparar y asegurar Ficha de Clienta (clave foránea client_id)
  const clientId = normalizePhoneId(appointment.phone);
  const existingLocalClients = readLocal<ClientProfile[]>(CLIENTS_KEY, []);
  const existingLocal = existingLocalClients.find(
    (c) =>
      c.id === clientId ||
      (appointment.user_id && c.authUserId === appointment.user_id)
  );

  const { data: existingRemoteByPhone } = await supabase
    .from('clients')
    .select('*')
    .eq('id', clientId)
    .maybeSingle();

  let existingRemote = existingRemoteByPhone;
  if (!existingRemote && appointment.user_id) {
    const { data: existingRemoteByAuth } = await supabase
      .from('clients')
      .select('*')
      .eq('auth_user_id', appointment.user_id)
      .maybeSingle();
    existingRemote = existingRemoteByAuth;
  }

  const baseClient = existingRemote ? mapRowToClient(existingRemote) : existingLocal;

  const existingVouchers = baseClient?.loyaltyVouchers || [];
  const updatedVouchers = appointment.loyaltyVoucherCode
    ? existingVouchers.map((v) =>
        v.code === appointment.loyaltyVoucherCode
          ? { ...v, used: true, usedAt: Date.now(), appointmentId: appointment.id }
          : v
      )
    : existingVouchers;

  const clientFicha: ClientProfile = {
    id: clientId,
    authUserId: appointment.user_id || baseClient?.authUserId,
    fullName: appointment.clientName || baseClient?.fullName || 'Cliente',
    phone: appointment.phone,
    email: appointment.clientEmail || baseClient?.email,
    birthDate: baseClient?.birthDate,
    preferredService:
      appointment.service_id || appointment.service || baseClient?.preferredService,
    preferredPayment: appointment.paymentMethod || baseClient?.preferredPayment,
    nailShape: appointment.nailShape || baseClient?.nailShape,
    allergiesNotes: baseClient?.allergiesNotes,
    totalVisits: (baseClient?.totalVisits || 0) + 1,
    totalSpent: (baseClient?.totalSpent || 0) + (appointment.amount || 0),
    loyaltyPoints: baseClient?.loyaltyPoints ?? 0,
    loyaltyPointsRedeemed: baseClient?.loyaltyPointsRedeemed ?? 0,
    loyaltyVouchers: updatedVouchers,
    loyaltyServiceCycles: baseClient?.loyaltyServiceCycles || {},
    lastVisit: appointment.date,
    createdAt: baseClient?.createdAt || Date.now(),
    updatedAt: Date.now()
  };

  // Upsert client ficha first so appointments.client_id foreign key always succeeds
  await upsertClientInDb(clientFicha);

  const linkedAppointment: Appointment = { ...appointment, clientId };
  const linkedPayment: PaymentRecord = { ...payment, clientId };

  // 3. Insertar reserva con protección atómica contra doble reserva (código PostgreSQL 23505)
  const aptRow = mapAppointmentToRow(linkedAppointment);
  let { error: aptErr } = await supabase.from('appointments').insert(aptRow);

  // Compatibilidad automática si el usuario aún no ejecutó el ALTER TABLE para columnas nuevas
  if (aptErr && isMissingColumnError(aptErr)) {
    const {
      client_id: _c,
      nail_shape: _n,
      discount_applied: _d,
      points_redeemed: _pr,
      loyalty_voucher_code: _lvc,
      staff_id: _sid,
      staff_name: _sn,
      service_duration_minutes: _sdm,
      ...legacyAptRow
    } = aptRow;
    const retryRes = await supabase.from('appointments').insert(legacyAptRow);
    aptErr = retryRes.error;
  }

  if (aptErr) {
    const isDuplicateSlot =
      String(aptErr.code || '') === '23505' ||
      String(aptErr.message || '').toLowerCase().includes('appointments_unique_active_slot');

    if (isDuplicateSlot) {
      return {
        savedToSupabase: false,
        conflict: true,
        error:
          'Este horario acaba de ser reservado por otra clienta. Por favor elige otro horario libre.'
      };
    }

    // Fallback local si aún no se creó la tabla en Supabase
    writeLocal(STORAGE_KEY, [linkedAppointment, ...prevApts]);
    const prevPays = readLocal<PaymentRecord[]>(PAYMENTS_KEY, []);
    writeLocal(PAYMENTS_KEY, [linkedPayment, ...prevPays]);
    await upsertClientInDb(clientFicha);
    return { savedToSupabase: false, error: aptErr.message, clientFicha };
  }

  // Persistir caché local y ficha actualizada tras confirmar el slot en Supabase
  writeLocal(STORAGE_KEY, [linkedAppointment, ...prevApts]);
  const prevPays = readLocal<PaymentRecord[]>(PAYMENTS_KEY, []);
  writeLocal(PAYMENTS_KEY, [linkedPayment, ...prevPays]);
  writeLocal(
    CLIENTS_KEY,
    existingLocalClients.some((c) => c.id === clientFicha.id)
      ? existingLocalClients.map((c) => (c.id === clientFicha.id ? clientFicha : c))
      : [clientFicha, ...existingLocalClients]
  );

  const payRow = mapPaymentToRow(linkedPayment);
  let { error: payErr } = await supabase.from('payments').insert(payRow);
  if (payErr && isMissingColumnError(payErr)) {
    const { client_id: _c, ...legacyPayRow } = payRow;
    const retryPay = await supabase.from('payments').insert(legacyPayRow);
    payErr = retryPay.error;
  }

  if (payErr) {
    return { savedToSupabase: false, error: payErr.message, clientFicha };
  }

  return { savedToSupabase: true, clientFicha };
};

export const subscribeToBookingUpdates = (onChange: () => void): (() => void) => {
  const channel = supabase
    .channel('nails-diva-schedule-sync')
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'appointments' },
      () => onChange()
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'payments' },
      () => onChange()
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'inventory' },
      () => onChange()
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'clients' },
      () => onChange()
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'staff_members' },
      () => onChange()
    )
    .subscribe();

  return () => {
    supabase.removeChannel(channel);
  };
};

export const updateAppointmentStatusInDb = async (id: string, status: AppointmentStatus) => {
  const prev = readLocal<Appointment[]>(STORAGE_KEY, []);
  const updatedApts = prev.map((a) => (a.id === id ? { ...a, status } : a));
  writeLocal(STORAGE_KEY, updatedApts);
  const { error } = await supabase.from('appointments').update({ status }).eq('id', id);

  // Recalcular automáticamente puntos de fidelidad de la clienta al completar o modificar turno
  const targetApt = updatedApts.find((a) => a.id === id);
  if (targetApt) {
    const clientId = targetApt.clientId || normalizePhoneId(targetApt.phone);
    const localClients = readLocal<ClientProfile[]>(CLIENTS_KEY, []);
    const matchedClient = localClients.find(
      (c) => c.id === clientId || phonesMatch(c.phone, targetApt.phone)
    );
    if (matchedClient) {
      const clientApts = updatedApts.filter((a) => phonesMatch(a.phone, matchedClient.phone));
      const loyalty = computeClientLoyaltySummary(matchedClient, clientApts);
      const updatedClient: ClientProfile = {
        ...matchedClient,
        loyaltyPoints: loyalty.availablePoints,
        loyaltyPointsRedeemed: loyalty.redeemedPoints,
        updatedAt: Date.now()
      };
      await upsertClientInDb(updatedClient);
    }
  }

  return { error };
};

export const markNotificationReadInDb = async (id: string) => {
  const prev = readLocal<ClientNotification[]>(CLIENT_NOTIFICATIONS_KEY, []);
  writeLocal(
    CLIENT_NOTIFICATIONS_KEY,
    prev.map((n) => (n.id === id ? { ...n, read: true } : n))
  );
  await supabase.from('client_notifications').update({ read: true }).eq('id', id);
};

export const markAllClientNotificationsReadInDb = async (clientPhone: string) => {
  const prev = readLocal<ClientNotification[]>(CLIENT_NOTIFICATIONS_KEY, []);
  writeLocal(
    CLIENT_NOTIFICATIONS_KEY,
    prev.map((n) => (phonesMatch(n.clientPhone, clientPhone) ? { ...n, read: true } : n))
  );
  const targetIds = prev
    .filter((n) => !n.read && phonesMatch(n.clientPhone, clientPhone))
    .map((n) => n.id);
  if (targetIds.length > 0) {
    await supabase.from('client_notifications').update({ read: true }).in('id', targetIds);
  }
};

export const updateAppointmentAmountInDb = async (id: string, amount: number) => {
  const prev = readLocal<Appointment[]>(STORAGE_KEY, []);
  writeLocal(
    STORAGE_KEY,
    prev.map(a => (a.id === id ? { ...a, amount } : a))
  );
  const { error } = await supabase.from('appointments').update({ amount }).eq('id', id);
  await supabase.from('payments').update({ total_amount: amount }).eq('appointment_id', id);
  return { error };
};

export const updateAppointmentNotesInDb = async (id: string, notes: string) => {
  const prev = readLocal<Appointment[]>(STORAGE_KEY, []);
  writeLocal(
    STORAGE_KEY,
    prev.map(a => (a.id === id ? { ...a, notes } : a))
  );
  const { error } = await supabase.from('appointments').update({ notes }).eq('id', id);
  return { error };
};

export const deleteAppointmentInDb = async (id: string) => {
  const prev = readLocal<Appointment[]>(STORAGE_KEY, []);
  writeLocal(
    STORAGE_KEY,
    prev.filter(a => a.id !== id)
  );
  const prevPays = readLocal<PaymentRecord[]>(PAYMENTS_KEY, []);
  writeLocal(
    PAYMENTS_KEY,
    prevPays.filter(p => p.appointmentId !== id)
  );
  await supabase.from('payments').delete().eq('appointment_id', id);
  const { error } = await supabase.from('appointments').delete().eq('id', id);
  return { error };
};

export const uploadImageAsset = async (
  file: File,
  folder: 'services' | 'proofs',
  itemId: string
): Promise<string> => {
  const compressedDataUrl = await compressImage(file);

  try {
    const res = await fetch(compressedDataUrl);
    const blob = await res.blob();
    const filePath = `${folder}/${itemId}-${Date.now()}.jpg`;

    const { error: uploadError } = await supabase.storage
      .from('service-images')
      .upload(filePath, blob, {
        contentType: 'image/jpeg',
        upsert: true
      });

    if (!uploadError) {
      const { data } = supabase.storage.from('service-images').getPublicUrl(filePath);
      if (data?.publicUrl) {
        return data.publicUrl;
      }
    }
  } catch {
    // Fallback cleanly to compressed data URL
  }

  return compressedDataUrl;
};

export const savePaymentProofInDb = async (appointmentId: string, proofUrl: string) => {
  const prevApts = readLocal<Appointment[]>(STORAGE_KEY, []);
  writeLocal(
    STORAGE_KEY,
    prevApts.map(a =>
      a.id === appointmentId
        ? { ...a, paymentProof: proofUrl, paymentStatus: PaymentStatus.IN_REVIEW }
        : a
    )
  );
  const prevPays = readLocal<PaymentRecord[]>(PAYMENTS_KEY, []);
  writeLocal(
    PAYMENTS_KEY,
    prevPays.map(p =>
      p.appointmentId === appointmentId
        ? { ...p, proofUrl, paymentStatus: PaymentStatus.IN_REVIEW }
        : p
    )
  );

  await supabase
    .from('appointments')
    .update({
      payment_proof: proofUrl,
      payment_status: PaymentStatus.IN_REVIEW,
      status: AppointmentStatus.IN_REVIEW
    })
    .eq('id', appointmentId);

  const { error } = await supabase
    .from('payments')
    .update({
      proof_url: proofUrl,
      payment_status: PaymentStatus.IN_REVIEW
    })
    .eq('appointment_id', appointmentId);

  return { error };
};

export const updatePaymentRecordInDb = async (
  paymentId: string,
  appointmentId: string,
  patch: Partial<Pick<PaymentRecord, 'paymentStatus' | 'paidAmount' | 'referenceNumber' | 'notes'>>
) => {
  const paidAt =
    patch.paymentStatus === PaymentStatus.PAID ? new Date().toISOString() : undefined;

  const prevPays = readLocal<PaymentRecord[]>(PAYMENTS_KEY, []);
  writeLocal(
    PAYMENTS_KEY,
    prevPays.map(p =>
      p.id === paymentId ? { ...p, ...patch, ...(paidAt ? { paidAt } : {}) } : p
    )
  );

  const dbPatch: Record<string, any> = {};
  if (patch.paymentStatus !== undefined) dbPatch.payment_status = patch.paymentStatus;
  if (patch.paidAmount !== undefined) dbPatch.paid_amount = patch.paidAmount;
  if (patch.referenceNumber !== undefined) dbPatch.reference_number = patch.referenceNumber;
  if (patch.notes !== undefined) dbPatch.notes = patch.notes;
  if (paidAt) dbPatch.paid_at = paidAt;

  const { error } = await supabase.from('payments').update(dbPatch).eq('id', paymentId);

  if (appointmentId) {
    const aptPatch: Record<string, any> = {};
    if (patch.paymentStatus !== undefined) aptPatch.payment_status = patch.paymentStatus;
    if (patch.paidAmount !== undefined) aptPatch.amount_paid = patch.paidAmount;
    if (patch.paymentStatus === PaymentStatus.PAID) {
      aptPatch.status = AppointmentStatus.CONFIRMED;
    }
    if (Object.keys(aptPatch).length > 0) {
      await supabase.from('appointments').update(aptPatch).eq('id', appointmentId);
    }
  }

  return { error };
};

export const upsertServiceInDb = async (item: CatalogItem) => {
  const current = readLocal<Record<string, CatalogItem>>(CATALOG_KEY, DEFAULT_CATALOG);
  writeLocal(CATALOG_KEY, { ...current, [item.id]: item });
  const { error } = await supabase
    .from('services')
    .upsert(mapServiceToRow(item), { onConflict: 'id' });
  return { error };
};

export const deleteServiceInDb = async (id: string) => {
  const current = readLocal<Record<string, CatalogItem>>(CATALOG_KEY, DEFAULT_CATALOG);
  const next = { ...current };
  delete next[id];
  writeLocal(CATALOG_KEY, next);
  const { error } = await supabase.from('services').delete().eq('id', id);
  return { error };
};

export const addExpenseInDb = async (exp: Expense) => {
  const prev = readLocal<Expense[]>(EXPENSES_KEY, []);
  writeLocal(EXPENSES_KEY, [...prev, exp]);
  const { error } = await supabase.from('expenses').insert({
    id: exp.id,
    description: exp.description,
    amount: exp.amount,
    date: exp.date,
    category: exp.category || 'Insumos',
    provider: exp.provider || null,
    notes: exp.notes || null
  });
  return { error };
};

export const deleteExpenseInDb = async (id: string) => {
  const prev = readLocal<Expense[]>(EXPENSES_KEY, []);
  writeLocal(
    EXPENSES_KEY,
    prev.filter(e => e.id !== id)
  );
  const { error } = await supabase.from('expenses').delete().eq('id', id);
  return { error };
};

export const addReviewInDb = async (rev: Review) => {
  const prev = readLocal<Review[]>(REVIEWS_KEY, []);
  writeLocal(REVIEWS_KEY, [rev, ...prev]);
  const { error } = await supabase.from('reviews').insert({
    id: rev.id,
    client_name: rev.clientName,
    rating: rev.rating,
    comment: rev.comment,
    date: rev.date
  });
  return { error };
};

export const saveSettingsInDb = async (settings: AppSettings) => {
  writeLocal(SETTINGS_KEY, settings);
  const { error } = await supabase.from('app_settings').upsert(
    {
      id: 'default',
      slot_interval: settings.slotInterval,
      business_phone: settings.businessPhone || BUSINESS_PHONE,
      bank_familiar_account: settings.bankFamiliarAccount || BANKING_DETAILS.FAMILIAR.account,
      bank_ueno_alias: settings.bankUenoAlias || BANKING_DETAILS.UENO.alias,
      payment_qr: settings.paymentQr || null,
      payment_qr_secondary: settings.paymentQrSecondary || null,
      updated_at: new Date().toISOString()
    },
    { onConflict: 'id' }
  );
  return { error };
};

export const upsertInventoryItemInDb = async (item: InventoryItem) => {
  const prev = readLocal<InventoryItem[]>(INVENTORY_KEY, DEFAULT_INVENTORY);
  const exists = prev.some((i) => i.id === item.id);
  const next = exists
    ? prev.map((i) => (i.id === item.id ? item : i))
    : [item, ...prev];
  writeLocal(INVENTORY_KEY, next);
  const { error } = await supabase
    .from('inventory')
    .upsert(mapInventoryToRow(item), { onConflict: 'id' });
  return { error };
};

export const deleteInventoryItemInDb = async (id: string) => {
  const prev = readLocal<InventoryItem[]>(INVENTORY_KEY, DEFAULT_INVENTORY);
  writeLocal(
    INVENTORY_KEY,
    prev.filter((i) => i.id !== id)
  );
  const { error } = await supabase.from('inventory').delete().eq('id', id);
  return { error };
};

export const upsertStaffMemberInDb = async (member: StaffMember) => {
  const prev = readLocal<StaffMember[]>(STAFF_KEY, DEFAULT_STAFF);
  const exists = prev.some((m) => m.id === member.id);
  const next = exists
    ? prev.map((m) => (m.id === member.id ? member : m))
    : [...prev, member];
  writeLocal(STAFF_KEY, next);
  const { error } = await supabase
    .from('staff_members')
    .upsert(mapStaffMemberToRow(member), { onConflict: 'id' });
  return { error };
};

export const deleteStaffMemberInDb = async (id: string) => {
  const prev = readLocal<StaffMember[]>(STAFF_KEY, DEFAULT_STAFF);
  writeLocal(
    STAFF_KEY,
    prev.filter((m) => m.id !== id)
  );
  const { error } = await supabase.from('staff_members').delete().eq('id', id);
  return { error };
};

export const updateAppointmentStaffInDb = async (
  id: string,
  staffId?: string,
  staffName?: string,
  serviceDurationMinutes?: number
) => {
  const prev = readLocal<Appointment[]>(STORAGE_KEY, []);
  writeLocal(
    STORAGE_KEY,
    prev.map((a) =>
      a.id === id
        ? {
            ...a,
            staffId: staffId || undefined,
            staffName: staffName || undefined,
            serviceDurationMinutes:
              serviceDurationMinutes !== undefined
                ? serviceDurationMinutes
                : a.serviceDurationMinutes
          }
        : a
    )
  );

  const patch: Record<string, any> = {};
  if (staffId !== undefined) patch.staff_id = staffId || null;
  if (staffName !== undefined) patch.staff_name = staffName || null;
  if (serviceDurationMinutes !== undefined) {
    patch.service_duration_minutes = serviceDurationMinutes || null;
  }

  const { error } = await supabase.from('appointments').update(patch).eq('id', id);
  return { error };
};

export const deletePaymentInDb = async (paymentId: string) => {
  const prevPays = readLocal<PaymentRecord[]>(PAYMENTS_KEY, []);
  writeLocal(
    PAYMENTS_KEY,
    prevPays.filter((p) => p.id !== paymentId)
  );
  const { error } = await supabase.from('payments').delete().eq('id', paymentId);
  return { error };
};

export const deleteClientHistoryInDb = async (
  clientId: string,
  clientPhone: string
): Promise<{ error?: string }> => {
  const prevApts = readLocal<Appointment[]>(STORAGE_KEY, []);
  const matchingAptIds = prevApts
    .filter((a) => a.clientId === clientId || phonesMatch(a.phone, clientPhone))
    .map((a) => a.id);

  writeLocal(
    STORAGE_KEY,
    prevApts.filter((a) => a.clientId !== clientId && !phonesMatch(a.phone, clientPhone))
  );

  const prevPays = readLocal<PaymentRecord[]>(PAYMENTS_KEY, []);
  writeLocal(
    PAYMENTS_KEY,
    prevPays.filter(
      (p) =>
        p.clientId !== clientId &&
        !phonesMatch(p.clientPhone, clientPhone) &&
        !matchingAptIds.includes(p.appointmentId)
    )
  );

  const prevNotifs = readLocal<ClientNotification[]>(CLIENT_NOTIFICATIONS_KEY, []);
  writeLocal(
    CLIENT_NOTIFICATIONS_KEY,
    prevNotifs.filter(
      (n) => n.clientId !== clientId && !phonesMatch(n.clientPhone, clientPhone)
    )
  );

  const prevClients = readLocal<ClientProfile[]>(CLIENTS_KEY, []);
  const targetClient = prevClients.find(
    (c) => c.id === clientId || phonesMatch(c.phone, clientPhone)
  );

  let lastErr: string | undefined;

  if (matchingAptIds.length > 0) {
    await supabase.from('payments').delete().in('appointment_id', matchingAptIds);
    const { error: aptErr } = await supabase
      .from('appointments')
      .delete()
      .in('id', matchingAptIds);
    if (aptErr) lastErr = aptErr.message;
  }

  if (clientId) {
    await supabase.from('payments').delete().eq('client_id', clientId);
    const { error: aptByClientErr } = await supabase
      .from('appointments')
      .delete()
      .eq('client_id', clientId);
    if (aptByClientErr && !lastErr) lastErr = aptByClientErr.message;
    await supabase.from('client_notifications').delete().eq('client_id', clientId);
  }

  if (clientPhone.trim()) {
    await supabase.from('appointments').delete().eq('phone', clientPhone.trim());
    await supabase.from('payments').delete().eq('client_phone', clientPhone.trim());
    await supabase
      .from('client_notifications')
      .delete()
      .eq('client_phone', clientPhone.trim());
  }

  if (targetClient) {
    const resetClient: ClientProfile = {
      ...targetClient,
      totalVisits: 0,
      totalSpent: 0,
      loyaltyPoints: 0,
      loyaltyPointsRedeemed: 0,
      loyaltyVouchers: [],
      loyaltyServiceCycles: {},
      lastVisit: undefined,
      updatedAt: Date.now()
    };
    const { error: cliErr } = await upsertClientInDb(resetClient);
    if (cliErr && !lastErr) lastErr = cliErr.message;
  }

  return { error: lastErr };
};

export const deleteClientProfileInDb = async (
  clientId: string,
  clientPhone: string
): Promise<{ error?: string }> => {
  await deleteClientHistoryInDb(clientId, clientPhone);
  const prevClients = readLocal<ClientProfile[]>(CLIENTS_KEY, []);
  writeLocal(
    CLIENTS_KEY,
    prevClients.filter((c) => c.id !== clientId && !phonesMatch(c.phone, clientPhone))
  );
  const { error } = await supabase.from('clients').delete().eq('id', clientId);
  return { error: error?.message };
};

export const deleteStaffHistoryInDb = async (
  staffId: string,
  staffName?: string
): Promise<{ deletedIds: string[]; error?: string }> => {
  const prevApts = readLocal<Appointment[]>(STORAGE_KEY, []);
  const matchingIds = prevApts
    .filter(
      (a) =>
        a.staffId === staffId ||
        (staffName && a.staffName && a.staffName.toLowerCase() === staffName.toLowerCase())
    )
    .map((a) => a.id);

  if (matchingIds.length === 0) {
    return { deletedIds: [] };
  }

  writeLocal(
    STORAGE_KEY,
    prevApts.filter((a) => !matchingIds.includes(a.id))
  );

  const prevPays = readLocal<PaymentRecord[]>(PAYMENTS_KEY, []);
  writeLocal(
    PAYMENTS_KEY,
    prevPays.filter((p) => !matchingIds.includes(p.appointmentId))
  );

  await supabase.from('payments').delete().in('appointment_id', matchingIds);
  const { error } = await supabase.from('appointments').delete().in('id', matchingIds);

  return { deletedIds: matchingIds, error: error?.message };
};

export const clearClientTestAppointmentsInDb = async (
  clientId: string,
  clientPhone: string,
  preservedClientSnapshot?: ClientProfile
): Promise<{ deletedCount: number; error?: string }> => {
  if (preservedClientSnapshot) {
    await upsertClientInDb(preservedClientSnapshot);
  }

  const prevApts = readLocal<Appointment[]>(STORAGE_KEY, []);
  const matchingApts = prevApts.filter(
    (a) =>
      (clientId && a.clientId === clientId) ||
      (clientPhone && phonesMatch(a.phone, clientPhone))
  );
  const matchingAptIds = matchingApts.map((a) => a.id);

  if (matchingAptIds.length > 0) {
    writeLocal(
      STORAGE_KEY,
      prevApts.filter((a) => !matchingAptIds.includes(a.id))
    );
  }

  let lastErr: string | undefined;

  // Desvincular pagos antes de borrar citas para evitar ON DELETE CASCADE en Supabase
  if (matchingAptIds.length > 0) {
    await supabase
      .from('payments')
      .update({ appointment_id: null })
      .in('appointment_id', matchingAptIds);
    const { error: aptErr } = await supabase
      .from('appointments')
      .delete()
      .in('id', matchingAptIds);
    if (aptErr) lastErr = aptErr.message;
  }

  if (clientId) {
    await supabase
      .from('payments')
      .update({ appointment_id: null })
      .eq('client_id', clientId);
    const { error: aptByClientErr } = await supabase
      .from('appointments')
      .delete()
      .eq('client_id', clientId);
    if (aptByClientErr && !lastErr) lastErr = aptByClientErr.message;
  }

  if (clientPhone.trim()) {
    await supabase
      .from('payments')
      .update({ appointment_id: null })
      .eq('client_phone', clientPhone.trim());
    const { error: aptByPhoneErr } = await supabase
      .from('appointments')
      .delete()
      .eq('phone', clientPhone.trim());
    if (aptByPhoneErr && !lastErr) lastErr = aptByPhoneErr.message;
  }

  return { deletedCount: matchingAptIds.length, error: lastErr };
};

