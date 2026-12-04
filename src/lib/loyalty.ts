import {
  Appointment,
  AppointmentStatus,
  CatalogItem,
  ClientProfile,
  LoyaltyServiceCycle,
  LoyaltyVoucher
} from '../../types';
import {
  LOYALTY_FIRST_REDEMPTION_POINTS,
  LOYALTY_MIN_POINTS_PER_SERVICE,
  LOYALTY_POINTS_STEP_PYG,
  LOYALTY_REWARDS,
  LoyaltyRewardTier
} from '../../constants';
import { generateId } from '../../utils';

export type LoyaltyTierName = 'Bronce' | 'Plata' | 'Oro' | 'Diamante';

export interface LoyaltyHistoryEntry {
  id: string;
  date: string;
  title: string;
  points: number;
  type: 'EARNED' | 'REDEEMED' | 'PENDING';
  detail: string;
}

export interface ServiceLoyaltyStatus {
  serviceKey: string;
  serviceTitle: string;
  currentPoints: number;
  autoPoints: number;
  manualPoints: number;
  pendingPoints: number;
  completedInCycle: number;
  redeemedCycles: number;
  status: 'ACUMULANDO' | 'LISTO_CANJE' | 'CANJEADO';
  progressPct: number;
  lastRedeemedAt?: number;
}

export interface ClientLoyaltySummary {
  earnedPoints: number;
  pendingPoints: number;
  redeemedPoints: number;
  availablePoints: number;
  completedCount: number;
  totalRedeemedCycles: number;
  tier: LoyaltyTierName;
  nextReward: LoyaltyRewardTier | null;
  progressToNextReward: number;
  firstRedemptionReady: boolean;
  canjeCompletadoActive: boolean;
  lastRedemptionAt?: number;
  activeVouchers: LoyaltyVoucher[];
  usedVouchers: LoyaltyVoucher[];
  serviceBreakdown: ServiceLoyaltyStatus[];
  history: LoyaltyHistoryEntry[];
}

export const GLOBAL_LOYALTY_KEY = '__GLOBAL__';

export const calculatePointsForServiceAmount = (amount: number): number => {
  const safeAmount = Math.max(0, Number(amount) || 0);
  return Math.max(
    LOYALTY_MIN_POINTS_PER_SERVICE,
    Math.round(safeAmount / LOYALTY_POINTS_STEP_PYG)
  );
};

export const getLoyaltyTier = (earnedPoints: number): LoyaltyTierName => {
  if (earnedPoints >= 200) return 'Diamante';
  if (earnedPoints >= 100) return 'Oro';
  if (earnedPoints >= 40) return 'Plata';
  return 'Bronce';
};

export const computeClientLoyaltySummary = (
  client: Partial<ClientProfile> | null | undefined,
  clientAppointments: Appointment[],
  catalog?: Record<string, CatalogItem>
): ClientLoyaltySummary => {
  const cycles = client?.loyaltyServiceCycles || {};
  const globalCycle = cycles[GLOBAL_LOYALTY_KEY];
  const globalArchived = new Set(globalCycle?.archivedAppointmentIds || []);

  const completedAppointments = clientAppointments.filter(
    (a) => a.status === AppointmentStatus.COMPLETED
  );
  const pendingAppointments = clientAppointments.filter(
    (a) =>
      a.status === AppointmentStatus.PENDING ||
      a.status === AppointmentStatus.IN_REVIEW ||
      a.status === AppointmentStatus.CONFIRMED
  );

  // Agrupar por servicio (combinando citas + ciclos previos guardados)
  const serviceGroups = new Map<
    string,
    {
      serviceKey: string;
      serviceTitle: string;
      completed: Appointment[];
      pending: Appointment[];
    }
  >();

  const ensureGroup = (key: string, title: string) => {
    if (!serviceGroups.has(key)) {
      serviceGroups.set(key, {
        serviceKey: key,
        serviceTitle: title,
        completed: [],
        pending: []
      });
    }
  };

  Object.values(cycles).forEach((c) => {
    if (c.serviceKey && c.serviceKey !== GLOBAL_LOYALTY_KEY) {
      ensureGroup(c.serviceKey, c.serviceTitle || c.serviceKey);
    }
  });

  clientAppointments.forEach((apt) => {
    const key = apt.service_id || apt.service || 'Servicio';
    const title =
      (apt.service_id && catalog?.[apt.service_id]?.title) || apt.service || key;
    ensureGroup(key, title);
    const group = serviceGroups.get(key)!;
    if (apt.status === AppointmentStatus.COMPLETED) {
      group.completed.push(apt);
    } else if (
      apt.status === AppointmentStatus.PENDING ||
      apt.status === AppointmentStatus.IN_REVIEW ||
      apt.status === AppointmentStatus.CONFIRMED
    ) {
      group.pending.push(apt);
    }
  });

  const serviceBreakdown: ServiceLoyaltyStatus[] = Array.from(serviceGroups.values())
    .map((group) => {
      const cycle = cycles[group.serviceKey];
      const archived = new Set([
        ...(cycle?.archivedAppointmentIds || []),
        ...Array.from(globalArchived)
      ]);
      const activeCompleted = group.completed.filter((a) => !archived.has(a.id));
      const autoPoints = activeCompleted.reduce(
        (sum, a) => sum + calculatePointsForServiceAmount(a.amount || 0),
        0
      );
      const manualPoints = Number(cycle?.manualPoints || 0);
      const currentPoints = Math.max(0, autoPoints + manualPoints);
      const pendingPoints = group.pending.reduce(
        (sum, a) => sum + calculatePointsForServiceAmount(a.amount || 0),
        0
      );
      const redeemedCycles = Number(cycle?.redeemedCycles || 0);

      let status: 'ACUMULANDO' | 'LISTO_CANJE' | 'CANJEADO' = 'ACUMULANDO';
      if (currentPoints >= LOYALTY_FIRST_REDEMPTION_POINTS) {
        status = 'LISTO_CANJE';
      } else if (
        currentPoints === 0 &&
        (redeemedCycles > 0 || cycle?.lastStatus === 'CANJEADO')
      ) {
        status = 'CANJEADO';
      }

      return {
        serviceKey: group.serviceKey,
        serviceTitle: group.serviceTitle,
        currentPoints,
        autoPoints,
        manualPoints,
        pendingPoints,
        completedInCycle: activeCompleted.length,
        redeemedCycles,
        status,
        progressPct: Math.min(
          100,
          Math.round((currentPoints / LOYALTY_FIRST_REDEMPTION_POINTS) * 100)
        ),
        lastRedeemedAt: cycle?.lastRedeemedAt
      };
    })
    .sort((a, b) => b.currentPoints - a.currentPoints || b.redeemedCycles - a.redeemedCycles);

  const totalAutoFromServices = serviceBreakdown.reduce((s, r) => s + r.currentPoints, 0);
  const globalManual = Number(globalCycle?.manualPoints || 0);
  const availablePoints = Math.max(0, totalAutoFromServices + globalManual);

  const vouchers = Array.isArray(client?.loyaltyVouchers) ? client.loyaltyVouchers : [];
  const redeemedFromVouchers = vouchers.reduce((sum, v) => sum + (v.pointsCost || 0), 0);
  const redeemedPoints = Math.max(
    Number(client?.loyaltyPointsRedeemed || 0),
    redeemedFromVouchers
  );

  const lifetimeAutoEarned = completedAppointments.reduce(
    (sum, a) => sum + calculatePointsForServiceAmount(a.amount || 0),
    0
  );
  const earnedPoints = Math.max(lifetimeAutoEarned, availablePoints + redeemedPoints);

  const pendingPoints = pendingAppointments.reduce(
    (sum, a) => sum + calculatePointsForServiceAmount(a.amount || 0),
    0
  );

  const totalRedeemedCycles =
    Number(globalCycle?.redeemedCycles || 0) +
    serviceBreakdown.reduce((sum, s) => sum + s.redeemedCycles, 0);

  const tier = getLoyaltyTier(earnedPoints);
  const firstRedemptionReady = availablePoints >= LOYALTY_FIRST_REDEMPTION_POINTS;

  const nextReward =
    LOYALTY_REWARDS.find((r) => r.pointsCost > availablePoints) ||
    LOYALTY_REWARDS[LOYALTY_REWARDS.length - 1] ||
    null;

  const progressToNextReward = nextReward
    ? Math.min(100, Math.round((availablePoints / nextReward.pointsCost) * 100))
    : 100;

  const activeVouchers = vouchers.filter((v) => !v.used && v.status !== 'CANJEADO');
  const usedVouchers = vouchers.filter((v) => Boolean(v.used) || v.status === 'CANJEADO');

  const candidateTimestamps = [
    globalCycle?.lastRedeemedAt,
    ...Object.values(cycles).map((c) => c.lastRedeemedAt),
    ...usedVouchers.map((v) => v.usedAt || v.createdAt)
  ].filter((t): t is number => typeof t === 'number' && Number.isFinite(t) && t > 0);

  const lastRedemptionAt =
    candidateTimestamps.length > 0 ? Math.max(...candidateTimestamps) : undefined;

  const canjeCompletadoActive = globalCycle?.lastStatus === 'CANJEADO';

  const earnedEntries: LoyaltyHistoryEntry[] = completedAppointments.map((a) => ({
    id: `EARN-${a.id}`,
    date: a.date || new Date(a.createdAt).toISOString().slice(0, 10),
    title: a.service,
    points: calculatePointsForServiceAmount(a.amount || 0),
    type: 'EARNED',
    detail: globalArchived.has(a.id)
      ? 'Servicio completado (ciclo anterior)'
      : 'Servicio completado'
  }));

  const pendingEntries: LoyaltyHistoryEntry[] = pendingAppointments.map((a) => ({
    id: `PEND-${a.id}`,
    date: a.date || new Date(a.createdAt).toISOString().slice(0, 10),
    title: a.service,
    points: calculatePointsForServiceAmount(a.amount || 0),
    type: 'PENDING',
    detail: `En espera (${a.status})`
  }));

  const redeemedEntries: LoyaltyHistoryEntry[] = vouchers.map((v) => ({
    id: `RED-${v.code}`,
    date: new Date(v.usedAt || v.createdAt).toISOString().slice(0, 10),
    title: `${v.label}${v.serviceTitle ? ` · ${v.serviceTitle}` : ''}`,
    points: v.pointsCost,
    type: 'REDEEMED',
    detail:
      v.status === 'CANJEADO' || v.used
        ? 'CANJEADO · Ciclo reiniciado por Admin'
        : 'Bono activo'
  }));

  const history = [...redeemedEntries, ...earnedEntries, ...pendingEntries].sort((a, b) =>
    b.date.localeCompare(a.date)
  );

  return {
    earnedPoints,
    pendingPoints,
    redeemedPoints,
    availablePoints,
    completedCount: completedAppointments.length,
    totalRedeemedCycles,
    tier,
    nextReward,
    progressToNextReward,
    firstRedemptionReady,
    canjeCompletadoActive,
    lastRedemptionAt,
    activeVouchers,
    usedVouchers,
    serviceBreakdown,
    history
  };
};

export const adminAdjustClientGlobalPoints = (
  client: ClientProfile,
  clientAppointments: Appointment[],
  targetPoints: number,
  catalog?: Record<string, CatalogItem>
): ClientProfile => {
  const safeTarget = Math.max(0, Math.round(targetPoints));
  const current = computeClientLoyaltySummary(client, clientAppointments, catalog);
  const cycles = { ...(client.loyaltyServiceCycles || {}) };
  const existingGlobal = cycles[GLOBAL_LOYALTY_KEY] || {
    serviceKey: GLOBAL_LOYALTY_KEY,
    serviceTitle: 'Cuenta Global',
    manualPoints: 0,
    redeemedCycles: 0,
    archivedAppointmentIds: []
  };

  const servicePointsSum = current.serviceBreakdown.reduce(
    (sum, s) => sum + s.currentPoints,
    0
  );
  cycles[GLOBAL_LOYALTY_KEY] = {
    ...existingGlobal,
    manualPoints: safeTarget - servicePointsSum,
    lastStatus: safeTarget >= LOYALTY_FIRST_REDEMPTION_POINTS ? 'LISTO_CANJE' : 'ACUMULANDO'
  };

  return {
    ...client,
    loyaltyPoints: safeTarget,
    loyaltyServiceCycles: cycles,
    updatedAt: Date.now()
  };
};

export const adminAdjustServicePoints = (
  client: ClientProfile,
  clientAppointments: Appointment[],
  serviceKey: string,
  serviceTitle: string,
  targetPoints: number,
  catalog?: Record<string, CatalogItem>
): ClientProfile => {
  const safeTarget = Math.max(0, Math.round(targetPoints));
  const current = computeClientLoyaltySummary(client, clientAppointments, catalog);
  const targetRow = current.serviceBreakdown.find((s) => s.serviceKey === serviceKey);
  const autoPts = targetRow?.autoPoints || 0;
  const cycles = { ...(client.loyaltyServiceCycles || {}) };
  const existing = cycles[serviceKey] || {
    serviceKey,
    serviceTitle,
    manualPoints: 0,
    redeemedCycles: 0,
    archivedAppointmentIds: []
  };

  cycles[serviceKey] = {
    ...existing,
    serviceTitle,
    manualPoints: safeTarget - autoPts,
    lastStatus: safeTarget >= LOYALTY_FIRST_REDEMPTION_POINTS ? 'LISTO_CANJE' : 'ACUMULANDO'
  };

  const updatedDraft: ClientProfile = {
    ...client,
    loyaltyServiceCycles: cycles,
    updatedAt: Date.now()
  };
  const nextSummary = computeClientLoyaltySummary(
    updatedDraft,
    clientAppointments,
    catalog
  );

  return {
    ...updatedDraft,
    loyaltyPoints: nextSummary.availablePoints
  };
};

export const adminRedeemAndResetService = (
  client: ClientProfile,
  clientAppointments: Appointment[],
  serviceKey: string,
  serviceTitle: string,
  catalog?: Record<string, CatalogItem>
): ClientProfile => {
  const summary = computeClientLoyaltySummary(client, clientAppointments, catalog);
  const row = summary.serviceBreakdown.find((s) => s.serviceKey === serviceKey);
  const pointsRedeemedNow = row?.currentPoints || 0;

  const matchingCompletedIds = clientAppointments
    .filter(
      (a) =>
        a.status === AppointmentStatus.COMPLETED &&
        (a.service_id || a.service || 'Servicio') === serviceKey
    )
    .map((a) => a.id);

  const cycles = { ...(client.loyaltyServiceCycles || {}) };
  const prevCycle = cycles[serviceKey] || {
    serviceKey,
    serviceTitle,
    manualPoints: 0,
    redeemedCycles: 0,
    archivedAppointmentIds: []
  };

  const mergedArchived = Array.from(
    new Set([...(prevCycle.archivedAppointmentIds || []), ...matchingCompletedIds])
  );

  cycles[serviceKey] = {
    serviceKey,
    serviceTitle,
    manualPoints: 0,
    redeemedCycles: (prevCycle.redeemedCycles || 0) + 1,
    lastRedeemedAt: Date.now(),
    lastStatus: 'CANJEADO',
    archivedAppointmentIds: mergedArchived
  };

  const redeemedVoucher: LoyaltyVoucher = {
    code: `CANJ-${generateId().slice(0, 5)}`,
    label: `Canjeado · ${serviceTitle}`,
    serviceKey,
    serviceTitle,
    pointsCost: pointsRedeemedNow || LOYALTY_FIRST_REDEMPTION_POINTS,
    discountAmount: 20000,
    status: 'CANJEADO',
    createdAt: Date.now(),
    used: true,
    usedAt: Date.now()
  };

  const updatedDraft: ClientProfile = {
    ...client,
    loyaltyPointsRedeemed: (client.loyaltyPointsRedeemed || 0) + pointsRedeemedNow,
    loyaltyVouchers: [redeemedVoucher, ...(client.loyaltyVouchers || [])],
    loyaltyServiceCycles: cycles,
    updatedAt: Date.now()
  };

  const nextSummary = computeClientLoyaltySummary(
    updatedDraft,
    clientAppointments,
    catalog
  );

  return {
    ...updatedDraft,
    loyaltyPoints: nextSummary.availablePoints
  };
};

export const adminRedeemAndResetClientAccount = (
  client: ClientProfile,
  clientAppointments: Appointment[],
  catalog?: Record<string, CatalogItem>
): ClientProfile => {
  const summary = computeClientLoyaltySummary(client, clientAppointments, catalog);
  const pointsRedeemedNow = summary.availablePoints;

  const allCompletedIds = clientAppointments
    .filter((a) => a.status === AppointmentStatus.COMPLETED)
    .map((a) => a.id);

  const cycles: Record<string, LoyaltyServiceCycle> = {
    ...(client.loyaltyServiceCycles || {})
  };

  summary.serviceBreakdown.forEach((row) => {
    const prev = cycles[row.serviceKey];
    const svcCompletedIds = clientAppointments
      .filter(
        (a) =>
          a.status === AppointmentStatus.COMPLETED &&
          (a.service_id || a.service || 'Servicio') === row.serviceKey
      )
      .map((a) => a.id);

    cycles[row.serviceKey] = {
      serviceKey: row.serviceKey,
      serviceTitle: row.serviceTitle,
      manualPoints: 0,
      redeemedCycles: (prev?.redeemedCycles || 0) + (row.currentPoints > 0 ? 1 : 0),
      lastRedeemedAt: Date.now(),
      lastStatus: 'CANJEADO',
      archivedAppointmentIds: Array.from(
        new Set([...(prev?.archivedAppointmentIds || []), ...svcCompletedIds])
      )
    };
  });

  const prevGlobal = cycles[GLOBAL_LOYALTY_KEY];
  cycles[GLOBAL_LOYALTY_KEY] = {
    serviceKey: GLOBAL_LOYALTY_KEY,
    serviceTitle: 'Cuenta Global',
    manualPoints: 0,
    redeemedCycles: (prevGlobal?.redeemedCycles || 0) + 1,
    lastRedeemedAt: Date.now(),
    lastStatus: 'CANJEADO',
    archivedAppointmentIds: Array.from(
      new Set([...(prevGlobal?.archivedAppointmentIds || []), ...allCompletedIds])
    )
  };

  const redeemedVoucher: LoyaltyVoucher = {
    code: `CANJ-${generateId().slice(0, 5)}`,
    label: 'Primer Canje Completado · Cuenta Reiniciada',
    serviceTitle: 'Todos los servicios',
    pointsCost: pointsRedeemedNow || LOYALTY_FIRST_REDEMPTION_POINTS,
    discountAmount: 20000,
    status: 'CANJEADO',
    createdAt: Date.now(),
    used: true,
    usedAt: Date.now()
  };

  return {
    ...client,
    loyaltyPoints: 0,
    loyaltyPointsRedeemed: (client.loyaltyPointsRedeemed || 0) + pointsRedeemedNow,
    loyaltyVouchers: [redeemedVoucher, ...(client.loyaltyVouchers || [])],
    loyaltyServiceCycles: cycles,
    updatedAt: Date.now()
  };
};

export const freezeClientLoyaltySnapshot = (
  client: Partial<ClientProfile> & Pick<ClientProfile, 'id' | 'fullName' | 'phone'>,
  clientAppointments: Appointment[],
  catalog?: Record<string, CatalogItem>
): ClientProfile => {
  const summary = computeClientLoyaltySummary(client, clientAppointments, catalog);
  const cycles: Record<string, LoyaltyServiceCycle> = {
    ...(client.loyaltyServiceCycles || {})
  };

  summary.serviceBreakdown.forEach((row) => {
    const prev = cycles[row.serviceKey];
    cycles[row.serviceKey] = {
      serviceKey: row.serviceKey,
      serviceTitle: row.serviceTitle,
      manualPoints: row.currentPoints,
      redeemedCycles: prev?.redeemedCycles ?? row.redeemedCycles,
      lastRedeemedAt: prev?.lastRedeemedAt ?? row.lastRedeemedAt,
      lastStatus: prev?.lastStatus || row.status,
      archivedAppointmentIds: []
    };
  });

  const prevGlobal = cycles[GLOBAL_LOYALTY_KEY];
  if (prevGlobal) {
    cycles[GLOBAL_LOYALTY_KEY] = {
      ...prevGlobal,
      archivedAppointmentIds: []
    };
  }

  return {
    totalVisits: client.totalVisits ?? 0,
    totalSpent: client.totalSpent ?? 0,
    createdAt: client.createdAt ?? Date.now(),
    ...client,
    loyaltyPoints: summary.availablePoints,
    loyaltyPointsRedeemed: summary.redeemedPoints,
    loyaltyVouchers: client.loyaltyVouchers || [],
    loyaltyServiceCycles: cycles,
    updatedAt: Date.now()
  };
};

export const adminToggleCanjeCompletado = (
  client: ClientProfile,
  clientAppointments: Appointment[],
  activate: boolean,
  catalog?: Record<string, CatalogItem>
): {
  updatedClient: ClientProfile;
  deductedPoints: number;
  redemptionDateStr: string;
  changed: boolean;
} => {
  const summary = computeClientLoyaltySummary(client, clientAppointments, catalog);
  const now = Date.now();
  const redemptionDateStr = new Date(now).toLocaleDateString('es-ES', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric'
  });

  const cycles: Record<string, LoyaltyServiceCycle> = {
    ...(client.loyaltyServiceCycles || {})
  };
  const prevGlobal = cycles[GLOBAL_LOYALTY_KEY] || {
    serviceKey: GLOBAL_LOYALTY_KEY,
    serviceTitle: 'Cuenta Global',
    manualPoints: 0,
    redeemedCycles: 0,
    archivedAppointmentIds: []
  };

  if (!activate) {
    cycles[GLOBAL_LOYALTY_KEY] = {
      ...prevGlobal,
      lastStatus:
        summary.availablePoints >= LOYALTY_FIRST_REDEMPTION_POINTS
          ? 'LISTO_CANJE'
          : 'ACUMULANDO'
    };

    return {
      updatedClient: {
        ...client,
        loyaltyServiceCycles: cycles,
        updatedAt: now
      },
      deductedPoints: 0,
      redemptionDateStr: summary.lastRedemptionAt
        ? new Date(summary.lastRedemptionAt).toLocaleDateString('es-ES', {
            day: '2-digit',
            month: '2-digit',
            year: 'numeric'
          })
        : redemptionDateStr,
      changed: true
    };
  }

  const pointsToDeduct =
    summary.availablePoints >= LOYALTY_FIRST_REDEMPTION_POINTS
      ? LOYALTY_FIRST_REDEMPTION_POINTS
      : Math.max(0, summary.availablePoints);
  const remainder = Math.max(0, summary.availablePoints - pointsToDeduct);

  if (remainder === 0) {
    const allCompletedIds = clientAppointments
      .filter((a) => a.status === AppointmentStatus.COMPLETED)
      .map((a) => a.id);

    summary.serviceBreakdown.forEach((row) => {
      const prev = cycles[row.serviceKey];
      const svcCompletedIds = clientAppointments
        .filter(
          (a) =>
            a.status === AppointmentStatus.COMPLETED &&
            (a.service_id || a.service || 'Servicio') === row.serviceKey
        )
        .map((a) => a.id);

      cycles[row.serviceKey] = {
        serviceKey: row.serviceKey,
        serviceTitle: row.serviceTitle,
        manualPoints: 0,
        redeemedCycles: (prev?.redeemedCycles || 0) + (row.currentPoints > 0 ? 1 : 0),
        lastRedeemedAt: now,
        lastStatus: 'CANJEADO',
        archivedAppointmentIds: Array.from(
          new Set([...(prev?.archivedAppointmentIds || []), ...svcCompletedIds])
        )
      };
    });

    cycles[GLOBAL_LOYALTY_KEY] = {
      serviceKey: GLOBAL_LOYALTY_KEY,
      serviceTitle: 'Cuenta Global',
      manualPoints: 0,
      redeemedCycles: (prevGlobal.redeemedCycles || 0) + 1,
      lastRedeemedAt: now,
      lastStatus: 'CANJEADO',
      archivedAppointmentIds: Array.from(
        new Set([...(prevGlobal.archivedAppointmentIds || []), ...allCompletedIds])
      )
    };
  } else {
    const servicePointsSum = summary.serviceBreakdown.reduce(
      (sum, row) => sum + row.currentPoints,
      0
    );
    cycles[GLOBAL_LOYALTY_KEY] = {
      ...prevGlobal,
      manualPoints: remainder - servicePointsSum,
      redeemedCycles: (prevGlobal.redeemedCycles || 0) + 1,
      lastRedeemedAt: now,
      lastStatus: 'CANJEADO'
    };
  }

  const redeemedVoucher: LoyaltyVoucher = {
    code: `CANJ-${generateId().slice(0, 5)}`,
    label: `Canje Completado (${redemptionDateStr})`,
    serviceTitle: 'Cuenta General',
    pointsCost: pointsToDeduct,
    discountAmount: 20000,
    status: 'CANJEADO',
    createdAt: now,
    used: true,
    usedAt: now
  };

  const updatedClient: ClientProfile = {
    ...client,
    loyaltyPoints: remainder,
    loyaltyPointsRedeemed: (client.loyaltyPointsRedeemed || 0) + pointsToDeduct,
    loyaltyVouchers: [redeemedVoucher, ...(client.loyaltyVouchers || [])],
    loyaltyServiceCycles: cycles,
    updatedAt: now
  };

  return {
    updatedClient,
    deductedPoints: pointsToDeduct,
    redemptionDateStr,
    changed: true
  };
};

