
import { ServiceType, PaymentMethod, CatalogItem, InventoryItem, StaffMember } from './types';

import spaManosImg from './src/assets/images/spa_manos_lujo_1796321004140.jpg';
import mantenimientoImg from './src/assets/images/mantenimiento_precision_gel_1796321700807.jpg';
import cursoImg from './src/assets/images/curso_tecnica_unas_1796321004576.jpg';
import retiroImg from './src/assets/images/retiro_cuidado_natural_1796321004397.jpg';
import tradicionalImg from './src/assets/images/tradicional_esmalte_clasico_1796321700869.jpg';
import semipermanenteImg from './src/assets/images/semipermanente_brillo_1796321004299.jpg';
import softGelImg from './src/assets/images/soft_gel_almendra_1796321004363.jpg';
import esculpidasImg from './src/assets/images/esculpidas_oro_gel_1796321004686.jpg';

export const BUSINESS_PHONE = "595992698406";

export const OFFICIAL_SHEET_URL = "https://docs.google.com/spreadsheets/d/1WuxTWdUx2nOtK1IPnS7kvQ3VCoYHzU1Uzs_iMePSNAQ/edit";
export const EMBED_SHEET_URL = "https://docs.google.com/spreadsheets/d/1WuxTWdUx2nOtK1IPnS7kvQ3VCoYHzU1Uzs_iMePSNAQ/htmlembed?gid=0&widget=false&chrome=false";
export const DEFAULT_WEBHOOK_URL = "https://script.google.com/macros/s/AKfycbzXfaTXPCOhsNLttsa6I_Tck8nHxKu9-4u6AKNV0S-wL1miyofAyWCgifPllqe9sMtd/exec"; 

export const SERVICES_LIST = Object.values(ServiceType);
export const PAYMENT_METHODS = Object.values(PaymentMethod);

export const NAIL_SHAPES = [
  "Almendra",
  "Cuadrada",
  "Ovalada",
  "Coffin / Ballerina",
  "Stiletto",
  "Natural Corta"
];

export const BANKING_DETAILS = {
  FAMILIAR: {
    bank: "Banco Familiar",
    account: "815643114",
    label: "Nro. Cuenta"
  },
  UENO: {
    bank: "Ueno Bank",
    alias: "4437206",
    label: "Alias / C.I."
  }
};

export const CATALOG: Record<string, CatalogItem> = {
  [ServiceType.SPA_MANOS]: {
    id: ServiceType.SPA_MANOS,
    title: "Spa de Manos",
    price: 25000,
    description: "Exfoliación botánica, nutrición profunda y masaje relajante para manos suaves.",
    image: spaManosImg,
    durationMinutes: 60,
    active: true,
    sortOrder: 1
  },
  [ServiceType.MANTENIMIENTO]: {
    id: ServiceType.MANTENIMIENTO,
    title: "Mantenimiento",
    price: 80000,
    description: "Relleno de crecimiento, nivelación de estructura y renovación total de brillo.",
    image: mantenimientoImg,
    durationMinutes: 90,
    active: true,
    sortOrder: 2
  },
  [ServiceType.CURSO]: {
    id: ServiceType.CURSO,
    title: "Curso Técnico",
    price: 400000,
    description: "Formación profesional guiada en preparación, arquitectura en gel y diseño.",
    image: cursoImg,
    durationMinutes: 180,
    active: true,
    sortOrder: 3
  },
  [ServiceType.RETIRO]: {
    id: ServiceType.RETIRO,
    title: "Retiro Seguro",
    price: 30000,
    description: "Remoción delicada de gel o acrílico con aceites nutritivos para uña natural.",
    image: retiroImg,
    durationMinutes: 45,
    active: true,
    sortOrder: 4
  },
  [ServiceType.TRADICIONAL]: {
    id: ServiceType.TRADICIONAL,
    title: "Manicura Clásica",
    price: 50000,
    description: "Limpieza de cutículas, limado simétrico y esmaltado tradicional de alto brillo.",
    image: tradicionalImg,
    durationMinutes: 60,
    active: true,
    sortOrder: 5
  },
  [ServiceType.SEMIPERMANENTE]: {
    id: ServiceType.SEMIPERMANENTE,
    title: "Semipermanente",
    price: 60000,
    description: "Esmaltado en gel curado en lámpara UV con acabado espejo por semanas.",
    image: semipermanenteImg,
    durationMinutes: 60,
    active: true,
    sortOrder: 6
  },
  [ServiceType.SOFT_GEL]: {
    id: ServiceType.SOFT_GEL,
    title: "Soft Gel",
    price: 100000,
    description: "Extensiones ligeras y flexibles de cobertura total con aspecto ultra natural.",
    image: softGelImg,
    durationMinutes: 90,
    active: true,
    sortOrder: 7
  },
  [ServiceType.ESCULPIDAS]: {
    id: ServiceType.ESCULPIDAS,
    title: "Esculpidas en Gel",
    price: 120000,
    description: "Construcción artesanal a medida con molde y acabado premium de alta duración.",
    image: esculpidasImg,
    durationMinutes: 120,
    active: true,
    sortOrder: 8
  }
};

export const STORAGE_KEY = 'nails_by_diva_data_v5';
export const PAYMENTS_KEY = 'nails_by_diva_payments_v5';
export const CLIENTS_KEY = 'nails_by_diva_clients_v5';
export const EXPENSES_KEY = 'nails_by_diva_expenses_v5';
export const SETTINGS_KEY = 'nails_by_diva_settings_v5';
export const REVIEWS_KEY = 'nails_by_diva_reviews_v5';
export const CLIENT_HISTORY_KEY = 'nails_by_diva_client_history_v5';
export const CATALOG_KEY = 'nails_by_diva_catalog_v5';
export const FAVORITES_KEY = 'nails_by_diva_favorites_v5';
export const INVENTORY_KEY = 'nails_by_diva_inventory_v5';
export const PUSH_SUBSCRIPTIONS_KEY = 'nails_by_diva_push_subs_v1';
export const CLIENT_NOTIFICATIONS_KEY = 'nails_by_diva_client_notifications_v1';
export const SENT_REMINDERS_KEY = 'nails_by_diva_sent_reminders_v1';
export const STAFF_KEY = 'nails_by_diva_staff_v1';

export const DEFAULT_STAFF: StaffMember[] = [
  {
    id: 'STF-DIVA',
    name: 'Diva Master',
    role: 'Directora & Máster en Esculpidas',
    specialty: 'Esculpidas en Gel · Soft Gel',
    active: true
  },
  {
    id: 'STF-CAMILA',
    name: 'Camila Rojas',
    role: 'Especialista Senior',
    specialty: 'Soft Gel · Mantenimiento',
    active: true
  },
  {
    id: 'STF-VALERIA',
    name: 'Valeria Gómez',
    role: 'Técnica de Uñas & Spa',
    specialty: 'Semipermanente · Spa de Manos',
    active: true
  }
];

export const LOYALTY_POINTS_STEP_PYG = 5000;
export const LOYALTY_MIN_POINTS_PER_SERVICE = 10;
export const LOYALTY_FIRST_REDEMPTION_POINTS = 50;

export interface LoyaltyRewardTier {
  id: string;
  title: string;
  pointsCost: number;
  discountAmount: number;
  description: string;
}

export const LOYALTY_REWARDS: LoyaltyRewardTier[] = [
  {
    id: 'REW-20K',
    title: 'Bono Dulce Brillo',
    pointsCost: 50,
    discountAmount: 20000,
    description: 'Descuento directo de Gs. 20.000 en tu próximo servicio'
  },
  {
    id: 'REW-45K',
    title: 'Bono Diva Glow',
    pointsCost: 100,
    discountAmount: 45000,
    description: 'Descuento de Gs. 45.000 aplicable en cualquier turno'
  },
  {
    id: 'REW-75K',
    title: 'Bono Studio VIP',
    pointsCost: 150,
    discountAmount: 75000,
    description: 'Descuento de Gs. 75.000 en Soft Gel, Esculpidas o Spa'
  },
  {
    id: 'REW-110K',
    title: 'Bono Experiencia Diva',
    pointsCost: 200,
    discountAmount: 110000,
    description: 'Descuento de Gs. 110.000 en tu reserva completa'
  }
];

export const INVENTORY_CATEGORIES = [
  'Geles y Acrílicos',
  'Tips y Moldes',
  'Esmaltes',
  'Líquidos y Preparadores',
  'Spa y Cuidado',
  'Descartables',
  'Herramientas'
];

export const DEFAULT_INVENTORY: InventoryItem[] = [
  {
    id: 'INV-BASE-TOP',
    name: 'Base Coat & Top Coat UV',
    category: 'Geles y Acrílicos',
    serviceType: ServiceType.SEMIPERMANENTE,
    currentStock: 3,
    minStock: 4,
    unit: 'frascos',
    supplier: 'Diva Supply CDE',
    notes: 'Uso diario en semipermanente y mantenimiento',
    updatedAt: Date.now()
  },
  {
    id: 'INV-TIPS-SOFTGEL',
    name: 'Tips Soft Gel Almendra / Coffin',
    category: 'Tips y Moldes',
    serviceType: ServiceType.SOFT_GEL,
    currentStock: 2,
    minStock: 5,
    unit: 'cajas',
    supplier: 'Nails Pro Import',
    notes: 'Reponer numeraciones 4, 5 y 6',
    updatedAt: Date.now()
  },
  {
    id: 'INV-GEL-CONSTRUCTOR',
    name: 'Gel Constructor Cover Pink',
    category: 'Geles y Acrílicos',
    serviceType: ServiceType.ESCULPIDAS,
    currentStock: 6,
    minStock: 3,
    unit: 'potes',
    supplier: 'Nails Pro Import',
    updatedAt: Date.now()
  },
  {
    id: 'INV-ACETONA-REMOVER',
    name: 'Removedor de Gel & Acetona Pura',
    category: 'Líquidos y Preparadores',
    serviceType: ServiceType.RETIRO,
    currentStock: 5,
    minStock: 3,
    unit: 'litros',
    supplier: 'Distribuidora Belleza PY',
    updatedAt: Date.now()
  },
  {
    id: 'INV-SPA-KIT',
    name: 'Exfoliante Botánico y Crema Hidratante',
    category: 'Spa y Cuidado',
    serviceType: ServiceType.SPA_MANOS,
    currentStock: 1,
    minStock: 3,
    unit: 'kits',
    supplier: 'Botánica Studio',
    notes: 'Stock crítico para Spa de Manos',
    updatedAt: Date.now()
  },
  {
    id: 'INV-LIMAS-BUFFERS',
    name: 'Limas 100/180 y Buffers Descartables',
    category: 'Descartables',
    serviceType: ServiceType.MANTENIMIENTO,
    currentStock: 28,
    minStock: 15,
    unit: 'unidades',
    supplier: 'Distribuidora Belleza PY',
    updatedAt: Date.now()
  }
];

export const SUPABASE_SETUP_SQL = `-- Ejecuta este script en el SQL Editor de Supabase (proyecto nails-by-diva)
-- 1. Catálogo de Servicios (editable desde el Panel Admin)
create table if not exists public.services (
  id text primary key,
  title text not null,
  price numeric not null default 0,
  description text default '',
  image text default '',
  duration_minutes integer default 90,
  active boolean default true,
  sort_order integer default 0,
  updated_at timestamptz default now()
);

-- 2. Fichas de Clientes (datos, preferencias y seguimiento)
create table if not exists public.clients (
  id text primary key,
  auth_user_id text,
  full_name text not null,
  phone text not null,
  email text,
  birth_date text,
  preferred_service text,
  preferred_payment text,
  nail_shape text,
  allergies_notes text,
  total_visits integer default 0,
  total_spent numeric default 0,
  last_visit text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- 3. Pedidos / Citas (bloqueo único por fecha y hora activa)
create table if not exists public.appointments (
  id text primary key,
  user_id text,
  client_id text references public.clients(id) on delete set null,
  service_id text,
  service text not null,
  client_name text not null,
  client_email text,
  phone text not null,
  date text not null,
  time text not null,
  status text not null default 'PENDIENTE',
  amount numeric not null default 0,
  amount_paid numeric not null default 0,
  payment_method text not null default 'Transferencia',
  payment_status text not null default 'PENDIENTE',
  payment_reference text,
  payer_name text,
  payment_proof text,
  nail_shape text,
  notes text,
  created_at timestamptz default now()
);

-- 4. Registro Detallado de Pagos
create table if not exists public.payments (
  id text primary key,
  appointment_id text references public.appointments(id) on delete cascade,
  client_id text references public.clients(id) on delete set null,
  client_name text not null,
  client_phone text not null,
  client_email text,
  service_id text,
  service_title text not null,
  payment_method text not null,
  payment_status text not null default 'PENDIENTE',
  total_amount numeric not null default 0,
  paid_amount numeric not null default 0,
  currency text not null default 'PYG',
  payer_name text,
  reference_number text,
  bank_name text,
  proof_url text,
  notes text,
  paid_at timestamptz,
  created_at timestamptz default now()
);

-- 5. Egresos
create table if not exists public.expenses (
  id text primary key,
  description text not null,
  amount numeric not null default 0,
  date text not null,
  category text not null default 'Insumos',
  provider text,
  notes text,
  created_at timestamptz default now()
);

-- 6. Reseñas
create table if not exists public.reviews (
  id text primary key,
  client_name text not null,
  rating integer not null default 5,
  comment text not null,
  date text not null,
  created_at timestamptz default now()
);

-- 7. Configuración General y Datos Bancarios
create table if not exists public.app_settings (
  id text primary key,
  slot_interval integer default 90,
  business_phone text,
  bank_familiar_account text,
  bank_ueno_alias text,
  payment_qr text,
  payment_qr_secondary text,
  updated_at timestamptz default now()
);

-- 8. Inventario de Insumos para Servicios (alertas de stock bajo)
create table if not exists public.inventory (
  id text primary key,
  name text not null,
  category text not null default 'Geles y Acrílicos',
  service_type text,
  current_stock numeric not null default 0,
  min_stock numeric not null default 3,
  unit text not null default 'unidades',
  supplier text,
  notes text,
  updated_at timestamptz default now()
);

-- 9. Suscripciones Push de Supabase Messaging (por clienta / dispositivo)
create table if not exists public.push_subscriptions (
  id text primary key,
  client_id text,
  client_phone text not null,
  client_name text,
  channel_topic text not null,
  permission_status text default 'granted',
  platform text default 'PC / Web',
  notify_upcoming boolean default true,
  notify_status boolean default true,
  active boolean default true,
  last_seen_at timestamptz default now(),
  created_at timestamptz default now()
);

-- 10. Bandeja de Notificaciones Push vía Supabase Messaging
create table if not exists public.client_notifications (
  id text primary key,
  client_id text,
  client_phone text not null,
  appointment_id text,
  type text not null,
  title text not null,
  body text not null,
  status_label text,
  read boolean default false,
  delivered_push boolean default false,
  created_at timestamptz default now()
);

-- 11. Equipo y Especialistas (Rendimiento del personal)
create table if not exists public.staff_members (
  id text primary key,
  name text not null,
  role text not null default 'Especialista de Uñas',
  specialty text,
  active boolean default true,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- Migraciones seguras si las tablas ya existían previamente
alter table public.clients add column if not exists loyalty_points integer default 0;
alter table public.clients add column if not exists loyalty_points_redeemed integer default 0;
alter table public.clients add column if not exists loyalty_vouchers jsonb default '[]'::jsonb;
alter table public.clients add column if not exists loyalty_service_cycles jsonb default '{}'::jsonb;
alter table public.appointments add column if not exists client_id text references public.clients(id) on delete set null;
alter table public.appointments add column if not exists nail_shape text;
alter table public.appointments add column if not exists discount_applied numeric default 0;
alter table public.appointments add column if not exists points_redeemed integer default 0;
alter table public.appointments add column if not exists loyalty_voucher_code text;
alter table public.appointments add column if not exists staff_id text;
alter table public.appointments add column if not exists staff_name text;
alter table public.appointments add column if not exists service_duration_minutes integer;
alter table public.payments add column if not exists client_id text references public.clients(id) on delete set null;

-- Índice único: impide reservar dos turnos activos (no cancelados) en la misma fecha y hora
create unique index if not exists appointments_unique_active_slot_idx
  on public.appointments (date, time)
  where (status <> 'CANCELADO');

-- Habilitar Row Level Security y políticas para el sitio web
alter table public.services enable row level security;
alter table public.clients enable row level security;
alter table public.appointments enable row level security;
alter table public.payments enable row level security;
alter table public.expenses enable row level security;
alter table public.reviews enable row level security;
alter table public.app_settings enable row level security;
alter table public.inventory enable row level security;
alter table public.push_subscriptions enable row level security;
alter table public.client_notifications enable row level security;
alter table public.staff_members enable row level security;

drop policy if exists "Public access services" on public.services;
create policy "Public access services" on public.services for all using (true) with check (true);

drop policy if exists "Public access clients" on public.clients;
create policy "Public access clients" on public.clients for all using (true) with check (true);

drop policy if exists "Public access appointments" on public.appointments;
create policy "Public access appointments" on public.appointments for all using (true) with check (true);

drop policy if exists "Public access payments" on public.payments;
create policy "Public access payments" on public.payments for all using (true) with check (true);

drop policy if exists "Public access expenses" on public.expenses;
create policy "Public access expenses" on public.expenses for all using (true) with check (true);

drop policy if exists "Public access reviews" on public.reviews;
create policy "Public access reviews" on public.reviews for all using (true) with check (true);

drop policy if exists "Public access app_settings" on public.app_settings;
create policy "Public access app_settings" on public.app_settings for all using (true) with check (true);

drop policy if exists "Public access inventory" on public.inventory;
create policy "Public access inventory" on public.inventory for all using (true) with check (true);

drop policy if exists "Public access push_subscriptions" on public.push_subscriptions;
create policy "Public access push_subscriptions" on public.push_subscriptions for all using (true) with check (true);

drop policy if exists "Public access client_notifications" on public.client_notifications;
create policy "Public access client_notifications" on public.client_notifications for all using (true) with check (true);

drop policy if exists "Public access staff_members" on public.staff_members;
create policy "Public access staff_members" on public.staff_members for all using (true) with check (true);

-- Bucket opcional para fotos de servicios y comprobantes
insert into storage.buckets (id, name, public)
values ('service-images', 'service-images', true)
on conflict (id) do nothing;

drop policy if exists "Public read service-images" on storage.objects;
create policy "Public read service-images" on storage.objects for select using (bucket_id = 'service-images');

drop policy if exists "Public write service-images" on storage.objects;
create policy "Public write service-images" on storage.objects for insert with check (bucket_id = 'service-images');

drop policy if exists "Public update service-images" on storage.objects;
create policy "Public update service-images" on storage.objects for update using (bucket_id = 'service-images');
`;
