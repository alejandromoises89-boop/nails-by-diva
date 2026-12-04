import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Cell
} from 'recharts';
import {
  Users,
  Award,
  Clock,
  DollarSign,
  CheckCircle2,
  Plus,
  Edit2,
  Trash2,
  X,
  UserCheck,
  History
} from 'lucide-react';
import {
  Appointment,
  AppointmentStatus,
  CatalogItem,
  StaffMember
} from '../types';
import { formatCurrency, generateId } from '../utils';

interface StaffPerformanceProps {
  appointments: Appointment[];
  staffMembers: StaffMember[];
  catalog: Record<string, CatalogItem>;
  onSaveStaffMember?: (member: StaffMember) => Promise<void> | void;
  onDeleteStaffMember?: (id: string) => Promise<void> | void;
  onDeleteStaffHistory?: (staffId: string, staffName?: string) => Promise<void> | void;
  onDeleteAppointment?: (id: string) => Promise<void> | void;
  onAssignAppointmentStaff?: (
    appointmentId: string,
    staffId?: string,
    staffName?: string,
    durationMinutes?: number
  ) => Promise<void> | void;
}

interface StaffMetricsRow {
  id: string;
  name: string;
  role: string;
  specialty?: string;
  active: boolean;
  isUnassigned?: boolean;
  appointmentsList: Appointment[];
  totalAppointments: number;
  completedCount: number;
  confirmedCount: number;
  cancelledCount: number;
  completionRate: number;
  avgDurationMinutes: number;
  totalRevenue: number;
  avgTicket: number;
}

const CHART_COLORS = ['#2C241B', '#D4AF37', '#8C6D46', '#5D534A', '#AA8C2C', '#B89B72'];

const StaffPerformance: React.FC<StaffPerformanceProps> = ({
  appointments = [],
  staffMembers = [],
  catalog = {},
  onSaveStaffMember,
  onDeleteStaffMember,
  onDeleteStaffHistory,
  onDeleteAppointment,
  onAssignAppointmentStaff
}) => {
  const [periodFilter, setPeriodFilter] = useState<'all' | 'month' | '30d'>('all');
  const [chartMetric, setChartMetric] = useState<'revenue' | 'completion' | 'duration'>('revenue');
  const [editingStaff, setEditingStaff] = useState<Partial<StaffMember> | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [inspectingRowId, setInspectingRowId] = useState<string | null>(null);
  const [confirmClearHistoryId, setConfirmClearHistoryId] = useState<string | null>(null);
  const [confirmDeleteAptId, setConfirmDeleteAptId] = useState<string | null>(null);

  const resolveAppointmentDuration = (apt: Appointment): number => {
    if (apt.serviceDurationMinutes && apt.serviceDurationMinutes > 0) {
      return apt.serviceDurationMinutes;
    }
    if (apt.service_id && catalog[apt.service_id]?.durationMinutes) {
      return catalog[apt.service_id].durationMinutes!;
    }
    const byTitle = (Object.values(catalog) as CatalogItem[]).find(
      (c) => c.title.toLowerCase() === (apt.service || '').toLowerCase()
    );
    return byTitle?.durationMinutes || 90;
  };

  const filteredAppointments = useMemo(() => {
    if (periodFilter === 'all') return appointments;
    const now = new Date();
    const currentMonthPrefix = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(
      2,
      '0'
    )}`;
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(now.getDate() - 30);

    return appointments.filter((apt) => {
      if (!apt.date) return false;
      if (periodFilter === 'month') {
        return apt.date.startsWith(currentMonthPrefix);
      }
      const d = new Date(`${apt.date}T00:00:00`);
      return !Number.isNaN(d.getTime()) && d >= thirtyDaysAgo;
    });
  }, [appointments, periodFilter]);

  const { rows, unassignedAppointments, studioTotals } = useMemo(() => {
    const staffMap = new Map<string, Appointment[]>();
    staffMembers.forEach((m) => staffMap.set(m.id, []));

    const unassigned: Appointment[] = [];

    filteredAppointments.forEach((apt) => {
      if (apt.staffId && staffMap.has(apt.staffId)) {
        staffMap.get(apt.staffId)!.push(apt);
      } else if (apt.staffName) {
        const matchByName = staffMembers.find(
          (m) => m.name.toLowerCase() === apt.staffName!.toLowerCase()
        );
        if (matchByName) {
          staffMap.get(matchByName.id)!.push(apt);
        } else {
          unassigned.push(apt);
        }
      } else {
        unassigned.push(apt);
      }
    });

    const buildMetrics = (
      id: string,
      name: string,
      role: string,
      specialty: string | undefined,
      active: boolean,
      list: Appointment[],
      isUnassigned = false
    ): StaffMetricsRow => {
      const totalAppointments = list.length;
      const completed = list.filter((a) => a.status === AppointmentStatus.COMPLETED);
      const confirmed = list.filter((a) => a.status === AppointmentStatus.CONFIRMED);
      const cancelled = list.filter((a) => a.status === AppointmentStatus.CANCELLED);

      const completionDenominator = Math.max(0, totalAppointments);
      const completionRate =
        completionDenominator > 0
          ? Math.round((completed.length / completionDenominator) * 100)
          : 0;

      const durationPool = list.filter((a) => a.status !== AppointmentStatus.CANCELLED);
      const avgDurationMinutes =
        durationPool.length > 0
          ? Math.round(
              durationPool.reduce((sum, a) => sum + resolveAppointmentDuration(a), 0) /
                durationPool.length
            )
          : 0;

      const billable = list.filter(
        (a) =>
          a.status === AppointmentStatus.COMPLETED ||
          a.status === AppointmentStatus.CONFIRMED
      );
      const totalRevenue = billable.reduce((sum, a) => sum + (a.amount || 0), 0);
      const avgTicket = billable.length > 0 ? Math.round(totalRevenue / billable.length) : 0;

      return {
        id,
        name,
        role,
        specialty,
        active,
        isUnassigned,
        appointmentsList: list,
        totalAppointments,
        completedCount: completed.length,
        confirmedCount: confirmed.length,
        cancelledCount: cancelled.length,
        completionRate,
        avgDurationMinutes,
        totalRevenue,
        avgTicket
      };
    };

    const computedRows: StaffMetricsRow[] = staffMembers.map((m) =>
      buildMetrics(
        m.id,
        m.name,
        m.role,
        m.specialty,
        m.active,
        staffMap.get(m.id) || [],
        false
      )
    );

    if (unassigned.length > 0) {
      computedRows.push(
        buildMetrics(
          '__UNASSIGNED__',
          'Sin técnico asignado',
          'Citas previas o sin asignar',
          'Asigna un especialista desde la lista inferior o en Agenda',
          true,
          unassigned,
          true
        )
      );
    }

    const totalRevenueAll = computedRows.reduce((sum, r) => sum + r.totalRevenue, 0);
    const totalAptsAll = filteredAppointments.length;
    const totalCompletedAll = filteredAppointments.filter(
      (a) => a.status === AppointmentStatus.COMPLETED
    ).length;
    const avgCompletionAll =
      totalAptsAll > 0 ? Math.round((totalCompletedAll / totalAptsAll) * 100) : 0;

    const activeDurationPool = filteredAppointments.filter(
      (a) => a.status !== AppointmentStatus.CANCELLED
    );
    const avgDurationAll =
      activeDurationPool.length > 0
        ? Math.round(
            activeDurationPool.reduce(
              (sum, a) => sum + resolveAppointmentDuration(a),
              0
            ) / activeDurationPool.length
          )
        : 0;

    const topPerformer =
      computedRows
        .filter((r) => !r.isUnassigned)
        .slice()
        .sort((a, b) => b.totalRevenue - a.totalRevenue || b.completedCount - a.completedCount)[0] ||
      null;

    return {
      rows: computedRows,
      unassignedAppointments: unassigned,
      studioTotals: {
        totalRevenueAll,
        avgCompletionAll,
        avgDurationAll,
        totalCompletedAll,
        totalAptsAll,
        topPerformer
      }
    };
  }, [filteredAppointments, staffMembers, catalog]);

  const chartData = useMemo(() => {
    return rows.map((r) => ({
      name: r.name.length > 16 ? `${r.name.slice(0, 15)}…` : r.name,
      fullName: r.name,
      revenue: r.totalRevenue,
      completion: r.completionRate,
      duration: r.avgDurationMinutes,
      citas: r.totalAppointments
    }));
  }, [rows]);

  const formatCompactCurrency = (value: number) => {
    if (Math.abs(value) >= 1_000_000) {
      return `${(value / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
    }
    if (Math.abs(value) >= 1_000) {
      return `${Math.round(value / 1_000)}k`;
    }
    return `${value}`;
  };

  return (
    <div className="space-y-6 animate-in slide-in-from-bottom-5">
      {/* Encabezado y controles */}
      <div className="bg-white p-6 md:p-7 rounded-[2rem] border border-brand-200 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-[0.2em] text-gold-600">
            Control de Equipo & Productividad
          </span>
          <h3 className="font-serif text-3xl text-brand-900 mt-1">
            Rendimiento del Personal
          </h3>
          <p className="text-xs text-brand-400 mt-1">
            Tasas de finalización, duración promedio por servicio e ingresos generados por cada técnico.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex bg-brand-50 p-1 rounded-xl border border-brand-200">
            {(
              [
                { id: 'all', label: 'Todo' },
                { id: 'month', label: 'Este Mes' },
                { id: '30d', label: '30 Días' }
              ] as const
            ).map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setPeriodFilter(p.id)}
                className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-all ${
                  periodFilter === p.id
                    ? 'bg-brand-900 text-white shadow-sm'
                    : 'text-brand-400 hover:text-brand-900'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          {onSaveStaffMember && (
            <button
              type="button"
              onClick={() =>
                setEditingStaff({
                  name: '',
                  role: 'Técnica de Uñas',
                  specialty: '',
                  active: true
                })
              }
              className="flex items-center gap-2 px-5 py-3 bg-brand-900 text-white rounded-xl text-xs font-semibold hover:bg-black transition-colors shadow-sm"
            >
              <Plus className="w-4 h-4 text-gold-400" /> Agregar Técnico
            </button>
          )}
        </div>
      </div>

      {/* KPIs globales del personal */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-brand-900 text-white p-6 rounded-3xl shadow-sm">
          <div className="flex items-center justify-between text-xs text-gold-400 font-semibold uppercase tracking-wider">
            <span>Ingresos del Equipo</span>
            <DollarSign className="w-4 h-4" />
          </div>
          <p className="font-mono tabular-nums text-2xl sm:text-3xl font-bold mt-2">
            {formatCurrency(studioTotals.totalRevenueAll)}
          </p>
          <p className="text-xs text-brand-200 mt-1">
            Citas confirmadas y completadas
          </p>
        </div>

        <div className="bg-white p-6 rounded-3xl border border-brand-200 shadow-sm">
          <div className="flex items-center justify-between text-xs text-brand-400 font-semibold uppercase tracking-wider">
            <span>Finalización Promedio</span>
            <CheckCircle2 className="w-4 h-4 text-green-600" />
          </div>
          <p className="font-mono tabular-nums text-2xl sm:text-3xl font-bold text-brand-900 mt-2">
            {studioTotals.avgCompletionAll}%
          </p>
          <p className="text-xs text-brand-400 mt-1 font-mono tabular-nums">
            {studioTotals.totalCompletedAll} de {studioTotals.totalAptsAll} citas completadas
          </p>
        </div>

        <div className="bg-white p-6 rounded-3xl border border-brand-200 shadow-sm">
          <div className="flex items-center justify-between text-xs text-brand-400 font-semibold uppercase tracking-wider">
            <span>Duración Promedio</span>
            <Clock className="w-4 h-4 text-gold-600" />
          </div>
          <p className="font-mono tabular-nums text-2xl sm:text-3xl font-bold text-brand-900 mt-2">
            {studioTotals.avgDurationAll} min
          </p>
          <p className="text-xs text-brand-400 mt-1">
            Tiempo medio por servicio activo
          </p>
        </div>

        <div className="bg-white p-6 rounded-3xl border border-brand-200 shadow-sm">
          <div className="flex items-center justify-between text-xs text-brand-400 font-semibold uppercase tracking-wider">
            <span>Líder en Ingresos</span>
            <Award className="w-4 h-4 text-gold-600" />
          </div>
          <p className="font-serif text-2xl font-bold text-brand-900 mt-2 truncate">
            {studioTotals.topPerformer?.name || 'Sin datos'}
          </p>
          <p className="text-xs text-gold-700 font-mono tabular-nums font-semibold mt-1">
            {studioTotals.topPerformer
              ? `${formatCurrency(studioTotals.topPerformer.totalRevenue)} · ${studioTotals.topPerformer.completionRate}% fin.`
              : 'Asigna turnos para medir'}
          </p>
        </div>
      </div>

      {/* Gráfico comparativo Recharts */}
      <div className="bg-white p-6 md:p-7 rounded-[2rem] border border-brand-200 shadow-sm space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h4 className="font-serif text-2xl text-brand-900">
              Comparativa por Técnico
            </h4>
            <p className="text-xs text-brand-400">
              Visualización directa del desempeño por especialista
            </p>
          </div>
          <div className="flex flex-wrap bg-brand-50 p-1 rounded-xl border border-brand-200 gap-1">
            {(
              [
                { id: 'revenue', label: 'Ingresos' },
                { id: 'completion', label: 'Finalización (%)' },
                { id: 'duration', label: 'Duración (min)' }
              ] as const
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setChartMetric(m.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                  chartMetric === m.id
                    ? 'bg-brand-900 text-white shadow-sm'
                    : 'text-brand-400 hover:text-brand-900'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>

        {chartData.length === 0 ? (
          <div className="h-64 flex flex-col items-center justify-center text-brand-400">
            <Users className="w-8 h-8 mb-2 opacity-40" />
            <p className="text-sm font-serif italic">No hay personal ni citas registradas aún.</p>
          </div>
        ) : (
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 10, right: 20, left: 0, bottom: 10 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E8DFD1" vertical={false} />
                <XAxis
                  dataKey="name"
                  tick={{ fill: '#5D534A', fontSize: 12 }}
                  axisLine={{ stroke: '#D7C4B0' }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: '#5D534A', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(val) =>
                    chartMetric === 'revenue'
                      ? formatCompactCurrency(Number(val))
                      : chartMetric === 'completion'
                      ? `${val}%`
                      : `${val}m`
                  }
                />
                <Tooltip
                  cursor={{ fill: '#FAF9F6' }}
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null;
                    const item = payload[0].payload;
                    return (
                      <div className="bg-white border border-brand-200 rounded-2xl p-3.5 shadow-lg text-xs space-y-1">
                        <p className="font-serif text-base font-bold text-brand-900">
                          {item.fullName}
                        </p>
                        <p className="text-brand-800 font-mono tabular-nums">
                          Ingresos: <strong>{formatCurrency(item.revenue)}</strong>
                        </p>
                        <p className="text-brand-800 font-mono tabular-nums">
                          Finalización: <strong>{item.completion}%</strong> ({item.citas} citas)
                        </p>
                        <p className="text-brand-800 font-mono tabular-nums">
                          Duración media: <strong>{item.duration} min</strong>
                        </p>
                      </div>
                    );
                  }}
                />
                <Bar
                  dataKey={chartMetric}
                  radius={[10, 10, 0, 0]}
                  maxBarSize={56}
                >
                  {chartData.map((_, idx) => (
                    <Cell
                      key={`staff-bar-${idx}`}
                      fill={CHART_COLORS[idx % CHART_COLORS.length]}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* Tabla detallada por técnico */}
      <div className="bg-white rounded-[2rem] border border-brand-200 shadow-sm overflow-hidden">
        <div className="px-6 py-5 border-b border-brand-100 flex items-center justify-between">
          <div>
            <h4 className="font-serif text-2xl text-brand-900">
              Desglose por Miembro del Personal
            </h4>
            <p className="text-xs text-brand-400">
              Métricas individuales actualizadas automáticamente según estado y duración de cada cita.
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-brand-50 text-[11px] font-bold uppercase tracking-wider text-brand-400 border-b border-brand-100">
                <th className="py-3.5 px-5">Técnico / Especialidad</th>
                <th className="py-3.5 px-4 text-right">Citas</th>
                <th className="py-3.5 px-4">Tasa de Finalización</th>
                <th className="py-3.5 px-4 text-right">Duración Prom.</th>
                <th className="py-3.5 px-4 text-right">Ingresos Generados</th>
                <th className="py-3.5 px-5 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-brand-100 text-sm">
              {rows.map((row) => {
                const rawMember = staffMembers.find((m) => m.id === row.id);
                return (
                  <tr
                    key={row.id}
                    className={`hover:bg-brand-50/70 transition-colors ${
                      !row.active ? 'opacity-60' : ''
                    }`}
                  >
                    <td className="py-4 px-5">
                      <div className="flex items-center gap-3">
                        <div
                          className={`w-10 h-10 rounded-xl flex items-center justify-center font-serif font-bold text-base shrink-0 ${
                            row.isUnassigned
                              ? 'bg-amber-50 text-amber-800 border border-amber-200'
                              : 'bg-brand-900 text-gold-400'
                          }`}
                        >
                          {row.name.charAt(0).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-brand-900 truncate">
                              {row.name}
                            </span>
                            {!row.isUnassigned && (
                              <span
                                className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                                  row.active
                                    ? 'bg-green-100 text-green-700'
                                    : 'bg-gray-100 text-gray-600'
                                }`}
                              >
                                {row.active ? 'Activo' : 'Pausado'}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-brand-400 truncate">
                            {row.role}
                            {row.specialty ? ` · ${row.specialty}` : ''}
                          </p>
                        </div>
                      </div>
                    </td>

                    <td className="py-4 px-4 text-right font-mono tabular-nums">
                      <div className="font-bold text-brand-900">{row.totalAppointments}</div>
                      <div className="text-[11px] text-brand-400">
                        {row.completedCount} fin · {row.confirmedCount} conf
                        {row.cancelledCount > 0 ? ` · ${row.cancelledCount} canc` : ''}
                      </div>
                    </td>

                    <td className="py-4 px-4 min-w-[160px]">
                      <div className="flex items-center justify-between text-xs mb-1.5">
                        <span className="font-mono tabular-nums font-bold text-brand-900">
                          {row.completionRate}%
                        </span>
                        <span className="text-[11px] text-brand-400 font-mono tabular-nums">
                          {row.completedCount}/{row.totalAppointments}
                        </span>
                      </div>
                      <div className="h-2 bg-brand-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-gold-500 rounded-full transition-all"
                          style={{ width: `${row.completionRate}%` }}
                        />
                      </div>
                    </td>

                    <td className="py-4 px-4 text-right font-mono tabular-nums font-bold text-brand-900">
                      {row.avgDurationMinutes > 0 ? `${row.avgDurationMinutes} min` : '—'}
                    </td>

                    <td className="py-4 px-4 text-right font-mono tabular-nums">
                      <div className="font-bold text-brand-900">
                        {formatCurrency(row.totalRevenue)}
                      </div>
                      {row.avgTicket > 0 && (
                        <div className="text-[11px] text-brand-400">
                          Ticket: {formatCurrency(row.avgTicket)}
                        </div>
                      )}
                    </td>

                    <td className="py-4 px-5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {(onDeleteStaffHistory || onDeleteAppointment) && (
                          <button
                            type="button"
                            onClick={() => {
                              setInspectingRowId(row.id);
                              setConfirmClearHistoryId(null);
                              setConfirmDeleteAptId(null);
                            }}
                            className="px-2.5 py-2 bg-brand-50 border border-brand-200 text-brand-900 rounded-lg hover:bg-brand-100 transition-colors text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap"
                            title="Ver o borrar historial de prueba"
                          >
                            <History className="w-3.5 h-3.5 text-gold-600" /> Historial
                          </button>
                        )}
                        {rawMember && (
                          <>
                            {onSaveStaffMember && (
                              <button
                                type="button"
                                onClick={() => setEditingStaff(rawMember)}
                                className="p-2 bg-brand-50 text-brand-900 rounded-lg hover:bg-brand-200 transition-colors"
                                title="Editar técnico"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {onDeleteStaffMember &&
                              (confirmDeleteId === rawMember.id ? (
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await onDeleteStaffMember(rawMember.id);
                                    setConfirmDeleteId(null);
                                  }}
                                  className="px-2.5 py-1.5 bg-red-600 text-white rounded-lg text-[10px] font-bold"
                                >
                                  Confirmar
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(rawMember.id)}
                                  className="p-2 bg-red-50 text-red-600 rounded-lg hover:bg-red-600 hover:text-white transition-colors"
                                  title="Eliminar técnico"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              ))}
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Asignación rápida para citas sin técnico asignado */}
      {unassignedAppointments.length > 0 &&
        staffMembers.length > 0 &&
        onAssignAppointmentStaff && (
          <div className="bg-amber-50/70 border border-amber-200 rounded-[2rem] p-6 space-y-4">
            <div className="flex items-center gap-3">
              <UserCheck className="w-5 h-5 text-amber-800 shrink-0" />
              <div>
                <h4 className="font-serif text-xl text-brand-900">
                  Citas Pendientes de Asignar Técnico ({unassignedAppointments.length})
                </h4>
                <p className="text-xs text-brand-800">
                  Asigna rápidamente estas citas a un miembro del personal para reflejarlas en sus métricas.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-72 overflow-y-auto pr-1">
              {unassignedAppointments.slice(0, 12).map((apt) => (
                <div
                  key={apt.id}
                  className="bg-white p-3.5 rounded-2xl border border-amber-200/80 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-xs text-brand-900 truncate">
                      {apt.clientName} · {apt.service}
                    </p>
                    <p className="text-[11px] font-mono tabular-nums text-brand-400">
                      {apt.date} {apt.time} hs · {formatCurrency(apt.amount || 0)}
                    </p>
                  </div>
                  <select
                    defaultValue=""
                    onChange={(e) => {
                      const picked = staffMembers.find((m) => m.id === e.target.value);
                      if (picked) {
                        onAssignAppointmentStaff(
                          apt.id,
                          picked.id,
                          picked.name,
                          resolveAppointmentDuration(apt)
                        );
                      }
                    }}
                    className="bg-brand-50 border border-brand-200 rounded-xl px-2.5 py-2 text-xs font-semibold text-brand-900 shrink-0"
                  >
                    <option value="">Asignar...</option>
                    {staffMembers
                      .filter((m) => m.active)
                      .map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name}
                        </option>
                      ))}
                  </select>
                </div>
              ))}
            </div>
          </div>
        )}

      {/* Modal Agregar / Editar Técnico */}
      {editingStaff && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center bg-brand-900/90 backdrop-blur-xl p-4">
          <div className="bg-white w-full max-w-md rounded-[2rem] shadow-2xl p-6 md:p-8 space-y-5 animate-in zoom-in duration-200">
            <div className="flex items-center justify-between border-b border-brand-100 pb-4">
              <h3 className="font-serif text-2xl text-brand-900">
                {editingStaff.id ? 'Editar Especialista' : 'Nuevo Miembro del Personal'}
              </h3>
              <button
                type="button"
                onClick={() => setEditingStaff(null)}
                className="p-2 text-brand-400 hover:text-brand-900"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-brand-400">
                  Nombre Completo *
                </label>
                <input
                  type="text"
                  placeholder="Ej: Sofía Benítez"
                  className="w-full bg-brand-50 border border-brand-200 p-3 rounded-xl font-semibold text-sm outline-none focus:border-brand-900"
                  value={editingStaff.name || ''}
                  onChange={(e) =>
                    setEditingStaff({ ...editingStaff, name: e.target.value })
                  }
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-brand-400">
                  Cargo / Rol *
                </label>
                <input
                  type="text"
                  placeholder="Ej: Especialista Senior en Gel"
                  className="w-full bg-brand-50 border border-brand-200 p-3 rounded-xl text-sm outline-none focus:border-brand-900"
                  value={editingStaff.role || ''}
                  onChange={(e) =>
                    setEditingStaff({ ...editingStaff, role: e.target.value })
                  }
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-brand-400">
                  Especialidades
                </label>
                <input
                  type="text"
                  placeholder="Ej: Soft Gel · Esculpidas · Nail Art"
                  className="w-full bg-brand-50 border border-brand-200 p-3 rounded-xl text-sm outline-none focus:border-brand-900"
                  value={editingStaff.specialty || ''}
                  onChange={(e) =>
                    setEditingStaff({ ...editingStaff, specialty: e.target.value })
                  }
                />
              </div>

              <label className="flex items-center gap-2.5 text-sm font-semibold text-brand-900 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={editingStaff.active !== false}
                  onChange={(e) =>
                    setEditingStaff({ ...editingStaff, active: e.target.checked })
                  }
                  className="w-4 h-4 accent-brand-900"
                />
                Disponible para recibir turnos
              </label>
            </div>

            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={() => setEditingStaff(null)}
                className="flex-1 py-3 bg-brand-50 rounded-xl font-semibold text-xs text-brand-900"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={!editingStaff.name?.trim()}
                onClick={async () => {
                  if (!onSaveStaffMember || !editingStaff.name?.trim()) return;
                  await onSaveStaffMember({
                    id: editingStaff.id || `STF-${generateId()}`,
                    name: editingStaff.name.trim(),
                    role: editingStaff.role?.trim() || 'Técnica de Uñas',
                    specialty: editingStaff.specialty?.trim() || undefined,
                    active: editingStaff.active !== false,
                    createdAt: editingStaff.createdAt || Date.now()
                  });
                  setEditingStaff(null);
                }}
                className="flex-1 py-3 bg-brand-900 text-white rounded-xl font-semibold text-xs hover:bg-black disabled:opacity-50"
              >
                Guardar Técnico
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Modal Historial y Borrado de Pruebas por Técnico */}
      {inspectingRowId && (() => {
        const targetRow = rows.find((r) => r.id === inspectingRowId);
        if (!targetRow) return null;
        return (
          <div className="fixed inset-0 z-[125] flex items-center justify-center bg-brand-900/90 backdrop-blur-xl p-4 overflow-y-auto">
            <div className="bg-white w-full max-w-2xl rounded-[2rem] shadow-2xl p-6 md:p-8 space-y-5 my-auto animate-in zoom-in duration-200">
              <div className="flex items-start justify-between gap-4 border-b border-brand-100 pb-4">
                <div>
                  <p className="text-xs font-semibold text-gold-600">
                    Historial de Turnos del Técnico
                  </p>
                  <h3 className="font-serif text-2xl text-brand-900">{targetRow.name}</h3>
                  <p className="text-xs text-brand-400 mt-0.5">
                    Elimina citas de prueba individuales o borra todo el historial sin entrar a Supabase.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setInspectingRowId(null)}
                  className="p-2 text-brand-400 hover:text-brand-900"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="max-h-[340px] overflow-y-auto space-y-2.5 pr-1">
                {targetRow.appointmentsList.length === 0 ? (
                  <p className="text-center py-10 text-xs text-brand-400">
                    No hay citas registradas para este especialista en este periodo.
                  </p>
                ) : (
                  targetRow.appointmentsList.map((apt) => (
                    <div
                      key={apt.id}
                      className="p-3.5 rounded-2xl bg-brand-50 border border-brand-200 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-brand-900 truncate">
                          {apt.clientName} · {apt.service}
                        </p>
                        <p className="text-[11px] font-mono tabular-nums text-brand-400">
                          {apt.date} {apt.time} hs · {apt.status} ·{' '}
                          {formatCurrency(apt.amount || 0)}
                        </p>
                      </div>
                      {onDeleteAppointment &&
                        (confirmDeleteAptId === apt.id ? (
                          <button
                            type="button"
                            onClick={async () => {
                              await onDeleteAppointment(apt.id);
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
                            title="Borrar cita de prueba"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        ))}
                    </div>
                  ))
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-brand-100">
                {!targetRow.isUnassigned &&
                  onDeleteStaffHistory &&
                  targetRow.appointmentsList.length > 0 &&
                  (confirmClearHistoryId === targetRow.id ? (
                    <button
                      type="button"
                      onClick={async () => {
                        await onDeleteStaffHistory(targetRow.id, targetRow.name);
                        setConfirmClearHistoryId(null);
                        setInspectingRowId(null);
                      }}
                      className="px-4 py-2.5 bg-red-600 text-white rounded-xl text-xs font-bold"
                    >
                      Confirmar Borrar Todo el Historial
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmClearHistoryId(targetRow.id)}
                      className="px-4 py-2.5 bg-red-50 text-red-700 rounded-xl text-xs font-bold hover:bg-red-100 flex items-center gap-1.5"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Borrar Todo el Historial de Prueba
                    </button>
                  ))}

                <button
                  type="button"
                  onClick={() => setInspectingRowId(null)}
                  className="px-5 py-2.5 bg-brand-900 text-white rounded-xl text-xs font-semibold ml-auto"
                >
                  Cerrar
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};

export default StaffPerformance;
