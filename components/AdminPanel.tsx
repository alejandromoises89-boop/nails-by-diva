
import React, { useState, useMemo } from 'react';
import {
  Trash2,
  CheckCircle,
  Calendar as CalendarIcon,
  DollarSign,
  Upload,
  LayoutDashboard,
  Settings,
  List,
  Sparkles,
  ImageIcon,
  Edit2,
  Plus,
  X,
  Copy,
  Check,
  Info,
  Clock,
  CloudSync,
  ExternalLink,
  FileText,
  CreditCard,
  Eye,
  EyeOff,
  RefreshCw,
  Database,
  RotateCcw,
  ZoomIn,
  Users,
  Search,
  Phone,
  MessageCircle,
  Bell,
  Package,
  AlertTriangle,
  Minus,
  Award,
  Send,
  UserCheck,
  History
} from 'lucide-react';
import AnalyticsDashboard from './AnalyticsDashboard';
import StaffPerformance from './StaffPerformance';
import {
  Appointment,
  AppointmentStatus,
  AppSettings,
  Expense,
  CatalogItem,
  FavoriteBooking,
  FinancialStats,
  PaymentRecord,
  PaymentStatus,
  DatabaseStatus,
  ClientProfile,
  PaymentMethod,
  InventoryItem,
  PushSubscriptionRecord,
  StaffMember
} from '../types';
import {
  SUPABASE_SETUP_SQL,
  NAIL_SHAPES,
  PAYMENT_METHODS,
  INVENTORY_CATEGORIES,
  LOYALTY_FIRST_REDEMPTION_POINTS
} from '../constants';
import {
  generateWhatsAppLink,
  generateWhatsAppReminderLink,
  generateId,
  formatCurrency,
  exportToPDF
} from '../utils';
import { uploadImageAsset, normalizePhoneId } from '../src/lib/database';
import {
  computeClientLoyaltySummary,
  adminAdjustClientGlobalPoints,
  adminAdjustServicePoints,
  adminRedeemAndResetService,
  adminRedeemAndResetClientAccount,
  freezeClientLoyaltySnapshot,
  adminToggleCanjeCompletado
} from '../src/lib/loyalty';
import { phonesMatch } from '../src/lib/supabaseMessaging';

interface AdminPanelProps {
  appointments: Appointment[];
  payments: PaymentRecord[];
  clients?: ClientProfile[];
  settings: AppSettings;
  expenses: Expense[];
  inventory?: InventoryItem[];
  catalog: Record<string, CatalogItem>;
  staffMembers?: StaffMember[];
  pushSubscriptions?: PushSubscriptionRecord[];
  dbStatus: DatabaseStatus;
  onRefreshData: () => Promise<void>;
  onUpdateStatus: (id: string, status: AppointmentStatus) => void;
  onSendPushReminder?: (apt: Appointment) => Promise<void>;
  onUpdateAmount: (id: string, amount: number) => void;
  onUpdatePayment: (
    paymentId: string,
    appointmentId: string,
    patch: Partial<Pick<PaymentRecord, 'paymentStatus' | 'paidAmount' | 'referenceNumber' | 'notes'>>
  ) => Promise<void>;
  onSaveClient?: (client: ClientProfile) => Promise<void>;
  onAdminLoyaltyUpdate?: (client: ClientProfile, canjeLabel?: string) => Promise<void> | void;
  onDeletePayment?: (paymentId: string) => Promise<void> | void;
  onClearTestAppointments?: (
    clientId: string,
    clientPhone: string,
    preservedClient: ClientProfile
  ) => Promise<void> | void;
  onDeleteClientHistory?: (clientId: string, clientPhone: string) => Promise<void> | void;
  onDeleteClientProfile?: (clientId: string, clientPhone: string) => Promise<void> | void;
  onDeleteStaffHistory?: (staffId: string, staffName?: string) => Promise<void> | void;
  onSaveStaffMember?: (member: StaffMember) => Promise<void> | void;
  onDeleteStaffMember?: (id: string) => Promise<void> | void;
  onAssignAppointmentStaff?: (
    appointmentId: string,
    staffId?: string,
    staffName?: string,
    durationMinutes?: number
  ) => Promise<void> | void;
  onUpdateSettings: (settings: AppSettings) => Promise<void> | void;
  onSaveService: (item: CatalogItem) => Promise<void>;
  onDeleteService: (id: string) => Promise<void>;
  onRestoreDefaultCatalog: () => Promise<void>;
  onSaveInventoryItem?: (item: InventoryItem) => Promise<void> | void;
  onDeleteInventoryItem?: (id: string) => Promise<void> | void;
  onRestoreDefaultInventory?: () => Promise<void> | void;
  onDelete: (id: string) => void;
  onAddExpense: (expense: Expense) => void;
  onDeleteExpense: (id: string) => void;
  onUpdateNotes: (id: string, notes: string) => void;
  onSaveFavorite: (phone: string, fav: FavoriteBooking) => void;
}

const AdminPanel: React.FC<AdminPanelProps> = ({
  appointments = [],
  payments = [],
  clients = [],
  settings = { slotInterval: 90 } as AppSettings,
  expenses = [],
  inventory = [],
  catalog = {},
  staffMembers = [],
  pushSubscriptions = [],
  dbStatus,
  onRefreshData,
  onUpdateStatus,
  onSendPushReminder,
  onUpdatePayment,
  onSaveClient,
  onAdminLoyaltyUpdate,
  onDeletePayment,
  onClearTestAppointments,
  onDeleteClientHistory,
  onDeleteClientProfile,
  onDeleteStaffHistory,
  onSaveStaffMember,
  onDeleteStaffMember,
  onAssignAppointmentStaff,
  onUpdateSettings,
  onSaveService,
  onDeleteService,
  onRestoreDefaultCatalog,
  onSaveInventoryItem,
  onDeleteInventoryItem,
  onRestoreDefaultInventory,
  onDelete,
  onAddExpense,
  onDeleteExpense
}) => {
  const [activeTab, setActiveTab] = useState<
    | 'dashboard'
    | 'appointments'
    | 'payments'
    | 'clients'
    | 'loyalty'
    | 'staff'
    | 'inventory'
    | 'expenses'
    | 'services'
    | 'settings'
  >('dashboard');
  const [dateFilter, setDateFilter] = useState<'all' | 'day' | 'week' | 'month'>('all');
  const [paymentFilter, setPaymentFilter] = useState<'all' | PaymentStatus>('all');
  const [clientSearch, setClientSearch] = useState('');
  const [loyaltySearch, setLoyaltySearch] = useState('');
  const [selectedLoyaltyClientId, setSelectedLoyaltyClientId] = useState<string | null>(null);
  const [globalPointEdits, setGlobalPointEdits] = useState<Record<string, string>>({});
  const [servicePointEdits, setServicePointEdits] = useState<Record<string, string>>({});
  const [newServiceKeyMap, setNewServiceKeyMap] = useState<Record<string, string>>({});
  const [confirmResetClientId, setConfirmResetClientId] = useState<string | null>(null);
  const [confirmResetServiceKey, setConfirmResetServiceKey] = useState<string | null>(null);
  const [confirmDeletePaymentId, setConfirmDeletePaymentId] = useState<string | null>(null);
  const [inspectingClientHistory, setInspectingClientHistory] = useState<ClientProfile | null>(
    null
  );
  const [confirmClearClientHistoryId, setConfirmClearClientHistoryId] = useState<string | null>(
    null
  );
  const [confirmClearTestAptsClientId, setConfirmClearTestAptsClientId] = useState<string | null>(
    null
  );
  const [confirmDeleteClientProfileId, setConfirmDeleteClientProfileId] = useState<string | null>(
    null
  );
  const [confirmDeleteAptId, setConfirmDeleteAptId] = useState<string | null>(null);
  const [inventorySearch, setInventorySearch] = useState('');
  const [inventoryFilter, setInventoryFilter] = useState<'all' | 'low' | 'ok'>('all');
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const [isRefreshingDb, setIsRefreshingDb] = useState(false);
  const [copiedSql, setCopiedSql] = useState(false);
  const [showSqlModal, setShowSqlModal] = useState(false);
  const [proofPreviewUrl, setProofPreviewUrl] = useState<string | null>(null);
  const [confirmDeleteServiceId, setConfirmDeleteServiceId] = useState<string | null>(null);
  const [confirmDeleteInventoryId, setConfirmDeleteInventoryId] = useState<string | null>(null);

  const [startDate] = useState(
    new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().split('T')[0]
  );
  const [endDate] = useState(new Date().toISOString().split('T')[0]);

  const [editingService, setEditingService] = useState<CatalogItem | null>(null);
  const [editingExpense, setEditingExpense] = useState<Partial<Expense> | null>(null);
  const [editingClient, setEditingClient] = useState<Partial<ClientProfile> | null>(null);
  const [editingInventory, setEditingInventory] = useState<Partial<InventoryItem> | null>(null);
  const [localSettings, setLocalSettings] = useState<AppSettings>(settings);

  React.useEffect(() => {
    setLocalSettings(settings);
  }, [settings]);

  const filteredAppointments = useMemo(() => {
    const now = new Date();
    const today = now.toISOString().split('T')[0];

    return appointments
      .filter((a) => {
        if (dateFilter === 'all') return true;
        if (dateFilter === 'day') return a.date === today;

        const aptDate = new Date(a.date + 'T00:00:00');
        if (dateFilter === 'week') {
          const weekAgo = new Date();
          weekAgo.setDate(now.getDate() - 7);
          return aptDate >= weekAgo && aptDate <= now;
        }
        if (dateFilter === 'month') {
          return (
            aptDate.getMonth() === now.getMonth() &&
            aptDate.getFullYear() === now.getFullYear()
          );
        }
        return true;
      })
      .slice();
  }, [appointments, dateFilter]);

  const filteredPayments = useMemo(() => {
    if (paymentFilter === 'all') return payments;
    return payments.filter((p) => p.paymentStatus === paymentFilter);
  }, [payments, paymentFilter]);

  const paymentSummary = useMemo(() => {
    const collected = payments
      .filter(
        (p) =>
          p.paymentStatus === PaymentStatus.PAID ||
          p.paymentStatus === PaymentStatus.PARTIAL
      )
      .reduce((sum, p) => sum + (p.paidAmount || 0), 0);

    const pending = payments
      .filter(
        (p) =>
          p.paymentStatus === PaymentStatus.PENDING ||
          p.paymentStatus === PaymentStatus.IN_REVIEW
      )
      .reduce((sum, p) => sum + Math.max(0, p.totalAmount - (p.paidAmount || 0)), 0);

    return { collected, pending, count: payments.length };
  }, [payments]);

  const sortedServices = useMemo(() => {
    return (Object.values(catalog || {}) as CatalogItem[]).sort(
      (a, b) => (a.sortOrder ?? 99) - (b.sortOrder ?? 99)
    );
  }, [catalog]);

  const filteredClients = useMemo(() => {
    const q = clientSearch.trim().toLowerCase();
    if (!q) return clients;
    return clients.filter(
      (c) =>
        c.fullName.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        (c.email && c.email.toLowerCase().includes(q)) ||
        (c.nailShape && c.nailShape.toLowerCase().includes(q))
    );
  }, [clients, clientSearch]);

  const lowStockItems = useMemo(() => {
    return inventory
      .filter((item) => item.currentStock <= item.minStock)
      .slice()
      .sort((a, b) => a.currentStock - b.currentStock);
  }, [inventory]);

  const outOfStockCount = useMemo(() => {
    return inventory.filter((item) => item.currentStock <= 0).length;
  }, [inventory]);

  const filteredInventory = useMemo(() => {
    const q = inventorySearch.trim().toLowerCase();
    return inventory
      .filter((item) => {
        if (inventoryFilter === 'low' && item.currentStock > item.minStock) return false;
        if (inventoryFilter === 'ok' && item.currentStock <= item.minStock) return false;
        if (!q) return true;
        return (
          item.name.toLowerCase().includes(q) ||
          item.category.toLowerCase().includes(q) ||
          (item.serviceType && item.serviceType.toLowerCase().includes(q)) ||
          (item.supplier && item.supplier.toLowerCase().includes(q))
        );
      })
      .slice()
      .sort((a, b) => {
        const aLow = a.currentStock <= a.minStock ? 0 : 1;
        const bLow = b.currentStock <= b.minStock ? 0 : 1;
        if (aLow !== bLow) return aLow - bLow;
        return a.currentStock - b.currentStock;
      });
  }, [inventory, inventoryFilter, inventorySearch]);

  const handleQuickAdjustStock = async (item: InventoryItem, delta: number) => {
    if (!onSaveInventoryItem) return;
    await onSaveInventoryItem({
      ...item,
      currentStock: Math.max(0, item.currentStock + delta),
      updatedAt: Date.now()
    });
  };

  const stats = useMemo<FinancialStats>(() => {
    const income = appointments
      .filter(
        (a) =>
          a.status === AppointmentStatus.COMPLETED ||
          a.status === AppointmentStatus.CONFIRMED
      )
      .reduce((sum, a) => sum + (a.amount || 0), 0);
    const expTotal = expenses.reduce((sum, e) => sum + e.amount, 0);
    return { income, expenses: expTotal, net: income - expTotal };
  }, [appointments, expenses]);

  const handleNotifyStatus = (apt: Appointment, status: AppointmentStatus) => {
    onUpdateStatus(apt.id, status);
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0] && editingService) {
      setIsUploadingImage(true);
      try {
        const uploadedUrl = await uploadImageAsset(
          e.target.files[0],
          'services',
          editingService.id
        );
        setEditingService({ ...editingService, image: uploadedUrl });
      } catch (err) {
        console.error('Error al procesar la imagen:', err);
      } finally {
        setIsUploadingImage(false);
      }
    }
  };

  const handleCopySql = () => {
    navigator.clipboard.writeText(SUPABASE_SETUP_SQL);
    setCopiedSql(true);
    setTimeout(() => setCopiedSql(false), 2500);
  };

  const handleCheckConnection = async () => {
    setIsRefreshingDb(true);
    try {
      await onRefreshData();
    } finally {
      setIsRefreshingDb(false);
    }
  };

  return (
    <div className="w-full max-w-6xl mx-auto px-4 pb-24 space-y-8 animate-in fade-in duration-500">
      {/* ESTADO DE SUPABASE Y ACCIONES */}
      <div className="bg-white p-6 md:p-8 rounded-[2.5rem] border border-brand-200 shadow-xl flex flex-col md:flex-row items-center justify-between gap-6">
        <div className="flex items-center gap-5">
          <div
            className={`p-4 md:p-5 rounded-3xl ${
              dbStatus.schemaReady
                ? 'bg-brand-900 text-gold-400'
                : 'bg-amber-100 text-amber-700'
            }`}
          >
            <CloudSync className="w-8 h-8 md:w-10 md:h-10" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="font-serif text-2xl md:text-3xl text-brand-900">
                Base de Datos Supabase
              </h3>
              <span
                className={`px-3 py-1 rounded-full text-[9px] font-black uppercase tracking-wider ${
                  dbStatus.checking
                    ? 'bg-brand-100 text-brand-800'
                    : dbStatus.schemaReady && !(dbStatus.missingUpdates?.length)
                    ? 'bg-green-100 text-green-700'
                    : 'bg-amber-100 text-amber-800'
                }`}
              >
                {dbStatus.checking
                  ? 'Verificando...'
                  : dbStatus.schemaReady && !(dbStatus.missingUpdates?.length)
                  ? 'Conectado y Activo ✓'
                  : dbStatus.schemaReady
                  ? 'Actualización SQL Pendiente'
                  : !dbStatus.connected
                  ? 'Error de Conexión'
                  : 'Faltan Tablas SQL'}
              </span>
            </div>
            <p className="text-[10px] font-black uppercase text-brand-400 tracking-widest mt-1">
              Proyecto: nails-by-diva ({dbStatus.projectRef})
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-3 w-full md:w-auto">
          <button
            onClick={handleCheckConnection}
            disabled={isRefreshingDb}
            className="flex-1 md:flex-none flex items-center justify-center gap-2 px-5 py-4 bg-brand-50 border border-brand-200 text-brand-900 rounded-2xl text-[10px] font-black uppercase tracking-widest hover:bg-brand-100 transition-all"
          >
            <RefreshCw className={`w-4 h-4 ${isRefreshingDb ? 'animate-spin' : ''}`} />
            Sincronizar
          </button>
          <button
            onClick={() => setShowSqlModal(true)}
            className="flex-1 md:flex-none flex items-center justify-center gap-2 px-5 py-4 bg-brand-900 text-white rounded-2xl text-[10px] font-black uppercase tracking-widest hover:bg-black transition-all shadow-lg"
          >
            <Database className="w-4 h-4 text-gold-400" /> Script SQL
          </button>
          <button
            onClick={() => exportToPDF(appointments, expenses, startDate, endDate, stats)}
            className="flex-1 md:flex-none flex items-center justify-center gap-2 px-6 py-4 bg-gold-500 text-white rounded-2xl text-[10px] font-black uppercase tracking-widest hover:bg-gold-600 transition-all shadow-xl"
          >
            <FileText className="w-4 h-4" /> Exportar PDF
          </button>
        </div>
      </div>

      {/* ALERTA DE TABLAS O ACTUALIZACIONES SQL EN SUPABASE */}
      {!dbStatus.checking &&
        (!dbStatus.schemaReady || (dbStatus.missingUpdates?.length || 0) > 0) && (
        <div className="bg-amber-50 border-2 border-amber-200 rounded-[2rem] p-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs font-black uppercase tracking-wider text-amber-900">
              {dbStatus.missingTables.length > 0
                ? 'Conexión con Supabase lista · Crea las tablas con 1 clic'
                : dbStatus.missingUpdates?.length
                ? 'Tablas conectadas · Actualización de columnas disponible'
                : 'No se pudo verificar el esquema de Supabase'}
            </p>
            <p className="text-xs text-amber-800 leading-relaxed">
              {dbStatus.missingTables.length > 0 ? (
                <>
                  Tu proyecto <span className="font-mono font-bold">{dbStatus.projectRef}</span>{' '}
                  está conectado, pero aún faltan las tablas ({dbStatus.missingTables.join(', ')}).
                  Copia el SQL, pégalo en tu SQL Editor de Supabase y pulsa "Run", luego presiona
                  Sincronizar.
                </>
              ) : dbStatus.missingUpdates?.length ? (
                <>
                  Tu proyecto <span className="font-mono font-bold">{dbStatus.projectRef}</span>{' '}
                  ya tiene las 7 tablas creadas y funcionando. Para activar los campos nuevos (
                  {dbStatus.missingUpdates.join(', ')}), copia el Script SQL actualizado, pulsa
                  "Run" en Supabase y luego presiona Sincronizar.
                </>
              ) : (
                <>
                  Hubo un problema temporal al consultar{' '}
                  <span className="font-mono font-bold">{dbStatus.projectRef}</span>:{' '}
                  {dbStatus.error || 'Verifica tu conexión y presiona Sincronizar.'}
                </>
              )}
            </p>
          </div>
          <div className="flex flex-wrap gap-2 shrink-0">
            <button
              onClick={handleCopySql}
              className="px-4 py-3 bg-amber-900 text-white rounded-xl text-[10px] font-black uppercase tracking-widest flex items-center gap-2 hover:bg-black transition-all"
            >
              {copiedSql ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              {copiedSql ? 'SQL Copiado' : 'Copiar SQL'}
            </button>
            <a
              href={`https://supabase.com/dashboard/project/${dbStatus.projectRef}/sql/new`}
              target="_blank"
              rel="noreferrer"
              className="px-4 py-3 bg-white border border-amber-300 text-amber-900 rounded-xl text-[10px] font-black uppercase tracking-widest flex items-center gap-2 hover:bg-amber-100 transition-all"
            >
              Abrir SQL Editor <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>
      )}

      {/* SISTEMA DE ALERTAS DE STOCK BAJO */}
      {lowStockItems.length > 0 && (
        <div
          role="alert"
          className="bg-amber-50 border border-amber-300 rounded-3xl p-5 md:p-6 space-y-4"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start sm:items-center gap-3">
              <div className="p-2.5 bg-amber-100 text-amber-800 rounded-2xl shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h4 className="font-serif text-lg md:text-xl text-amber-950">
                  Alerta de Stock Bajo en Insumos ({lowStockItems.length})
                </h4>
                <p className="text-xs text-amber-800">
                  {outOfStockCount > 0
                    ? `${outOfStockCount} agotado(s) y ${lowStockItems.length - outOfStockCount} en nivel mínimo para servicios.`
                    : 'Estos insumos alcanzaron su mínimo recomendado para atender reservas.'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setInventoryFilter('low');
                setActiveTab('inventory');
              }}
              className="px-4 py-2.5 bg-brand-900 text-white rounded-xl text-xs font-semibold hover:bg-black transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
            >
              Gestionar Inventario
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {lowStockItems.map((item) => {
              const isOut = item.currentStock <= 0;
              return (
                <div
                  key={item.id}
                  className={`flex items-center justify-between gap-3 px-4 py-3 rounded-2xl border ${
                    isOut
                      ? 'bg-red-50 border-red-200'
                      : 'bg-white border-amber-200'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-brand-900 truncate">
                      {item.name}
                    </p>
                    <p className="text-[11px] text-brand-800 font-mono tabular-nums">
                      Stock: <strong className={isOut ? 'text-red-700' : 'text-amber-800'}>{item.currentStock}</strong> / mín. {item.minStock} {item.unit}
                      {item.serviceType ? ` · ${item.serviceType}` : ''}
                    </p>
                  </div>
                  {onSaveInventoryItem && (
                    <button
                      type="button"
                      onClick={() => handleQuickAdjustStock(item, 5)}
                      className="px-2.5 py-1.5 bg-brand-50 border border-brand-200 text-brand-900 rounded-lg text-[11px] font-semibold hover:bg-brand-900 hover:text-white transition-colors whitespace-nowrap shrink-0"
                      title="Reponer +5 unidades"
                    >
                      +5 Reponer
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TABS NAVIGATION */}
      <div className="flex overflow-x-auto no-scrollbar gap-2 bg-white/85 backdrop-blur-xl p-2 rounded-[2rem] border border-brand-200 shadow-sm sticky top-14 z-40">
        {[
          { id: 'dashboard', icon: LayoutDashboard, label: 'Resumen' },
          { id: 'appointments', icon: List, label: `Agenda (${appointments.length})` },
          { id: 'payments', icon: CreditCard, label: `Pagos (${payments.length})` },
          { id: 'clients', icon: Users, label: `Clientas (${clients.length})` },
          { id: 'loyalty', icon: Award, label: 'Fidelidad y Canjes' },
          { id: 'staff', icon: UserCheck, label: 'Rendimiento del personal' },
          {
            id: 'inventory',
            icon: Package,
            label:
              lowStockItems.length > 0
                ? `Inventario (${lowStockItems.length} bajo)`
                : `Inventario (${inventory.length})`,
            hasAlert: lowStockItems.length > 0
          },
          { id: 'expenses', icon: DollarSign, label: 'Egresos' },
          { id: 'services', icon: Sparkles, label: 'Servicios y Fotos' },
          { id: 'settings', icon: Settings, label: 'Ajustes' }
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setActiveTab(t.id as any)}
            className={`flex items-center gap-2 px-5 py-4 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all whitespace-nowrap shrink-0 ${
              activeTab === t.id
                ? 'bg-brand-900 text-white shadow-xl'
                : t.hasAlert
                ? 'text-amber-800 bg-amber-50 hover:bg-amber-100'
                : 'text-brand-400 hover:bg-brand-50'
            }`}
          >
            <t.icon className="w-4 h-4" /> {t.label}
          </button>
        ))}
      </div>

      <div className="min-h-[500px]">
        {/* TAB: DASHBOARD ANALÍTICO */}
        {activeTab === 'dashboard' && (
          <AnalyticsDashboard
            appointments={appointments}
            expenses={expenses}
            catalog={catalog}
            settings={settings}
          />
        )}

        {/* TAB: RENDIMIENTO DEL PERSONAL */}
        {activeTab === 'staff' && (
          <StaffPerformance
            appointments={appointments}
            staffMembers={staffMembers}
            catalog={catalog}
            onSaveStaffMember={onSaveStaffMember}
            onDeleteStaffMember={onDeleteStaffMember}
            onDeleteStaffHistory={onDeleteStaffHistory}
            onDeleteAppointment={onDelete}
            onAssignAppointmentStaff={onAssignAppointmentStaff}
          />
        )}

        {/* TAB: AGENDA DE TURNOS */}
        {activeTab === 'appointments' && (
          <div className="space-y-6 animate-in slide-in-from-bottom-5">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <h3 className="font-serif text-3xl">Agenda de Turnos y Pedidos</h3>
                <p className="text-xs text-brand-400 mt-1">
                  {pushSubscriptions.filter((s) => s.active).length} dispositivo(s) con
                  notificaciones push de Supabase activas
                </p>
              </div>
              <div className="flex bg-brand-50 p-1 rounded-xl border border-brand-100">
                {(['all', 'day', 'week', 'month'] as const).map((f) => (
                  <button
                    key={f}
                    onClick={() => setDateFilter(f)}
                    className={`px-4 py-2 rounded-lg text-[10px] font-black uppercase tracking-widest transition-all ${
                      dateFilter === f
                        ? 'bg-brand-900 text-white shadow-md'
                        : 'text-brand-400 hover:text-brand-900'
                    }`}
                  >
                    {f === 'all'
                      ? 'Todos'
                      : f === 'day'
                      ? 'Hoy'
                      : f === 'week'
                      ? 'Semana'
                      : 'Mes'}
                  </button>
                ))}
              </div>
            </div>

            {filteredAppointments.length === 0 ? (
              <div className="bg-white p-20 rounded-[3rem] border border-brand-200 shadow-inner text-center">
                <CalendarIcon className="w-12 h-12 text-brand-200 mx-auto mb-4" />
                <p className="text-brand-400 font-serif italic">
                  No hay citas para este periodo
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {filteredAppointments.map((a) => (
                  <div
                    key={a.id}
                    className={`bg-white p-6 rounded-3xl border shadow-sm flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6 transition-all ${
                      a.status === AppointmentStatus.CANCELLED
                        ? 'opacity-60 grayscale border-brand-200 bg-brand-50/50'
                        : 'border-brand-200'
                    }`}
                  >
                    <div className="flex-1 text-left w-full space-y-2">
                      <div className="flex flex-wrap items-center gap-3">
                        <h4 className="font-serif text-2xl text-brand-900">
                          {a.clientName}
                        </h4>
                        <span
                          className={`text-[10px] font-bold uppercase px-2.5 py-0.5 rounded-md text-white ${
                            a.status === AppointmentStatus.CONFIRMED
                              ? 'bg-green-600'
                              : a.status === AppointmentStatus.IN_REVIEW
                              ? 'bg-orange-500'
                              : a.status === AppointmentStatus.COMPLETED
                              ? 'bg-blue-600'
                              : a.status === AppointmentStatus.CANCELLED
                              ? 'bg-gray-500'
                              : 'bg-yellow-500'
                          }`}
                        >
                          {a.status}
                        </span>
                        <span className="text-xs font-mono tabular-nums font-semibold text-brand-800">
                          {a.paymentMethod} · {formatCurrency(a.amount || 0)}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-4 text-xs font-semibold text-brand-400">
                        <span className="flex items-center gap-1">
                          <CalendarIcon className="w-3.5 h-3.5" /> {a.date}
                        </span>
                        <span className="flex items-center gap-1 font-mono tabular-nums">
                          <Clock className="w-3.5 h-3.5" /> {a.time} hs
                        </span>
                        <span className="flex items-center gap-1 text-brand-800">
                          <Sparkles className="w-3.5 h-3.5 text-gold-500" /> {a.service}
                        </span>
                        {a.phone && (
                          <span className="flex items-center gap-1 font-mono tabular-nums text-brand-800">
                            <Phone className="w-3.5 h-3.5 text-brand-400" /> {a.phone}
                          </span>
                        )}
                        {a.paymentReference && (
                          <span className="font-mono text-brand-800">
                            Ref: {a.paymentReference}
                          </span>
                        )}
                      </div>
                      {a.notes && (
                        <p className="text-xs text-brand-800 italic bg-brand-50 px-3 py-2 rounded-xl">
                          "{a.notes}"
                        </p>
                      )}
                      {onAssignAppointmentStaff && staffMembers.length > 0 && (
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <label className="text-[11px] font-semibold text-brand-400 flex items-center gap-1">
                            <UserCheck className="w-3.5 h-3.5 text-gold-600" /> Técnico:
                          </label>
                          <select
                            value={a.staffId || ''}
                            onChange={(e) => {
                              const picked = staffMembers.find((m) => m.id === e.target.value);
                              onAssignAppointmentStaff(
                                a.id,
                                picked?.id || '',
                                picked?.name || '',
                                a.serviceDurationMinutes
                              );
                            }}
                            className="bg-brand-50 border border-brand-200 rounded-xl px-2.5 py-1.5 text-xs font-semibold text-brand-900"
                          >
                            <option value="">Sin asignar</option>
                            {staffMembers.map((m) => (
                              <option key={m.id} value={m.id}>
                                {m.name}
                              </option>
                            ))}
                          </select>
                          <label className="text-[11px] font-semibold text-brand-400 ml-1">
                            Duración:
                          </label>
                          <select
                            value={
                              a.serviceDurationMinutes ||
                              (a.service_id ? catalog[a.service_id]?.durationMinutes : undefined) ||
                              90
                            }
                            onChange={(e) => {
                              const mins = Number(e.target.value) || 90;
                              onAssignAppointmentStaff(a.id, a.staffId, a.staffName, mins);
                            }}
                            className="bg-brand-50 border border-brand-200 rounded-xl px-2.5 py-1.5 text-xs font-mono tabular-nums font-semibold text-brand-900"
                          >
                            {[30, 45, 60, 75, 90, 105, 120, 150, 180].map((m) => (
                              <option key={m} value={m}>
                                {m} min
                              </option>
                            ))}
                          </select>
                        </div>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-2 w-full lg:w-auto">
                      {a.paymentProof && (
                        <button
                          onClick={() => setProofPreviewUrl(a.paymentProof!)}
                          className="px-3 py-2.5 bg-amber-50 text-amber-800 rounded-xl hover:bg-amber-600 hover:text-white transition-all flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap shrink-0"
                        >
                          <ZoomIn className="w-4 h-4" /> Comprobante
                        </button>
                      )}
                      {a.status !== AppointmentStatus.CANCELLED && (
                        <>
                          <button
                            onClick={() =>
                              handleNotifyStatus(a, AppointmentStatus.IN_REVIEW)
                            }
                            className="flex-1 lg:flex-none px-3 py-2.5 bg-orange-50 text-orange-700 rounded-xl hover:bg-orange-600 hover:text-white transition-all flex items-center justify-center gap-1.5 text-xs font-semibold whitespace-nowrap shrink-0"
                          >
                            <Clock className="w-4 h-4" /> Revisión
                          </button>
                          <button
                            onClick={() =>
                              handleNotifyStatus(a, AppointmentStatus.CONFIRMED)
                            }
                            className="flex-1 lg:flex-none px-3 py-2.5 bg-green-50 text-green-700 rounded-xl hover:bg-green-600 hover:text-white transition-all flex items-center justify-center gap-1.5 text-xs font-semibold whitespace-nowrap shrink-0"
                          >
                            <CheckCircle className="w-4 h-4" /> Confirmar
                          </button>
                          <button
                            onClick={() =>
                              handleNotifyStatus(a, AppointmentStatus.COMPLETED)
                            }
                            className="flex-1 lg:flex-none px-3 py-2.5 bg-blue-50 text-blue-700 rounded-xl hover:bg-blue-600 hover:text-white transition-all flex items-center justify-center gap-1.5 text-xs font-semibold whitespace-nowrap shrink-0"
                          >
                            <Sparkles className="w-4 h-4" /> Finalizar
                          </button>
                          <button
                            onClick={() =>
                              handleNotifyStatus(a, AppointmentStatus.CANCELLED)
                            }
                            className="flex-1 lg:flex-none px-3 py-2.5 bg-red-50 text-red-700 rounded-xl hover:bg-red-600 hover:text-white transition-all flex items-center justify-center gap-1.5 text-xs font-semibold whitespace-nowrap shrink-0"
                          >
                            <X className="w-4 h-4" /> Cancelar
                          </button>
                          {a.phone && (
                            <a
                              href={generateWhatsAppReminderLink(a)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-3.5 py-2.5 bg-gold-500 text-white rounded-xl hover:bg-gold-600 transition-all flex items-center justify-center gap-1.5 text-xs font-semibold whitespace-nowrap shrink-0 shadow-sm"
                              title={`Enviar recordatorio a ${a.clientName} (${a.phone})`}
                            >
                              <Bell className="w-4 h-4" /> Enviar recordatorio vía WhatsApp
                            </a>
                          )}
                          {a.phone && onSendPushReminder && (
                            <button
                              type="button"
                              onClick={() => onSendPushReminder(a)}
                              className="px-3 py-2.5 bg-brand-900 text-white rounded-xl hover:bg-black transition-all flex items-center justify-center gap-1.5 text-xs font-semibold whitespace-nowrap shrink-0"
                              title={`Enviar alerta push Supabase a ${a.clientName}`}
                            >
                              <Send className="w-3.5 h-3.5 text-gold-400" /> Push Cita Próxima
                            </button>
                          )}
                        </>
                      )}
                      <a
                        href={generateWhatsAppLink(a, false, a.status, settings.businessPhone)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3 py-2.5 bg-[#25D366]/15 text-[#128C7E] rounded-xl hover:bg-[#25D366] hover:text-white transition-all flex items-center justify-center gap-1.5 text-xs font-semibold whitespace-nowrap shrink-0"
                        title="Notificar estado por WhatsApp"
                      >
                        <MessageCircle className="w-4 h-4" /> WhatsApp
                      </a>
                      <button
                        onClick={() => onDelete(a.id)}
                        className="p-2.5 bg-red-50 text-red-500 rounded-xl hover:bg-red-500 hover:text-white transition-all shrink-0"
                        title="Eliminar Permanentemente"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB: PAGOS ALMACENADOS EN SUPABASE */}
        {activeTab === 'payments' && (
          <div className="space-y-6 animate-in slide-in-from-bottom-5">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="bg-white p-6 rounded-[2rem] border border-brand-200 shadow-sm">
                <p className="text-[10px] font-black uppercase tracking-widest text-brand-400">
                  Total Cobrado (Confirmado)
                </p>
                <p className="text-3xl font-mono font-black text-green-600 mt-2">
                  {formatCurrency(paymentSummary.collected)}
                </p>
              </div>
              <div className="bg-white p-6 rounded-[2rem] border border-brand-200 shadow-sm">
                <p className="text-[10px] font-black uppercase tracking-widest text-brand-400">
                  Por Cobrar / En Revisión
                </p>
                <p className="text-3xl font-mono font-black text-amber-600 mt-2">
                  {formatCurrency(paymentSummary.pending)}
                </p>
              </div>
              <div className="bg-brand-900 text-white p-6 rounded-[2rem] shadow-sm">
                <p className="text-[10px] font-black uppercase tracking-widest text-gold-400">
                  Transacciones en BD
                </p>
                <p className="text-3xl font-mono font-black mt-2">{paymentSummary.count}</p>
              </div>
            </div>

            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <h3 className="font-serif text-3xl text-brand-900">
                Historial Completo de Pagos
              </h3>
              <div className="flex flex-wrap bg-brand-50 p-1 rounded-xl border border-brand-100 gap-1">
                {(
                  [
                    'all',
                    PaymentStatus.PAID,
                    PaymentStatus.IN_REVIEW,
                    PaymentStatus.PENDING,
                    PaymentStatus.PARTIAL
                  ] as const
                ).map((st) => (
                  <button
                    key={st}
                    onClick={() => setPaymentFilter(st)}
                    className={`px-3 py-2 rounded-lg text-[9px] font-black uppercase tracking-wider transition-all ${
                      paymentFilter === st
                        ? 'bg-brand-900 text-white shadow'
                        : 'text-brand-400 hover:text-brand-900'
                    }`}
                  >
                    {st === 'all' ? 'Todos' : st}
                  </button>
                ))}
              </div>
            </div>

            {filteredPayments.length === 0 ? (
              <div className="bg-white p-16 rounded-[2.5rem] border border-brand-200 text-center text-brand-400">
                <CreditCard className="w-10 h-10 mx-auto mb-3 text-brand-200" />
                <p className="font-serif italic">No hay pagos registrados con este filtro</p>
              </div>
            ) : (
              <div className="space-y-4">
                {filteredPayments.map((pay) => (
                  <div
                    key={pay.id}
                    className="bg-white p-6 rounded-[2rem] border border-brand-200 shadow-md flex flex-col lg:flex-row lg:items-center justify-between gap-5"
                  >
                    <div className="space-y-2 flex-1">
                      <div className="flex flex-wrap items-center gap-3">
                        <span className="font-mono text-[10px] font-black px-2.5 py-1 rounded-lg bg-brand-100 text-brand-900">
                          {pay.id}
                        </span>
                        <h4 className="font-serif text-xl text-brand-900">
                          {pay.clientName}
                        </h4>
                        <span
                          className={`text-[9px] font-black uppercase px-3 py-1 rounded-full ${
                            pay.paymentStatus === PaymentStatus.PAID
                              ? 'bg-green-100 text-green-700'
                              : pay.paymentStatus === PaymentStatus.IN_REVIEW
                              ? 'bg-orange-100 text-orange-700'
                              : pay.paymentStatus === PaymentStatus.PARTIAL
                              ? 'bg-blue-100 text-blue-700'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {pay.paymentStatus}
                        </span>
                      </div>

                      <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-brand-800">
                        <span>
                          <strong>Servicio:</strong> {pay.serviceTitle}
                        </span>
                        <span>
                          <strong>Método:</strong> {pay.paymentMethod} (
                          {pay.bankName || 'Directo'})
                        </span>
                        <span>
                          <strong>Pagador:</strong> {pay.payerName || pay.clientName}
                        </span>
                        {pay.referenceNumber && (
                          <span className="font-mono">
                            <strong>Ref:</strong> {pay.referenceNumber}
                          </span>
                        )}
                        <span>
                          <strong>Tel:</strong> {pay.clientPhone}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
                      <div className="text-left sm:text-right">
                        <p className="text-[9px] font-black uppercase text-brand-400">
                          Pagado / Total
                        </p>
                        <p className="font-mono font-black text-base text-brand-900">
                          {formatCurrency(pay.paidAmount)} /{' '}
                          <span className="text-brand-400">
                            {formatCurrency(pay.totalAmount)}
                          </span>
                        </p>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        {pay.proofUrl && (
                          <button
                            onClick={() => setProofPreviewUrl(pay.proofUrl!)}
                            className="px-3 py-2.5 bg-amber-50 text-amber-800 rounded-xl text-[9px] font-black uppercase flex items-center gap-1.5 hover:bg-amber-100"
                          >
                            <ZoomIn className="w-3.5 h-3.5" /> Comprobante
                          </button>
                        )}
                        <button
                          onClick={() =>
                            onUpdatePayment(pay.id, pay.appointmentId, {
                              paymentStatus: PaymentStatus.PAID,
                              paidAmount: pay.totalAmount
                            })
                          }
                          className="px-3.5 py-2.5 bg-green-600 text-white rounded-xl text-[9px] font-black uppercase hover:bg-green-700 transition-colors"
                        >
                          Marcar Pagado
                        </button>
                        <button
                          onClick={() =>
                            onUpdatePayment(pay.id, pay.appointmentId, {
                              paymentStatus: PaymentStatus.PARTIAL,
                              paidAmount: Math.round(pay.totalAmount * 0.5)
                            })
                          }
                          className="px-3.5 py-2.5 bg-blue-50 text-blue-700 rounded-xl text-[9px] font-black uppercase hover:bg-blue-100 transition-colors"
                        >
                          Seña 50%
                        </button>
                        {onDeletePayment &&
                          (confirmDeletePaymentId === pay.id ? (
                            <button
                              type="button"
                              onClick={async () => {
                                await onDeletePayment(pay.id);
                                setConfirmDeletePaymentId(null);
                              }}
                              className="px-3 py-2.5 bg-red-600 text-white rounded-xl text-[9px] font-black uppercase"
                            >
                              Confirmar
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeletePaymentId(pay.id)}
                              className="p-2.5 bg-red-50 text-red-600 rounded-xl hover:bg-red-600 hover:text-white transition-colors"
                              title="Eliminar pago de prueba"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          ))}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB: CLIENTAS Y FICHAS */}
        {activeTab === 'clients' && (
          <div className="space-y-6 animate-in slide-in-from-bottom-5">
            <div className="bg-white p-6 rounded-[2rem] border border-brand-200 shadow-md flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <h3 className="font-serif text-2xl text-brand-900">
                  Fichas de Clientas
                </h3>
                <p className="text-xs text-brand-400 mt-1">
                  Preferencias de forma, historial de visitas y notas técnicas guardadas en
                  Supabase.
                </p>
              </div>
              <div className="flex flex-col sm:flex-row gap-3 w-full md:w-auto">
                <div className="relative flex-1 sm:w-64">
                  <Search className="w-4 h-4 text-brand-300 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={clientSearch}
                    onChange={(e) => setClientSearch(e.target.value)}
                    placeholder="Buscar por nombre o tel..."
                    className="w-full bg-brand-50 border border-brand-200 pl-10 pr-4 py-3 rounded-xl text-xs font-semibold outline-none focus:border-brand-900"
                  />
                </div>
                <button
                  onClick={() =>
                    setEditingClient({
                      fullName: '',
                      phone: '',
                      email: '',
                      nailShape: 'Almendra',
                      preferredPayment: PaymentMethod.TRANSFER,
                      totalVisits: 0,
                      totalSpent: 0
                    })
                  }
                  className="flex items-center justify-center gap-2 px-5 py-3 bg-brand-900 text-white rounded-xl text-[10px] font-black uppercase tracking-widest hover:bg-black transition-all shadow-lg"
                >
                  <Plus className="w-4 h-4" /> Nueva Ficha
                </button>
              </div>
            </div>

            {filteredClients.length === 0 ? (
              <div className="bg-white p-16 rounded-[2.5rem] border border-brand-200 text-center text-brand-400">
                <Users className="w-10 h-10 mx-auto mb-3 text-brand-200" />
                <p className="font-serif italic">
                  {clientSearch
                    ? 'No hay clientas que coincidan con tu búsqueda'
                    : 'Aún no hay fichas registradas'}
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {filteredClients.map((client) => {
                  const favSrvTitle =
                    (client.preferredService && catalog[client.preferredService]?.title) ||
                    client.preferredService ||
                    'Sin preferencia';
                  const waDigits = client.phone.replace(/\D/g, '');
                  const clientApts = appointments.filter((a) =>
                    phonesMatch(a.phone, client.phone)
                  );
                  const loyalty = computeClientLoyaltySummary(client, clientApts, catalog);
                  return (
                    <div
                      key={client.id}
                      className="bg-white p-6 rounded-[2rem] border border-brand-200 shadow-sm space-y-4 flex flex-col justify-between"
                    >
                      <div className="space-y-3">
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <h4 className="font-serif text-2xl text-brand-900">
                              {client.fullName}
                            </h4>
                            <p className="text-xs font-mono text-brand-400 mt-0.5 flex items-center gap-1.5">
                              <Phone className="w-3.5 h-3.5 text-gold-600" /> {client.phone}
                            </p>
                          </div>
                          <div className="flex flex-col items-end gap-1">
                            <span className="font-mono text-xs font-bold px-3 py-1 rounded-full bg-brand-50 text-brand-800 border border-brand-200">
                              {clientApts.length} cita(s)
                            </span>
                            <span className="font-mono tabular-nums text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-gold-50 text-gold-700 border border-gold-200 flex items-center gap-1">
                              <Award className="w-3 h-3" /> {loyalty.availablePoints}/
                              {LOYALTY_FIRST_REDEMPTION_POINTS} pts
                            </span>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2.5 text-xs bg-brand-50 p-3.5 rounded-2xl">
                          <div>
                            <span className="text-[10px] font-bold uppercase text-brand-400 block">
                              Forma Favorita
                            </span>
                            <span className="font-bold text-brand-900">
                              {client.nailShape || 'Sin definir'}
                            </span>
                          </div>
                          <div>
                            <span className="text-[10px] font-bold uppercase text-brand-400 block">
                              Total Invertido
                            </span>
                            <span className="font-mono tabular-nums font-bold text-brand-900">
                              {formatCurrency(client.totalSpent || 0)}
                            </span>
                          </div>
                          <div>
                            <span className="text-[10px] font-bold uppercase text-brand-400 block">
                              Servicio Base
                            </span>
                            <span className="font-semibold text-brand-800 truncate block">
                              {favSrvTitle}
                            </span>
                          </div>
                          <div>
                            <span className="text-[10px] font-bold uppercase text-brand-400 block">
                              Fidelidad Diva
                            </span>
                            <span className="font-mono tabular-nums font-semibold text-brand-900">
                              {loyalty.availablePoints} pts · {loyalty.totalRedeemedCycles}{' '}
                              {loyalty.totalRedeemedCycles === 1 ? 'canje' : 'canjes'}
                            </span>
                          </div>
                        </div>

                        {client.allergiesNotes && (
                          <p className="text-xs text-brand-800 bg-amber-50/70 border border-amber-200 px-3.5 py-2.5 rounded-xl italic">
                            Nota técnica: "{client.allergiesNotes}"
                          </p>
                        )}

                        {/* INTERRUPTOR DE CANJE COMPLETADO EN FICHA */}
                        <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-2xl bg-brand-50 border border-brand-200">
                          <div className="min-w-0">
                            <span className="text-xs font-bold text-brand-900 block">
                              Canje completado
                            </span>
                            <span className="text-[11px] text-brand-400 font-mono tabular-nums block truncate">
                              {loyalty.lastRedemptionAt
                                ? `Fecha del canje: ${new Date(
                                    loyalty.lastRedemptionAt
                                  ).toLocaleDateString('es-ES', {
                                    day: '2-digit',
                                    month: '2-digit',
                                    year: 'numeric'
                                  })}`
                                : loyalty.availablePoints > 0
                                ? `Descuenta hasta ${Math.min(
                                    loyalty.availablePoints,
                                    LOYALTY_FIRST_REDEMPTION_POINTS
                                  )} pts al activar`
                                : 'Sin canjes registrados'}
                            </span>
                          </div>
                          <button
                            type="button"
                            role="switch"
                            aria-checked={loyalty.canjeCompletadoActive}
                            aria-label={`Canje completado para ${client.fullName}`}
                            onClick={async () => {
                              const nextActivate = !loyalty.canjeCompletadoActive;
                              const { updatedClient, deductedPoints, redemptionDateStr } =
                                adminToggleCanjeCompletado(
                                  client,
                                  clientApts,
                                  nextActivate,
                                  catalog
                                );
                              if (onAdminLoyaltyUpdate) {
                                await onAdminLoyaltyUpdate(
                                  updatedClient,
                                  nextActivate
                                    ? `Canje completado (${redemptionDateStr}): se descontaron ${deductedPoints} pts de tu total.`
                                    : undefined
                                );
                              } else if (onSaveClient) {
                                await onSaveClient(updatedClient);
                              }
                            }}
                            className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors focus:outline-none focus:ring-2 focus:ring-brand-900/30 ${
                              loyalty.canjeCompletadoActive ? 'bg-green-600' : 'bg-brand-200'
                            }`}
                          >
                            <span
                              className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition-transform ${
                                loyalty.canjeCompletadoActive
                                  ? 'translate-x-5'
                                  : 'translate-x-0.5'
                              }`}
                            />
                          </button>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-2 pt-2 border-t border-brand-100">
                        <button
                          type="button"
                          onClick={() => setEditingClient(client)}
                          className="flex-1 py-2.5 px-3 bg-brand-900 text-white rounded-xl text-[10px] font-black uppercase tracking-wider hover:bg-black transition-colors flex items-center justify-center gap-1.5"
                        >
                          <Edit2 className="w-3.5 h-3.5" /> Editar Ficha
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedLoyaltyClientId(client.id);
                            setActiveTab('loyalty');
                          }}
                          className="py-2.5 px-3 bg-gold-500 text-brand-900 rounded-xl text-[10px] font-black uppercase tracking-wider hover:bg-gold-400 transition-colors flex items-center justify-center gap-1.5"
                        >
                          <Award className="w-3.5 h-3.5" /> Puntos
                        </button>
                        {onClearTestAppointments &&
                          clientApts.length > 0 &&
                          (confirmClearTestAptsClientId === client.id ? (
                            <div className="w-full flex items-center gap-2 bg-amber-50 border border-amber-300 p-2.5 rounded-xl">
                              <span className="text-[11px] text-amber-950 font-medium flex-1">
                                ¿Limpiar solo las {clientApts.length} cita(s)? Perfil y puntos quedan intactos.
                              </span>
                              <button
                                type="button"
                                onClick={async () => {
                                  const preserved = freezeClientLoyaltySnapshot(
                                    client,
                                    clientApts,
                                    catalog
                                  );
                                  await onClearTestAppointments(
                                    client.id,
                                    client.phone,
                                    preserved
                                  );
                                  setConfirmClearTestAptsClientId(null);
                                }}
                                className="px-3 py-1.5 bg-red-600 text-white rounded-lg text-[10px] font-black uppercase"
                              >
                                Confirmar
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmClearTestAptsClientId(null)}
                                className="px-2.5 py-1.5 bg-white border border-brand-200 text-brand-800 rounded-lg text-[10px] font-bold"
                              >
                                No
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmClearTestAptsClientId(client.id)}
                              className="py-2.5 px-3 bg-amber-50 border border-amber-200 text-amber-900 rounded-xl text-[10px] font-black uppercase tracking-wider hover:bg-amber-100 transition-colors flex items-center justify-center gap-1.5"
                              title="Eliminar solo citas de prueba conservando perfil y puntos"
                            >
                              <Trash2 className="w-3.5 h-3.5" /> Limpiar Historial de Pruebas
                            </button>
                          ))}
                        <button
                          type="button"
                          onClick={() => {
                            setInspectingClientHistory(client);
                            setConfirmClearClientHistoryId(null);
                            setConfirmClearTestAptsClientId(null);
                            setConfirmDeleteClientProfileId(null);
                            setConfirmDeleteAptId(null);
                          }}
                          className="py-2.5 px-3 bg-red-50 text-red-700 rounded-xl text-[10px] font-black uppercase tracking-wider hover:bg-red-100 transition-colors flex items-center justify-center gap-1.5"
                          title="Ver y borrar historial de pruebas o ficha"
                        >
                          <History className="w-3.5 h-3.5" /> Historial / Borrar
                        </button>
                        {waDigits && (
                          <a
                            href={`https://api.whatsapp.com/send?phone=${waDigits}`}
                            target="_blank"
                            rel="noreferrer"
                            className="py-2.5 px-3.5 bg-[#25D366] text-white rounded-xl text-[10px] font-black uppercase tracking-wider flex items-center justify-center gap-1.5"
                          >
                            <MessageCircle className="w-3.5 h-3.5" /> WhatsApp
                          </a>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB: FIDELIDAD Y CANJES (EDICIÓN EXCLUSIVA ADMIN) */}
        {activeTab === 'loyalty' && (() => {
          const saveLoyaltyDraft = async (updated: ClientProfile, canjeLabel?: string) => {
            if (onAdminLoyaltyUpdate) {
              await onAdminLoyaltyUpdate(updated, canjeLabel);
            } else if (onSaveClient) {
              await onSaveClient(updated);
            }
          };

          const q = loyaltySearch.trim().toLowerCase();
          const loyaltyClients = clients.filter((c) => {
            if (selectedLoyaltyClientId && c.id !== selectedLoyaltyClientId) return false;
            if (!q) return true;
            return (
              c.fullName.toLowerCase().includes(q) ||
              c.phone.toLowerCase().includes(q)
            );
          });

          return (
            <div className="space-y-6 animate-in slide-in-from-bottom-5">
              <div className="bg-white p-6 rounded-[2rem] border border-brand-200 shadow-md flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-[0.2em] text-gold-600">
                    Control Exclusivo de Administrador
                  </span>
                  <h3 className="font-serif text-2xl text-brand-900 mt-0.5">
                    Fidelidad, Estado Canjeado y Reinicio de Cuentas
                  </h3>
                  <p className="text-xs text-brand-400 mt-1">
                    La clienta solo puede consultar sus puntos. Desde aquí editas puntos, colocas{' '}
                    <strong>CANJEADO</strong> al alcanzar el 1er canje ({LOYALTY_FIRST_REDEMPTION_POINTS} pts) y reinicias la cuenta por servicio o por clienta.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2.5 w-full lg:w-auto">
                  {selectedLoyaltyClientId && (
                    <button
                      type="button"
                      onClick={() => setSelectedLoyaltyClientId(null)}
                      className="px-4 py-2.5 bg-brand-50 border border-brand-200 text-brand-900 rounded-xl text-xs font-semibold hover:bg-brand-100"
                    >
                      Ver Todas las Clientas
                    </button>
                  )}
                  <div className="relative flex-1 sm:w-64">
                    <Search className="w-4 h-4 text-brand-300 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={loyaltySearch}
                      onChange={(e) => {
                        setLoyaltySearch(e.target.value);
                        if (selectedLoyaltyClientId) setSelectedLoyaltyClientId(null);
                      }}
                      placeholder="Buscar clienta o WhatsApp..."
                      className="w-full bg-brand-50 border border-brand-200 pl-10 pr-4 py-3 rounded-xl text-xs font-semibold outline-none focus:border-brand-900"
                    />
                  </div>
                </div>
              </div>

              {loyaltyClients.length === 0 ? (
                <div className="bg-white p-16 rounded-[2.5rem] border border-brand-200 text-center text-brand-400">
                  <Award className="w-10 h-10 mx-auto mb-3 text-brand-200" />
                  <p className="font-serif italic">
                    No hay clientas registradas con ese criterio.
                  </p>
                </div>
              ) : (
                <div className="space-y-5">
                  {loyaltyClients.map((client) => {
                    const clientApts = appointments.filter((a) =>
                      phonesMatch(a.phone, client.phone)
                    );
                    const summary = computeClientLoyaltySummary(client, clientApts, catalog);
                    const globalDraft =
                      globalPointEdits[client.id] ?? String(summary.availablePoints);
                    const chosenNewServiceId =
                      newServiceKeyMap[client.id] || sortedServices[0]?.id || '';

                    return (
                      <div
                        key={client.id}
                        className="bg-white p-6 md:p-7 rounded-[2rem] border border-brand-200 shadow-sm space-y-5"
                      >
                        {/* Cabecera de Clienta + Cuenta Global */}
                        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 border-b border-brand-100 pb-5">
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2.5">
                              <h4 className="font-serif text-2xl text-brand-900">
                                {client.fullName}
                              </h4>
                              <span
                                className={`text-[11px] font-bold px-3 py-0.5 rounded-full ${
                                  summary.firstRedemptionReady
                                    ? 'bg-green-100 text-green-800'
                                    : summary.totalRedeemedCycles > 0 &&
                                      summary.availablePoints === 0
                                    ? 'bg-brand-900 text-gold-400'
                                    : 'bg-brand-50 text-brand-800 border border-brand-200'
                                }`}
                              >
                                {summary.firstRedemptionReady
                                  ? 'Meta 1er Canje Cumplida'
                                  : summary.totalRedeemedCycles > 0 &&
                                    summary.availablePoints === 0
                                  ? 'CANJEADO · Cuenta en 0'
                                  : `Nivel ${summary.tier}`}
                              </span>
                            </div>
                            <p className="text-xs font-mono text-brand-400">
                              {client.phone} · Puntos en ciclo:{' '}
                              <strong className="text-brand-900">
                                {summary.availablePoints}/{LOYALTY_FIRST_REDEMPTION_POINTS} pts
                              </strong>{' '}
                              · Canjes completados: <strong>{summary.totalRedeemedCycles}</strong>
                            </p>
                          </div>

                          {/* Controles Globales de Clienta (Solo Admin) */}
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={async () => {
                                const updated = adminAdjustClientGlobalPoints(
                                  client,
                                  clientApts,
                                  Math.max(0, summary.availablePoints - 5),
                                  catalog
                                );
                                await saveLoyaltyDraft(updated);
                              }}
                              className="px-2.5 py-2 bg-brand-50 border border-brand-200 rounded-xl text-xs font-bold text-brand-900 hover:bg-brand-100"
                            >
                              -5
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                const updated = adminAdjustClientGlobalPoints(
                                  client,
                                  clientApts,
                                  summary.availablePoints + 5,
                                  catalog
                                );
                                await saveLoyaltyDraft(updated);
                              }}
                              className="px-2.5 py-2 bg-brand-50 border border-brand-200 rounded-xl text-xs font-bold text-brand-900 hover:bg-brand-100"
                            >
                              +5
                            </button>
                            <input
                              type="number"
                              min={0}
                              value={globalDraft}
                              onChange={(e) =>
                                setGlobalPointEdits((prev) => ({
                                  ...prev,
                                  [client.id]: e.target.value
                                }))
                              }
                              className="w-20 bg-brand-50 border border-brand-200 px-2.5 py-2 rounded-xl text-xs font-mono tabular-nums font-bold text-brand-900 text-center"
                            />
                            <button
                              type="button"
                              onClick={async () => {
                                const num = Math.max(0, Number(globalDraft) || 0);
                                const updated = adminAdjustClientGlobalPoints(
                                  client,
                                  clientApts,
                                  num,
                                  catalog
                                );
                                await saveLoyaltyDraft(updated);
                              }}
                              className="px-3.5 py-2 bg-brand-900 text-white rounded-xl text-xs font-semibold hover:bg-black"
                            >
                              Guardar Total
                            </button>

                            {confirmResetClientId === client.id ? (
                              <button
                                type="button"
                                onClick={async () => {
                                  const updated = adminRedeemAndResetClientAccount(
                                    client,
                                    clientApts,
                                    catalog
                                  );
                                  await saveLoyaltyDraft(
                                    updated,
                                    'Cuenta general marcada CANJEADO y reiniciada a 0 pts'
                                  );
                                  setConfirmResetClientId(null);
                                  setGlobalPointEdits((prev) => ({
                                    ...prev,
                                    [client.id]: '0'
                                  }));
                                }}
                                className="px-3.5 py-2 bg-green-700 text-white rounded-xl text-xs font-bold hover:bg-green-800"
                              >
                                Confirmar Canjeado y Reiniciar a 0
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmResetClientId(client.id)}
                                className="px-3.5 py-2 bg-gold-500 text-brand-900 rounded-xl text-xs font-bold hover:bg-gold-400 flex items-center gap-1.5"
                              >
                                <RotateCcw className="w-3.5 h-3.5" /> Marcar Canjeado y Reiniciar Cuenta
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Desglose por Servicio (Editable + Canjeado/Reinicio individual por servicio) */}
                        <div className="space-y-3">
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <p className="text-xs font-bold uppercase tracking-wider text-brand-400">
                              Cuentas por Servicio ({summary.serviceBreakdown.length})
                            </p>
                            {sortedServices.length > 0 && (
                              <div className="flex items-center gap-2">
                                <select
                                  value={chosenNewServiceId}
                                  onChange={(e) =>
                                    setNewServiceKeyMap((prev) => ({
                                      ...prev,
                                      [client.id]: e.target.value
                                    }))
                                  }
                                  className="bg-brand-50 border border-brand-200 rounded-xl px-3 py-1.5 text-xs font-semibold text-brand-900"
                                >
                                  {sortedServices.map((srv) => (
                                    <option key={srv.id} value={srv.id}>
                                      {srv.title}
                                    </option>
                                  ))}
                                </select>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    const srv = catalog[chosenNewServiceId];
                                    if (!srv) return;
                                    const existingRow = summary.serviceBreakdown.find(
                                      (r) => r.serviceKey === srv.id
                                    );
                                    const updated = adminAdjustServicePoints(
                                      client,
                                      clientApts,
                                      srv.id,
                                      srv.title,
                                      (existingRow?.currentPoints || 0) + 10,
                                      catalog
                                    );
                                    await saveLoyaltyDraft(updated);
                                  }}
                                  className="px-3 py-1.5 bg-brand-50 border border-brand-200 text-brand-900 rounded-xl text-xs font-semibold hover:bg-brand-100 whitespace-nowrap"
                                >
                                  +10 pts a servicio
                                </button>
                              </div>
                            )}
                          </div>

                          {summary.serviceBreakdown.length === 0 ? (
                            <p className="text-xs text-brand-400 italic bg-brand-50 p-4 rounded-2xl">
                              Esta clienta aún no tiene servicios contabilizados. Usa "+10 pts a servicio" arriba o finaliza una cita en Agenda.
                            </p>
                          ) : (
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                              {summary.serviceBreakdown.map((svc) => {
                                const editKey = `${client.id}::${svc.serviceKey}`;
                                const svcDraft =
                                  servicePointEdits[editKey] ?? String(svc.currentPoints);

                                return (
                                  <div
                                    key={svc.serviceKey}
                                    className={`p-4 rounded-2xl border space-y-3 ${
                                      svc.status === 'CANJEADO'
                                        ? 'bg-green-50/70 border-green-300'
                                        : svc.status === 'LISTO_CANJE'
                                        ? 'bg-amber-50/70 border-gold-400'
                                        : 'bg-brand-50 border-brand-200'
                                    }`}
                                  >
                                    <div className="flex items-start justify-between gap-2">
                                      <div className="min-w-0">
                                        <p className="font-serif text-lg text-brand-900 truncate">
                                          {svc.serviceTitle}
                                        </p>
                                        <p className="text-[11px] font-mono tabular-nums text-brand-400">
                                          {svc.currentPoints}/{LOYALTY_FIRST_REDEMPTION_POINTS} pts ·{' '}
                                          {svc.redeemedCycles} canje(s) realizados
                                        </p>
                                      </div>
                                      <span
                                        className={`text-[10px] font-bold px-2.5 py-1 rounded-full shrink-0 ${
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
                                          ? 'Listo 1er Canje'
                                          : 'Acumulando'}
                                      </span>
                                    </div>

                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <button
                                        type="button"
                                        onClick={async () => {
                                          const updated = adminAdjustServicePoints(
                                            client,
                                            clientApts,
                                            svc.serviceKey,
                                            svc.serviceTitle,
                                            Math.max(0, svc.currentPoints - 5),
                                            catalog
                                          );
                                          await saveLoyaltyDraft(updated);
                                        }}
                                        className="px-2 py-1.5 bg-white border border-brand-200 rounded-lg text-xs font-bold text-brand-900"
                                      >
                                        -5
                                      </button>
                                      <button
                                        type="button"
                                        onClick={async () => {
                                          const updated = adminAdjustServicePoints(
                                            client,
                                            clientApts,
                                            svc.serviceKey,
                                            svc.serviceTitle,
                                            svc.currentPoints + 5,
                                            catalog
                                          );
                                          await saveLoyaltyDraft(updated);
                                        }}
                                        className="px-2 py-1.5 bg-white border border-brand-200 rounded-lg text-xs font-bold text-brand-900"
                                      >
                                        +5
                                      </button>
                                      <input
                                        type="number"
                                        min={0}
                                        value={svcDraft}
                                        onChange={(e) =>
                                          setServicePointEdits((prev) => ({
                                            ...prev,
                                            [editKey]: e.target.value
                                          }))
                                        }
                                        className="w-16 bg-white border border-brand-200 px-2 py-1.5 rounded-lg text-xs font-mono tabular-nums font-bold text-center"
                                      />
                                      <button
                                        type="button"
                                        onClick={async () => {
                                          const num = Math.max(0, Number(svcDraft) || 0);
                                          const updated = adminAdjustServicePoints(
                                            client,
                                            clientApts,
                                            svc.serviceKey,
                                            svc.serviceTitle,
                                            num,
                                            catalog
                                          );
                                          await saveLoyaltyDraft(updated);
                                        }}
                                        className="px-2.5 py-1.5 bg-brand-900 text-white rounded-lg text-[11px] font-semibold"
                                      >
                                        Guardar
                                      </button>

                                      {confirmResetServiceKey === editKey ? (
                                        <button
                                          type="button"
                                          onClick={async () => {
                                            const updated = adminRedeemAndResetService(
                                              client,
                                              clientApts,
                                              svc.serviceKey,
                                              svc.serviceTitle,
                                              catalog
                                            );
                                            await saveLoyaltyDraft(
                                              updated,
                                              `${svc.serviceTitle}: CANJEADO y cuenta reiniciada a 0 pts`
                                            );
                                            setConfirmResetServiceKey(null);
                                            setServicePointEdits((prev) => ({
                                              ...prev,
                                              [editKey]: '0'
                                            }));
                                          }}
                                          className="px-3 py-1.5 bg-green-700 text-white rounded-lg text-[11px] font-bold ml-auto"
                                        >
                                          Confirmar Canjeado
                                        </button>
                                      ) : (
                                        <button
                                          type="button"
                                          onClick={() => setConfirmResetServiceKey(editKey)}
                                          className="px-3 py-1.5 bg-gold-500 text-brand-900 rounded-lg text-[11px] font-bold hover:bg-gold-400 ml-auto flex items-center gap-1"
                                        >
                                          <CheckCircle className="w-3 h-3" /> Canjeado y Reiniciar
                                        </button>
                                      )}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })()}

        {/* TAB: INVENTARIO DE INSUMOS */}
        {activeTab === 'inventory' && (
          <div className="space-y-6 animate-in slide-in-from-bottom-5">
            {/* Resumen de Stock */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="bg-white p-6 rounded-3xl border border-brand-200">
                <p className="text-xs font-semibold text-brand-400">Total de Insumos</p>
                <p className="text-3xl font-mono tabular-nums font-bold text-brand-900 mt-2">
                  {inventory.length}
                </p>
              </div>
              <div className="bg-white p-6 rounded-3xl border border-brand-200">
                <p className="text-xs font-semibold text-brand-400">Stock Bajo / Reponer</p>
                <p
                  className={`text-3xl font-mono tabular-nums font-bold mt-2 ${
                    lowStockItems.length > 0 ? 'text-amber-700' : 'text-green-700'
                  }`}
                >
                  {lowStockItems.length}
                </p>
              </div>
              <div className="bg-brand-900 text-white p-6 rounded-3xl">
                <p className="text-xs font-semibold text-gold-400">Sin Stock (Agotados)</p>
                <p
                  className={`text-3xl font-mono tabular-nums font-bold mt-2 ${
                    outOfStockCount > 0 ? 'text-red-300' : 'text-white'
                  }`}
                >
                  {outOfStockCount}
                </p>
              </div>
            </div>

            {/* Controles y Filtros */}
            <div className="bg-white p-5 md:p-6 rounded-3xl border border-brand-200 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="relative flex-1 max-w-md">
                <Search className="w-4 h-4 text-brand-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Buscar insumo, categoría, servicio o proveedor..."
                  value={inventorySearch}
                  onChange={(e) => setInventorySearch(e.target.value)}
                  className="w-full pl-10 pr-4 py-2.5 bg-brand-50 border border-brand-200 rounded-xl text-xs font-medium outline-none focus:border-brand-900"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="flex bg-brand-50 p-1 rounded-xl border border-brand-200">
                  {([
                    { id: 'all', label: 'Todos' },
                    { id: 'low', label: `Stock Bajo (${lowStockItems.length})` },
                    { id: 'ok', label: 'Óptimo' }
                  ] as const).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setInventoryFilter(f.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                        inventoryFilter === f.id
                          ? 'bg-brand-900 text-white'
                          : 'text-brand-800 hover:text-brand-900'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                {onRestoreDefaultInventory && (
                  <button
                    type="button"
                    onClick={onRestoreDefaultInventory}
                    className="flex items-center gap-1.5 px-3.5 py-2.5 bg-brand-50 border border-brand-200 text-brand-900 rounded-xl text-xs font-semibold hover:bg-brand-100 transition-colors whitespace-nowrap shrink-0"
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> Restaurar Base
                  </button>
                )}

                <button
                  type="button"
                  onClick={() =>
                    setEditingInventory({
                      id: `INV-${generateId()}`,
                      name: '',
                      category: INVENTORY_CATEGORIES[0],
                      serviceType: sortedServices[0]?.title || '',
                      currentStock: 5,
                      minStock: 2,
                      unit: 'unidades',
                      supplier: '',
                      notes: ''
                    })
                  }
                  className="flex items-center gap-1.5 px-4 py-2.5 bg-brand-900 text-white rounded-xl text-xs font-semibold hover:bg-black transition-colors whitespace-nowrap shrink-0"
                >
                  <Plus className="w-4 h-4 text-gold-400" /> Nuevo Insumo
                </button>
              </div>
            </div>

            {/* Lista de Insumos */}
            {filteredInventory.length === 0 ? (
              <div className="bg-white p-16 rounded-3xl border border-brand-200 text-center space-y-2">
                <Package className="w-10 h-10 text-brand-300 mx-auto" />
                <p className="font-serif text-xl text-brand-900">
                  No hay insumos que coincidan con el filtro
                </p>
                <p className="text-xs text-brand-400">
                  Agrega un nuevo insumo o cambia los filtros para ver todo el inventario.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {filteredInventory.map((item) => {
                  const isOut = item.currentStock <= 0;
                  const isLow = item.currentStock <= item.minStock;
                  return (
                    <div
                      key={item.id}
                      className={`p-6 rounded-3xl border flex flex-col justify-between gap-4 transition-colors ${
                        isOut
                          ? 'bg-red-50/40 border-red-300'
                          : isLow
                          ? 'bg-amber-50/40 border-amber-300'
                          : 'bg-white border-brand-200'
                      }`}
                    >
                      <div className="space-y-3">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-[11px] font-semibold text-gold-600">
                              {item.category}
                              {item.serviceType ? ` · ${item.serviceType}` : ''}
                            </p>
                            <h4 className="font-serif text-xl text-brand-900 mt-0.5 leading-snug">
                              {item.name}
                            </h4>
                          </div>
                          <span
                            className={`text-[11px] font-semibold whitespace-nowrap shrink-0 ${
                              isOut
                                ? 'text-red-700'
                                : isLow
                                ? 'text-amber-800'
                                : 'text-green-700'
                            }`}
                          >
                            {isOut ? 'Agotado' : isLow ? 'Stock bajo' : 'Stock óptimo'}
                          </span>
                        </div>

                        <div className="flex items-baseline justify-between pt-2 border-t border-brand-100">
                          <div>
                            <p className="text-[11px] text-brand-400">Disponible</p>
                            <p
                              className={`text-2xl font-mono tabular-nums font-bold ${
                                isOut
                                  ? 'text-red-700'
                                  : isLow
                                  ? 'text-amber-800'
                                  : 'text-brand-900'
                              }`}
                            >
                              {item.currentStock}{' '}
                              <span className="text-xs font-sans font-medium text-brand-400">
                                {item.unit}
                              </span>
                            </p>
                          </div>
                          <div className="text-right">
                            <p className="text-[11px] text-brand-400">Alerta mínimo</p>
                            <p className="text-sm font-mono tabular-nums font-semibold text-brand-800">
                              {item.minStock} {item.unit}
                            </p>
                          </div>
                        </div>

                        {(item.supplier || item.notes) && (
                          <div className="text-xs text-brand-800 space-y-1 bg-brand-50/70 px-3 py-2.5 rounded-2xl">
                            {item.supplier && (
                              <p className="truncate">
                                <span className="text-brand-400">Proveedor:</span> {item.supplier}
                              </p>
                            )}
                            {item.notes && <p className="italic text-brand-800">{item.notes}</p>}
                          </div>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-brand-100">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleQuickAdjustStock(item, -1)}
                            disabled={item.currentStock <= 0}
                            className="p-2 bg-brand-50 border border-brand-200 rounded-lg text-brand-900 hover:bg-brand-100 disabled:opacity-40"
                            title="Descontar 1 unidad"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleQuickAdjustStock(item, 1)}
                            className="p-2 bg-brand-50 border border-brand-200 rounded-lg text-brand-900 hover:bg-brand-100"
                            title="Sumar 1 unidad"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleQuickAdjustStock(item, 5)}
                            className="px-2.5 py-1.5 bg-brand-900 text-white rounded-lg text-xs font-semibold hover:bg-black whitespace-nowrap"
                            title="Reponer 5 unidades"
                          >
                            +5
                          </button>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setEditingInventory(item)}
                            className="px-3 py-1.5 bg-brand-50 border border-brand-200 text-brand-900 rounded-lg text-xs font-semibold hover:bg-brand-100 flex items-center gap-1"
                          >
                            <Edit2 className="w-3.5 h-3.5" /> Editar
                          </button>
                          {onDeleteInventoryItem &&
                            (confirmDeleteInventoryId === item.id ? (
                              <button
                                type="button"
                                onClick={async () => {
                                  await onDeleteInventoryItem(item.id);
                                  setConfirmDeleteInventoryId(null);
                                }}
                                className="px-2.5 py-1.5 bg-red-600 text-white rounded-lg text-xs font-semibold"
                              >
                                Confirmar
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteInventoryId(item.id)}
                                className="p-2 bg-red-50 text-red-600 rounded-lg hover:bg-red-600 hover:text-white transition-colors"
                                title="Eliminar insumo"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            ))}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB: EGRESOS */}
        {activeTab === 'expenses' && (
          <div className="space-y-6 animate-in slide-in-from-bottom-5">
            <div className="flex justify-between items-center bg-white p-6 rounded-[2rem] border border-brand-200 shadow-md">
              <h3 className="font-serif text-2xl text-brand-900">Egresos</h3>
              <button
                onClick={() =>
                  setEditingExpense({
                    id: generateId(),
                    date: new Date().toISOString().split('T')[0],
                    category: 'Insumos',
                    amount: 0,
                    description: ''
                  })
                }
                className="flex items-center gap-2 px-6 py-4 bg-brand-900 text-white rounded-xl text-[10px] font-black uppercase tracking-widest shadow-xl"
              >
                <Plus className="w-4 h-4" /> Registrar Gasto
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {expenses.length === 0 ? (
                <p className="col-span-3 text-center py-20 text-brand-300">
                  No hay gastos registrados
                </p>
              ) : (
                expenses
                  .slice()
                  .reverse()
                  .map((e) => (
                    <div
                      key={e.id}
                      className="bg-white p-6 rounded-[2.5rem] border border-brand-200 shadow-sm"
                    >
                      <div className="flex justify-between items-start mb-4">
                        <div className="p-3 bg-brand-50 rounded-xl text-red-600 font-mono font-black text-lg">
                          {formatCurrency(e.amount)}
                        </div>
                        <button
                          onClick={() => onDeleteExpense(e.id)}
                          className="text-brand-200 hover:text-red-500 transition-colors"
                        >
                          <Trash2 className="w-5 h-5" />
                        </button>
                      </div>
                      <h4 className="font-serif text-xl text-brand-900 mb-2">
                        {e.description}
                      </h4>
                      <p className="text-[9px] font-black uppercase text-brand-400">
                        {e.category} | {e.date}
                      </p>
                    </div>
                  ))
              )}
            </div>
          </div>
        )}

        {/* TAB: SERVICIOS Y FOTOS EDITABLES */}
        {activeTab === 'services' && (
          <div className="space-y-8 animate-in slide-in-from-bottom-5">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white p-6 rounded-[2rem] border border-brand-200 shadow-md">
              <div>
                <h3 className="font-serif text-2xl text-brand-900">
                  Catálogo Editable y Fotos Reales
                </h3>
                <p className="text-xs text-brand-400 mt-1">
                  Edita precios, descripciones, duración, visibilidad o sube nuevas fotos
                  directamente desde tu dispositivo.
                </p>
              </div>
              <div className="flex flex-wrap gap-2 w-full sm:w-auto">
                <button
                  onClick={onRestoreDefaultCatalog}
                  className="flex items-center gap-2 px-5 py-3.5 bg-brand-50 border border-brand-200 text-brand-900 rounded-xl text-[10px] font-black uppercase tracking-widest hover:bg-brand-100 transition-all"
                >
                  <RotateCcw className="w-4 h-4" /> Restaurar Fotos Base
                </button>
                <button
                  onClick={() =>
                    setEditingService({
                      id: `SRV-${generateId()}`,
                      title: '',
                      price: 0,
                      description: '',
                      image: sortedServices[0]?.image || '',
                      durationMinutes: 90,
                      active: true,
                      sortOrder: sortedServices.length + 1
                    })
                  }
                  className="flex items-center gap-2 px-6 py-3.5 bg-brand-900 text-white rounded-xl text-[10px] font-black uppercase tracking-widest shadow-xl hover:bg-black transition-all"
                >
                  <Plus className="w-4 h-4" /> Nuevo Servicio
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
              {sortedServices.map((s) => (
                <div
                  key={s.id}
                  className={`bg-white rounded-[2.5rem] border border-brand-200 shadow-xl overflow-hidden flex flex-col group h-full hover:border-gold-500 transition-all ${
                    s.active === false ? 'opacity-60' : ''
                  }`}
                >
                  <div className="relative h-52 overflow-hidden bg-brand-100">
                    <img
                      src={s.image}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-110"
                      alt={s.title}
                    />
                    <div className="absolute top-4 left-4 flex gap-2">
                      <span
                        className={`px-3 py-1 rounded-full text-[9px] font-black uppercase tracking-wider shadow ${
                          s.active !== false
                            ? 'bg-green-600 text-white'
                            : 'bg-gray-700 text-white'
                        }`}
                      >
                        {s.active !== false ? 'Visible' : 'Oculto'}
                      </span>
                      <span className="px-3 py-1 rounded-full bg-white/90 text-brand-900 text-[9px] font-black uppercase shadow">
                        {s.durationMinutes || 90} min
                      </span>
                    </div>
                    <div className="absolute top-4 right-4 flex gap-2">
                      <button
                        onClick={() =>
                          onSaveService({ ...s, active: s.active === false })
                        }
                        className="p-2.5 bg-white/90 backdrop-blur-md rounded-full text-brand-900 shadow-xl hover:bg-brand-900 hover:text-white transition-all"
                        title={s.active !== false ? 'Ocultar servicio' : 'Mostrar servicio'}
                      >
                        {s.active !== false ? (
                          <Eye className="w-4 h-4" />
                        ) : (
                          <EyeOff className="w-4 h-4" />
                        )}
                      </button>
                      <button
                        onClick={() => setEditingService(s)}
                        className="p-2.5 bg-white/90 backdrop-blur-md rounded-full text-brand-900 shadow-xl hover:bg-brand-900 hover:text-white transition-all"
                        title="Editar servicio y foto"
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                  <div className="p-6 flex-1 flex flex-col">
                    <div className="flex justify-between items-start gap-2 mb-2">
                      <h4 className="font-serif text-xl text-brand-900">{s.title}</h4>
                      <span className="text-[10px] font-mono text-brand-400">
                        #{s.sortOrder ?? '-'}
                      </span>
                    </div>
                    <p className="text-xs text-brand-800 line-clamp-3 mb-6 opacity-75 leading-relaxed flex-1">
                      {s.description}
                    </p>
                    <div className="flex items-center justify-between pt-4 border-t border-brand-50">
                      <p className="font-mono font-black text-lg text-brand-900">
                        {formatCurrency(s.price)}
                      </p>
                      <button
                        onClick={() => setEditingService(s)}
                        className="text-[10px] font-black uppercase tracking-widest text-gold-600 hover:text-brand-900"
                      >
                        Cambiar Foto / Editar
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB: AJUSTES DEL STUDIO */}
        {activeTab === 'settings' && (
          <div className="max-w-2xl mx-auto space-y-8 animate-in slide-in-from-bottom-5">
            <div className="bg-white p-8 md:p-10 rounded-[2.5rem] border border-brand-200 shadow-xl space-y-8">
              <h3 className="font-serif text-3xl text-brand-900 text-center">
                Configuración del Studio
              </h3>

              <div className="space-y-5 pt-6 border-t border-brand-100">
                <div className="space-y-2">
                  <label className="text-[10px] font-black uppercase text-brand-400 ml-1">
                    Intervalo de Turnos
                  </label>
                  <select
                    className="w-full bg-brand-50 border border-brand-200 p-4 rounded-2xl text-xs font-bold outline-none focus:border-brand-900"
                    value={localSettings.slotInterval}
                    onChange={(e) =>
                      setLocalSettings({
                        ...localSettings,
                        slotInterval: Number(e.target.value) as 60 | 90
                      })
                    }
                  >
                    <option value={60}>60 Minutos</option>
                    <option value={90}>90 Minutos</option>
                  </select>
                </div>

                <div className="space-y-2">
                  <label className="text-[10px] font-black uppercase text-brand-400 ml-1">
                    WhatsApp del Studio (con código de país)
                  </label>
                  <input
                    type="text"
                    className="w-full bg-brand-50 border border-brand-200 p-4 rounded-2xl font-mono text-sm outline-none focus:border-brand-900"
                    value={localSettings.businessPhone || ''}
                    onChange={(e) =>
                      setLocalSettings({ ...localSettings, businessPhone: e.target.value })
                    }
                    placeholder="595992698406"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <label className="text-[10px] font-black uppercase text-brand-400 ml-1">
                      Cuenta Banco Familiar
                    </label>
                    <input
                      type="text"
                      className="w-full bg-brand-50 border border-brand-200 p-4 rounded-2xl font-mono text-sm outline-none focus:border-brand-900"
                      value={localSettings.bankFamiliarAccount || ''}
                      onChange={(e) =>
                        setLocalSettings({
                          ...localSettings,
                          bankFamiliarAccount: e.target.value
                        })
                      }
                      placeholder="815643114"
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-[10px] font-black uppercase text-brand-400 ml-1">
                      Alias / C.I. Ueno Bank
                    </label>
                    <input
                      type="text"
                      className="w-full bg-brand-50 border border-brand-200 p-4 rounded-2xl font-mono text-sm outline-none focus:border-brand-900"
                      value={localSettings.bankUenoAlias || ''}
                      onChange={(e) =>
                        setLocalSettings({
                          ...localSettings,
                          bankUenoAlias: e.target.value
                        })
                      }
                      placeholder="4437206"
                    />
                  </div>
                </div>

                <button
                  onClick={() => onUpdateSettings(localSettings)}
                  className="w-full py-4 bg-brand-900 text-white rounded-2xl font-black uppercase tracking-widest text-xs hover:bg-black transition-all shadow-xl"
                >
                  Guardar Ajustes en Supabase
                </button>

                <div className="p-6 bg-brand-50 rounded-2xl border border-brand-100">
                  <div className="flex items-center gap-3 mb-2">
                    <Info className="w-4 h-4 text-brand-900" />
                    <h4 className="text-[10px] font-black uppercase text-brand-900 tracking-widest">
                      Conexión Supabase
                    </h4>
                  </div>
                  <p className="text-xs text-brand-800 leading-relaxed">
                    Todos los pedidos, datos de pagos, servicios, fotos y ajustes se
                    sincronizan con el proyecto{' '}
                    <span className="font-mono font-bold">{dbStatus.projectRef}</span>.
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* MODAL EDITAR / CREAR SERVICIO CON SUBIDA DE FOTO */}
      {editingService && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-brand-900/90 backdrop-blur-xl p-4 overflow-y-auto">
          <div className="bg-white w-full max-w-xl rounded-[3rem] shadow-2xl p-6 md:p-10 space-y-6 my-auto animate-in zoom-in duration-300">
            <div className="flex justify-between items-center">
              <h3 className="font-serif text-3xl text-brand-900">
                {catalog[editingService.id] ? 'Editar Servicio' : 'Nuevo Servicio'}
              </h3>
              <button
                onClick={() => {
                  setEditingService(null);
                  setConfirmDeleteServiceId(null);
                }}
                className="p-2 text-brand-300 hover:text-brand-900 transition-colors"
              >
                <X className="w-6 h-6" />
              </button>
            </div>

            <div className="space-y-4">
              {/* Vista previa y carga de foto */}
              <div className="relative h-48 w-full rounded-2xl overflow-hidden bg-brand-50 border border-brand-200 flex items-center justify-center group">
                {editingService.image ? (
                  <img
                    src={editingService.image}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                    alt="Preview"
                  />
                ) : (
                  <ImageIcon className="w-10 h-10 text-brand-200" />
                )}
                <label className="absolute inset-0 bg-black/45 opacity-0 group-hover:opacity-100 flex items-center justify-center cursor-pointer transition-opacity">
                  <div className="flex flex-col items-center text-white bg-brand-900/80 px-5 py-3 rounded-2xl">
                    {isUploadingImage ? (
                      <span className="animate-pulse font-black uppercase text-[10px]">
                        Subiendo Imagen...
                      </span>
                    ) : (
                      <>
                        <Upload className="w-5 h-5 mb-1.5" />
                        <span className="font-black uppercase text-[10px]">
                          Subir Foto Real desde Dispositivo
                        </span>
                      </>
                    )}
                  </div>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={handleImageUpload}
                    disabled={isUploadingImage}
                  />
                </label>
              </div>

              <div className="flex items-center gap-3">
                <label className="px-4 py-3 bg-brand-100 hover:bg-brand-200 text-brand-900 rounded-xl text-[10px] font-black uppercase tracking-wider cursor-pointer flex items-center gap-2 shrink-0 transition-colors">
                  <Upload className="w-4 h-4" />
                  {isUploadingImage ? 'Subiendo...' : 'Cargar Archivo'}
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={handleImageUpload}
                    disabled={isUploadingImage}
                  />
                </label>
                <input
                  type="url"
                  placeholder="O pega una URL de imagen (https://...)"
                  className="flex-1 bg-brand-50 border border-brand-200 p-3 rounded-xl text-xs font-mono"
                  value={
                    editingService.image.startsWith('data:')
                      ? ''
                      : editingService.image
                  }
                  onChange={(e) =>
                    setEditingService({ ...editingService, image: e.target.value })
                  }
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[10px] font-black uppercase text-brand-400 ml-1">
                    Nombre del Servicio
                  </label>
                  <input
                    type="text"
                    placeholder="Ej: Soft Gel Diseño"
                    className="w-full bg-brand-50 border border-brand-200 p-3.5 rounded-xl font-bold"
                    value={editingService.title}
                    onChange={(e) =>
                      setEditingService({ ...editingService, title: e.target.value })
                    }
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-black uppercase text-brand-400 ml-1">
                    Precio (Gs)
                  </label>
                  <input
                    type="number"
                    placeholder="100000"
                    className="w-full bg-brand-50 border border-brand-200 p-3.5 rounded-xl font-mono font-bold"
                    value={editingService.price}
                    onChange={(e) =>
                      setEditingService({
                        ...editingService,
                        price: Number(e.target.value)
                      })
                    }
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 items-center">
                <div className="space-y-1">
                  <label className="text-[10px] font-black uppercase text-brand-400 ml-1">
                    Duración (min)
                  </label>
                  <input
                    type="number"
                    className="w-full bg-brand-50 border border-brand-200 p-3 rounded-xl font-mono text-sm"
                    value={editingService.durationMinutes || 90}
                    onChange={(e) =>
                      setEditingService({
                        ...editingService,
                        durationMinutes: Number(e.target.value)
                      })
                    }
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-black uppercase text-brand-400 ml-1">
                    Orden
                  </label>
                  <input
                    type="number"
                    className="w-full bg-brand-50 border border-brand-200 p-3 rounded-xl font-mono text-sm"
                    value={editingService.sortOrder ?? 1}
                    onChange={(e) =>
                      setEditingService({
                        ...editingService,
                        sortOrder: Number(e.target.value)
                      })
                    }
                  />
                </div>
                <label className="flex items-center gap-2 pt-4 cursor-pointer col-span-2 sm:col-span-1">
                  <input
                    type="checkbox"
                    checked={editingService.active !== false}
                    onChange={(e) =>
                      setEditingService({
                        ...editingService,
                        active: e.target.checked
                      })
                    }
                    className="w-4 h-4 accent-brand-900"
                  />
                  <span className="text-xs font-bold text-brand-900">
                    Visible en Web
                  </span>
                </label>
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-black uppercase text-brand-400 ml-1">
                  Descripción
                </label>
                <textarea
                  placeholder="Descripción del servicio..."
                  className="w-full bg-brand-50 border border-brand-200 p-4 rounded-xl h-24 text-sm resize-none"
                  value={editingService.description}
                  onChange={(e) =>
                    setEditingService({
                      ...editingService,
                      description: e.target.value
                    })
                  }
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-3 pt-2">
              {catalog[editingService.id] && (
                confirmDeleteServiceId === editingService.id ? (
                  <button
                    onClick={async () => {
                      await onDeleteService(editingService.id);
                      setConfirmDeleteServiceId(null);
                      setEditingService(null);
                    }}
                    className="px-4 py-4 bg-red-600 text-white rounded-2xl font-black uppercase text-[10px]"
                  >
                    Confirmar Borrar
                  </button>
                ) : (
                  <button
                    onClick={() => setConfirmDeleteServiceId(editingService.id)}
                    className="px-4 py-4 bg-red-50 text-red-600 rounded-2xl font-black uppercase text-[10px] hover:bg-red-100"
                  >
                    Eliminar
                  </button>
                )
              )}
              <button
                onClick={() => {
                  setEditingService(null);
                  setConfirmDeleteServiceId(null);
                }}
                className="flex-1 py-4 bg-brand-50 rounded-2xl font-black uppercase text-xs"
              >
                Cerrar
              </button>
              <button
                disabled={!editingService.title.trim() || isUploadingImage}
                onClick={async () => {
                  await onSaveService(editingService);
                  setEditingService(null);
                  setConfirmDeleteServiceId(null);
                }}
                className="flex-1 py-4 bg-brand-900 text-white rounded-2xl font-black uppercase text-xs shadow-xl disabled:opacity-50"
              >
                Guardar en Supabase
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL GASTO */}
      {editingExpense && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-brand-900/90 backdrop-blur-xl p-4">
          <div className="bg-white w-full max-w-lg rounded-[3rem] shadow-2xl p-10 space-y-6 animate-in zoom-in">
            <h3 className="font-serif text-3xl text-brand-900">Registrar Gasto</h3>
            <div className="space-y-4">
              <input
                type="number"
                placeholder="Monto (Gs)"
                className="w-full bg-brand-50 border p-5 rounded-2xl font-mono text-xl"
                value={editingExpense.amount}
                onChange={(e) =>
                  setEditingExpense({
                    ...editingExpense,
                    amount: Number(e.target.value)
                  })
                }
              />
              <input
                type="text"
                placeholder="Descripción"
                className="w-full bg-brand-50 border p-5 rounded-2xl"
                value={editingExpense.description}
                onChange={(e) =>
                  setEditingExpense({
                    ...editingExpense,
                    description: e.target.value
                  })
                }
              />
              <select
                className="w-full bg-brand-50 border p-5 rounded-2xl font-bold text-sm"
                value={editingExpense.category || 'Insumos'}
                onChange={(e) =>
                  setEditingExpense({ ...editingExpense, category: e.target.value })
                }
              >
                <option value="Insumos">Insumos</option>
                <option value="Fijo">Fijo (Alquiler / Servicios)</option>
                <option value="Equipamiento">Equipamiento</option>
                <option value="Marketing">Marketing</option>
                <option value="Otros">Otros</option>
              </select>
              <input
                type="date"
                className="w-full bg-brand-50 border p-5 rounded-2xl"
                value={editingExpense.date}
                onChange={(e) =>
                  setEditingExpense({ ...editingExpense, date: e.target.value })
                }
              />
            </div>
            <div className="flex gap-4">
              <button
                onClick={() => setEditingExpense(null)}
                className="flex-1 py-4 bg-brand-50 rounded-2xl font-black uppercase text-xs"
              >
                Cerrar
              </button>
              <button
                onClick={() => {
                  if (editingExpense.description && editingExpense.amount) {
                    onAddExpense(editingExpense as Expense);
                    setEditingExpense(null);
                  }
                }}
                className="flex-1 py-4 bg-brand-900 text-white rounded-2xl font-black uppercase text-xs shadow-xl"
              >
                Guardar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL SQL SETUP */}
      {showSqlModal && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center bg-brand-900/90 backdrop-blur-xl p-4 overflow-y-auto">
          <div className="bg-white w-full max-w-3xl rounded-[2.5rem] shadow-2xl p-6 md:p-8 space-y-5 my-auto">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-serif text-2xl text-brand-900">
                  Script SQL para Supabase
                </h3>
                <p className="text-xs text-brand-400">
                  Ejecútalo una vez en el SQL Editor de tu proyecto{' '}
                  <span className="font-mono font-bold">{dbStatus.projectRef}</span>.
                </p>
              </div>
              <button
                onClick={() => setShowSqlModal(false)}
                className="p-2 text-brand-400 hover:text-brand-900"
              >
                <X className="w-6 h-6" />
              </button>
            </div>

            <pre className="bg-brand-900 text-brand-100 p-5 rounded-2xl text-[11px] font-mono overflow-x-auto max-h-[380px] leading-relaxed">
              {SUPABASE_SETUP_SQL}
            </pre>

            <div className="flex flex-wrap gap-3 justify-end">
              <a
                href={`https://supabase.com/dashboard/project/${dbStatus.projectRef}/sql/new`}
                target="_blank"
                rel="noreferrer"
                className="px-5 py-3.5 bg-brand-50 border border-brand-200 text-brand-900 rounded-xl text-[10px] font-black uppercase tracking-widest flex items-center gap-2 hover:bg-brand-100"
              >
                Abrir Supabase SQL Editor <ExternalLink className="w-3.5 h-3.5" />
              </a>
              <button
                onClick={handleCopySql}
                className="px-6 py-3.5 bg-gold-500 text-white rounded-xl text-[10px] font-black uppercase tracking-widest flex items-center gap-2 hover:bg-gold-600 shadow-lg"
              >
                {copiedSql ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                {copiedSql ? 'Copiado al Portapapeles' : 'Copiar SQL'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL EDITAR / CREAR FICHA CLIENTA */}
      {editingClient && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center bg-brand-900/90 backdrop-blur-xl p-4 overflow-y-auto">
          <div className="bg-white w-full max-w-xl rounded-[2.5rem] shadow-2xl p-6 md:p-8 space-y-5 my-auto animate-in zoom-in duration-200">
            <div className="flex items-center justify-between border-b border-brand-100 pb-4">
              <h3 className="font-serif text-2xl text-brand-900">
                {editingClient.id ? 'Editar Ficha de Clienta' : 'Nueva Ficha de Clienta'}
              </h3>
              <button
                onClick={() => setEditingClient(null)}
                className="p-2 text-brand-400 hover:text-brand-900"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-[10px] font-black uppercase text-brand-400">
                  Nombre Completo *
                </label>
                <input
                  type="text"
                  className="w-full bg-brand-50 border border-brand-200 p-3 rounded-xl font-bold text-sm"
                  value={editingClient.fullName || ''}
                  onChange={(e) =>
                    setEditingClient({ ...editingClient, fullName: e.target.value })
                  }
                />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-black uppercase text-brand-400">
                  WhatsApp *
                </label>
                <input
                  type="tel"
                  className="w-full bg-brand-50 border border-brand-200 p-3 rounded-xl font-bold text-sm"
                  value={editingClient.phone || ''}
                  onChange={(e) =>
                    setEditingClient({ ...editingClient, phone: e.target.value })
                  }
                />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-black uppercase text-brand-400">
                  Email
                </label>
                <input
                  type="email"
                  className="w-full bg-brand-50 border border-brand-200 p-3 rounded-xl text-sm"
                  value={editingClient.email || ''}
                  onChange={(e) =>
                    setEditingClient({ ...editingClient, email: e.target.value })
                  }
                />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-black uppercase text-brand-400">
                  Cumpleaños
                </label>
                <input
                  type="date"
                  className="w-full bg-brand-50 border border-brand-200 p-3 rounded-xl text-sm"
                  value={editingClient.birthDate || ''}
                  onChange={(e) =>
                    setEditingClient({ ...editingClient, birthDate: e.target.value })
                  }
                />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-black uppercase text-brand-400">
                  Forma de Uña
                </label>
                <select
                  className="w-full bg-brand-50 border border-brand-200 p-3 rounded-xl text-sm font-semibold"
                  value={editingClient.nailShape || ''}
                  onChange={(e) =>
                    setEditingClient({ ...editingClient, nailShape: e.target.value })
                  }
                >
                  <option value="">Seleccionar...</option>
                  {NAIL_SHAPES.map((shape) => (
                    <option key={shape} value={shape}>
                      {shape}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-black uppercase text-brand-400">
                  Pago Habitual
                </label>
                <select
                  className="w-full bg-brand-50 border border-brand-200 p-3 rounded-xl text-sm font-semibold"
                  value={editingClient.preferredPayment || PaymentMethod.TRANSFER}
                  onChange={(e) =>
                    setEditingClient({
                      ...editingClient,
                      preferredPayment: e.target.value as PaymentMethod
                    })
                  }
                >
                  {PAYMENT_METHODS.map((pm) => (
                    <option key={pm} value={pm}>
                      {pm}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1 sm:col-span-2">
                <label className="text-[10px] font-black uppercase text-brand-400">
                  Servicio Preferido
                </label>
                <select
                  className="w-full bg-brand-50 border border-brand-200 p-3 rounded-xl text-sm font-semibold"
                  value={editingClient.preferredService || ''}
                  onChange={(e) =>
                    setEditingClient({
                      ...editingClient,
                      preferredService: e.target.value
                    })
                  }
                >
                  <option value="">Seleccionar...</option>
                  {sortedServices.map((srv) => (
                    <option key={srv.id} value={srv.id}>
                      {srv.title}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1 sm:col-span-2">
                <label className="text-[10px] font-black uppercase text-brand-400">
                  Alergias, Sensibilidad o Notas de Diseño
                </label>
                <textarea
                  rows={3}
                  className="w-full bg-brand-50 border border-brand-200 p-3 rounded-xl text-sm resize-none"
                  value={editingClient.allergiesNotes || ''}
                  onChange={(e) =>
                    setEditingClient({ ...editingClient, allergiesNotes: e.target.value })
                  }
                />
              </div>
            </div>

            <div className="flex gap-3 pt-2">
              <button
                onClick={() => setEditingClient(null)}
                className="flex-1 py-3.5 bg-brand-50 rounded-2xl font-black uppercase text-xs"
              >
                Cerrar
              </button>
              <button
                disabled={
                  !editingClient.fullName?.trim() || !editingClient.phone?.trim()
                }
                onClick={async () => {
                  if (!onSaveClient || !editingClient.fullName || !editingClient.phone)
                    return;
                  const record: ClientProfile = {
                    id: editingClient.id || normalizePhoneId(editingClient.phone),
                    authUserId: editingClient.authUserId,
                    fullName: editingClient.fullName.trim(),
                    phone: editingClient.phone.trim(),
                    email: editingClient.email?.trim() || undefined,
                    birthDate: editingClient.birthDate || undefined,
                    preferredService: editingClient.preferredService || undefined,
                    preferredPayment:
                      editingClient.preferredPayment || PaymentMethod.TRANSFER,
                    nailShape: editingClient.nailShape || undefined,
                    allergiesNotes: editingClient.allergiesNotes?.trim() || undefined,
                    totalVisits: editingClient.totalVisits || 0,
                    totalSpent: editingClient.totalSpent || 0,
                    loyaltyPoints: editingClient.loyaltyPoints ?? 0,
                    loyaltyPointsRedeemed: editingClient.loyaltyPointsRedeemed ?? 0,
                    loyaltyVouchers: editingClient.loyaltyVouchers || [],
                    loyaltyServiceCycles: editingClient.loyaltyServiceCycles || {},
                    lastVisit: editingClient.lastVisit,
                    createdAt: editingClient.createdAt || Date.now(),
                    updatedAt: Date.now()
                  };
                  await onSaveClient(record);
                  setEditingClient(null);
                }}
                className="flex-1 py-3.5 bg-brand-900 text-white rounded-2xl font-black uppercase text-xs shadow-xl disabled:opacity-50"
              >
                Guardar Ficha
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL CREAR / EDITAR INSUMO DE INVENTARIO */}
      {editingInventory && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center bg-brand-900/90 backdrop-blur-xl p-4 overflow-y-auto">
          <div className="bg-white w-full max-w-xl rounded-[2.5rem] shadow-2xl p-6 md:p-8 space-y-5 my-auto animate-in zoom-in duration-200">
            <div className="flex items-center justify-between border-b border-brand-100 pb-4">
              <h3 className="font-serif text-2xl text-brand-900">
                {inventory.some((i) => i.id === editingInventory.id)
                  ? 'Editar Insumo'
                  : 'Nuevo Insumo de Inventario'}
              </h3>
              <button
                type="button"
                onClick={() => setEditingInventory(null)}
                className="p-2 text-brand-400 hover:text-brand-900"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1 sm:col-span-2">
                <label className="text-xs font-semibold text-brand-400">
                  Nombre del Insumo *
                </label>
                <input
                  type="text"
                  placeholder="Ej: Top Coat Brillo Intenso UV"
                  className="w-full bg-brand-50 border border-brand-200 p-3 rounded-xl font-semibold text-sm"
                  value={editingInventory.name || ''}
                  onChange={(e) =>
                    setEditingInventory({ ...editingInventory, name: e.target.value })
                  }
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-brand-400">Categoría</label>
                <select
                  className="w-full bg-brand-50 border border-brand-200 p-3 rounded-xl text-sm font-semibold"
                  value={editingInventory.category || INVENTORY_CATEGORIES[0]}
                  onChange={(e) =>
                    setEditingInventory({ ...editingInventory, category: e.target.value })
                  }
                >
                  {INVENTORY_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-brand-400">
                  Servicio Asociado
                </label>
                <select
                  className="w-full bg-brand-50 border border-brand-200 p-3 rounded-xl text-sm font-semibold"
                  value={editingInventory.serviceType || ''}
                  onChange={(e) =>
                    setEditingInventory({
                      ...editingInventory,
                      serviceType: e.target.value
                    })
                  }
                >
                  <option value="">Uso General</option>
                  {sortedServices.map((srv) => (
                    <option key={srv.id} value={srv.title}>
                      {srv.title}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-brand-400">
                  Stock Actual
                </label>
                <input
                  type="number"
                  min={0}
                  className="w-full bg-brand-50 border border-brand-200 p-3 rounded-xl font-mono tabular-nums font-bold text-sm"
                  value={editingInventory.currentStock ?? 0}
                  onChange={(e) =>
                    setEditingInventory({
                      ...editingInventory,
                      currentStock: Math.max(0, Number(e.target.value))
                    })
                  }
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-brand-400">
                  Stock Mínimo de Alerta
                </label>
                <input
                  type="number"
                  min={0}
                  className="w-full bg-brand-50 border border-brand-200 p-3 rounded-xl font-mono tabular-nums font-bold text-sm"
                  value={editingInventory.minStock ?? 2}
                  onChange={(e) =>
                    setEditingInventory({
                      ...editingInventory,
                      minStock: Math.max(0, Number(e.target.value))
                    })
                  }
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-brand-400">Unidad</label>
                <input
                  type="text"
                  placeholder="frascos, cajas, potes, litros..."
                  className="w-full bg-brand-50 border border-brand-200 p-3 rounded-xl text-sm"
                  value={editingInventory.unit || ''}
                  onChange={(e) =>
                    setEditingInventory({ ...editingInventory, unit: e.target.value })
                  }
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-brand-400">Proveedor</label>
                <input
                  type="text"
                  placeholder="Ej: Nails Pro Import"
                  className="w-full bg-brand-50 border border-brand-200 p-3 rounded-xl text-sm"
                  value={editingInventory.supplier || ''}
                  onChange={(e) =>
                    setEditingInventory({ ...editingInventory, supplier: e.target.value })
                  }
                />
              </div>

              <div className="space-y-1 sm:col-span-2">
                <label className="text-xs font-semibold text-brand-400">
                  Notas de Reposición
                </label>
                <textarea
                  rows={2}
                  placeholder="Tonos faltantes, numeración o detalle de compra..."
                  className="w-full bg-brand-50 border border-brand-200 p-3 rounded-xl text-sm resize-none"
                  value={editingInventory.notes || ''}
                  onChange={(e) =>
                    setEditingInventory({ ...editingInventory, notes: e.target.value })
                  }
                />
              </div>
            </div>

            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={() => setEditingInventory(null)}
                className="flex-1 py-3.5 bg-brand-50 rounded-2xl font-semibold text-xs text-brand-900"
              >
                Cerrar
              </button>
              <button
                type="button"
                disabled={!editingInventory.name?.trim()}
                onClick={async () => {
                  if (!onSaveInventoryItem || !editingInventory.name?.trim()) return;
                  const record: InventoryItem = {
                    id: editingInventory.id || `INV-${generateId()}`,
                    name: editingInventory.name.trim(),
                    category: editingInventory.category || INVENTORY_CATEGORIES[0],
                    serviceType: editingInventory.serviceType?.trim() || undefined,
                    currentStock: Math.max(0, Number(editingInventory.currentStock) || 0),
                    minStock: Math.max(0, Number(editingInventory.minStock) || 0),
                    unit: editingInventory.unit?.trim() || 'unidades',
                    supplier: editingInventory.supplier?.trim() || undefined,
                    notes: editingInventory.notes?.trim() || undefined,
                    updatedAt: Date.now()
                  };
                  await onSaveInventoryItem(record);
                  setEditingInventory(null);
                }}
                className="flex-1 py-3.5 bg-brand-900 text-white rounded-2xl font-semibold text-xs hover:bg-black disabled:opacity-50"
              >
                Guardar Insumo
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL HISTORIAL DE CLIENTA Y BORRADO DE PRUEBAS */}
      {inspectingClientHistory && (() => {
        const liveClient =
          clients.find((c) => c.id === inspectingClientHistory.id) ||
          inspectingClientHistory;
        const clientApts = appointments.filter(
          (a) => a.clientId === liveClient.id || phonesMatch(a.phone, liveClient.phone)
        );
        return (
          <div className="fixed inset-0 z-[130] flex items-center justify-center bg-brand-900/90 backdrop-blur-xl p-4 overflow-y-auto">
            <div className="bg-white w-full max-w-2xl rounded-[2.5rem] shadow-2xl p-6 md:p-8 space-y-5 my-auto animate-in zoom-in duration-200">
              <div className="flex items-start justify-between gap-4 border-b border-brand-100 pb-4">
                <div>
                  <p className="text-xs font-semibold text-gold-600">
                    Historial Individual · Borrado Directo sin entrar a Supabase
                  </p>
                  <h3 className="font-serif text-2xl text-brand-900">
                    {liveClient.fullName}
                  </h3>
                  <p className="text-xs font-mono text-brand-400 mt-0.5">
                    {liveClient.phone} · {clientApts.length} cita(s) registradas
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setInspectingClientHistory(null)}
                  className="p-2 text-brand-400 hover:text-brand-900"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="max-h-[320px] overflow-y-auto space-y-2.5 pr-1">
                {clientApts.length === 0 ? (
                  <p className="text-center py-10 text-xs text-brand-400">
                    No quedan citas ni historial pendiente para esta clienta.
                  </p>
                ) : (
                  clientApts.map((apt) => (
                    <div
                      key={apt.id}
                      className="p-3.5 rounded-2xl bg-brand-50 border border-brand-200 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-brand-900 truncate">
                          {apt.service}
                        </p>
                        <p className="text-[11px] font-mono tabular-nums text-brand-400">
                          {apt.date} {apt.time} hs · {apt.status} ·{' '}
                          {formatCurrency(apt.amount || 0)}
                          {apt.staffName ? ` · ${apt.staffName}` : ''}
                        </p>
                      </div>
                      {confirmDeleteAptId === apt.id ? (
                        <button
                          type="button"
                          onClick={async () => {
                            await onDelete(apt.id);
                            setConfirmDeleteAptId(null);
                          }}
                          className="px-3 py-1.5 bg-red-600 text-white rounded-lg text-[11px] font-bold shrink-0"
                        >
                          Confirmar Borrar
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteAptId(apt.id)}
                          className="p-2 bg-red-50 text-red-600 rounded-lg hover:bg-red-600 hover:text-white transition-colors shrink-0"
                          title="Eliminar esta cita de prueba"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  ))
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2.5 pt-3 border-t border-brand-100">
                {onClearTestAppointments &&
                  clientApts.length > 0 &&
                  (confirmClearTestAptsClientId === liveClient.id ? (
                    <button
                      type="button"
                      onClick={async () => {
                        const preserved = freezeClientLoyaltySnapshot(
                          liveClient,
                          clientApts,
                          catalog
                        );
                        await onClearTestAppointments(
                          liveClient.id,
                          liveClient.phone,
                          preserved
                        );
                        setConfirmClearTestAptsClientId(null);
                      }}
                      className="px-4 py-2.5 bg-red-600 text-white rounded-xl text-xs font-bold"
                    >
                      Confirmar Limpiar Citas (Conservar Perfil y Puntos)
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmClearTestAptsClientId(liveClient.id)}
                      className="px-4 py-2.5 bg-amber-50 border border-amber-300 text-amber-950 rounded-xl text-xs font-bold hover:bg-amber-100 flex items-center gap-1.5"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Limpiar Historial de Pruebas
                    </button>
                  ))}

                {onDeleteClientHistory &&
                  (confirmClearClientHistoryId === liveClient.id ? (
                    <button
                      type="button"
                      onClick={async () => {
                        await onDeleteClientHistory(liveClient.id, liveClient.phone);
                        setConfirmClearClientHistoryId(null);
                      }}
                      className="px-4 py-2.5 bg-red-600 text-white rounded-xl text-xs font-bold"
                    >
                      Confirmar Borrar Todo y Reiniciar Puntos
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmClearClientHistoryId(liveClient.id)}
                      className="px-4 py-2.5 bg-brand-50 border border-brand-200 text-brand-900 rounded-xl text-xs font-bold hover:bg-brand-100 flex items-center gap-1.5"
                    >
                      <RotateCcw className="w-3.5 h-3.5" /> Reiniciar Puntos + Historial
                    </button>
                  ))}

                {onDeleteClientProfile &&
                  (confirmDeleteClientProfileId === liveClient.id ? (
                    <button
                      type="button"
                      onClick={async () => {
                        await onDeleteClientProfile(liveClient.id, liveClient.phone);
                        setConfirmDeleteClientProfileId(null);
                        setInspectingClientHistory(null);
                      }}
                      className="px-4 py-2.5 bg-red-700 text-white rounded-xl text-xs font-bold"
                    >
                      Confirmar Eliminar Ficha Completa
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteClientProfileId(liveClient.id)}
                      className="px-4 py-2.5 bg-red-50 text-red-700 rounded-xl text-xs font-bold hover:bg-red-100 flex items-center gap-1.5"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Eliminar Ficha Completa
                    </button>
                  ))}

                <button
                  type="button"
                  onClick={() => setInspectingClientHistory(null)}
                  className="px-5 py-2.5 bg-brand-900 text-white rounded-xl text-xs font-semibold ml-auto"
                >
                  Cerrar
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* MODAL PREVIEW COMPROBANTE */}
      {proofPreviewUrl && (
        <div
          className="fixed inset-0 z-[150] bg-black/90 flex items-center justify-center p-4"
          onClick={() => setProofPreviewUrl(null)}
        >
          <div
            className="relative max-w-xl w-full bg-white p-3 rounded-3xl"
            onClick={(e) => e.stopPropagation()}
          >
            <img
              src={proofPreviewUrl}
              referrerPolicy="no-referrer"
              alt="Comprobante de Pago"
              className="w-full max-h-[75vh] object-contain rounded-2xl"
            />
            <button
              onClick={() => setProofPreviewUrl(null)}
              className="absolute -top-4 -right-4 p-2.5 bg-brand-900 text-white rounded-full shadow-xl"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminPanel;
