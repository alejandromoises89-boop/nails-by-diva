import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  Cell
} from 'recharts';
import {
  TrendingUp,
  TrendingDown,
  BarChart3,
  CalendarCheck,
  Award,
  Download,
  FileText
} from 'lucide-react';
import {
  Appointment,
  AppointmentStatus,
  AppSettings,
  CatalogItem,
  Expense
} from '../types';
import {
  formatCurrency,
  generateTimeSlots,
  exportAppointmentsToPDF,
  exportMonthlyRevenueToPDF,
  MonthlyRevenueReportRow,
  ServiceRevenueReportRow
} from '../utils';

interface AnalyticsDashboardProps {
  appointments: Appointment[];
  expenses: Expense[];
  catalog: Record<string, CatalogItem>;
  settings: AppSettings;
}

const WEEKDAY_LABELS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
const SERVICE_BAR_COLORS = ['#2C241B', '#D4AF37', '#8C6D46', '#5D534A', '#AA8C2C', '#B89B72'];

const AnalyticsDashboard: React.FC<AnalyticsDashboardProps> = ({
  appointments = [],
  expenses = [],
  catalog = {},
  settings
}) => {
  const [chartType, setChartType] = useState<'area' | 'bar'>('area');
  const [chartRange, setChartRange] = useState<'6m' | '12m' | 'all'>('all');
  const [serviceMetric, setServiceMetric] = useState<'bookings' | 'revenue'>('bookings');
  const [occupancyView, setOccupancyView] = useState<'hourly' | 'weekday'>('hourly');
  const [exportMonth, setExportMonth] = useState<string>('all');

  const availableMonths = useMemo(() => {
    const keys = new Set<string>();
    appointments.forEach((a) => {
      if (a.date && a.date.length >= 7) keys.add(a.date.slice(0, 7));
    });
    expenses.forEach((e) => {
      if (e.date && e.date.length >= 7) keys.add(e.date.slice(0, 7));
    });
    return Array.from(keys)
      .sort((a, b) => b.localeCompare(a))
      .map((key) => {
        const [yearStr, monthStr] = key.split('-');
        const d = new Date(Number(yearStr), Number(monthStr) - 1, 1);
        const raw = d.toLocaleDateString('es-ES', { month: 'long', year: 'numeric' });
        return {
          key,
          label: raw.charAt(0).toUpperCase() + raw.slice(1)
        };
      });
  }, [appointments, expenses]);

  const formatCompactCurrency = (value: number) => {
    if (Math.abs(value) >= 1_000_000) {
      return `${(value / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
    }
    if (Math.abs(value) >= 1_000) {
      return `${Math.round(value / 1_000)}k`;
    }
    return `${value}`;
  };

  const financialSummary = useMemo(() => {
    const confirmedOrCompleted = appointments.filter(
      (a) =>
        a.status === AppointmentStatus.CONFIRMED ||
        a.status === AppointmentStatus.COMPLETED
    );
    const income = confirmedOrCompleted.reduce((sum, a) => sum + (a.amount || 0), 0);
    const totalExpenses = expenses.reduce((sum, e) => sum + (e.amount || 0), 0);
    const net = income - totalExpenses;
    const margin = income > 0 ? Math.round((net / income) * 100) : 0;

    return {
      income,
      totalExpenses,
      net,
      margin,
      confirmedCount: confirmedOrCompleted.length
    };
  }, [appointments, expenses]);

  const monthlyFinancialData = useMemo(() => {
    const monthlyMap = new Map<
      string,
      { ingresos: number; egresos: number; citas: number }
    >();

    appointments.forEach((a) => {
      if (
        a.status !== AppointmentStatus.COMPLETED &&
        a.status !== AppointmentStatus.CONFIRMED
      ) {
        return;
      }
      if (!a.date || a.date.length < 7) return;
      const key = a.date.slice(0, 7);
      const current = monthlyMap.get(key) || { ingresos: 0, egresos: 0, citas: 0 };
      current.ingresos += a.amount || 0;
      current.citas += 1;
      monthlyMap.set(key, current);
    });

    expenses.forEach((e) => {
      if (!e.date || e.date.length < 7) return;
      const key = e.date.slice(0, 7);
      const current = monthlyMap.get(key) || { ingresos: 0, egresos: 0, citas: 0 };
      current.egresos += e.amount || 0;
      monthlyMap.set(key, current);
    });

    const sortedKeys = Array.from(monthlyMap.keys()).sort((a, b) => a.localeCompare(b));
    const slicedKeys =
      chartRange === '6m'
        ? sortedKeys.slice(-6)
        : chartRange === '12m'
        ? sortedKeys.slice(-12)
        : sortedKeys;

    return slicedKeys.map((key) => {
      const [yearStr, monthStr] = key.split('-');
      const d = new Date(Number(yearStr), Number(monthStr) - 1, 1);
      const shortMonth = d.toLocaleDateString('es-ES', { month: 'short' }).replace('.', '');
      const label = `${
        shortMonth.charAt(0).toUpperCase() + shortMonth.slice(1)
      } ${yearStr.slice(-2)}`;
      const fullLabel = d.toLocaleDateString('es-ES', {
        month: 'long',
        year: 'numeric'
      });
      const entry = monthlyMap.get(key)!;
      const utilidad = entry.ingresos - entry.egresos;
      const margin =
        entry.ingresos > 0 ? Math.round((utilidad / entry.ingresos) * 100) : 0;

      return {
        monthKey: key,
        label,
        fullLabel: fullLabel.charAt(0).toUpperCase() + fullLabel.slice(1),
        ingresos: entry.ingresos,
        egresos: entry.egresos,
        utilidad,
        citas: entry.citas,
        margin
      };
    });
  }, [appointments, expenses, chartRange]);

  const popularServicesData = useMemo(() => {
    const activeAppointments = appointments.filter(
      (a) => a.status !== AppointmentStatus.CANCELLED
    );
    const serviceMap = new Map<
      string,
      { name: string; bookings: number; revenue: number }
    >();

    activeAppointments.forEach((a) => {
      const resolvedTitle =
        (a.service_id && catalog[a.service_id]?.title) || a.service || 'Otro servicio';
      const entry = serviceMap.get(resolvedTitle) || {
        name: resolvedTitle,
        bookings: 0,
        revenue: 0
      };
      entry.bookings += 1;
      if (
        a.status === AppointmentStatus.CONFIRMED ||
        a.status === AppointmentStatus.COMPLETED
      ) {
        entry.revenue += a.amount || 0;
      }
      serviceMap.set(resolvedTitle, entry);
    });

    const totalBookings = activeAppointments.length;
    const rows = Array.from(serviceMap.values()).map((item) => ({
      ...item,
      shortName: item.name.length > 20 ? `${item.name.slice(0, 18)}…` : item.name,
      share: totalBookings > 0 ? Math.round((item.bookings / totalBookings) * 100) : 0
    }));

    return rows
      .sort((a, b) =>
        serviceMetric === 'bookings' ? b.bookings - a.bookings : b.revenue - a.revenue
      )
      .slice(0, 8);
  }, [appointments, catalog, serviceMetric]);

  const topService = useMemo(() => {
    if (popularServicesData.length === 0) {
      return { name: 'Sin datos', bookings: 0, share: 0 };
    }
    const sortedByBookings = [...popularServicesData].sort(
      (a, b) => b.bookings - a.bookings
    );
    return sortedByBookings[0];
  }, [popularServicesData]);

  const occupancyAnalytics = useMemo(() => {
    const interval = settings.slotInterval === 60 ? 60 : 90;
    const dailySlots = generateTimeSlots(interval);
    const slotsPerDay = dailySlots.length;

    const activeAppointments = appointments.filter(
      (a) => a.status !== AppointmentStatus.CANCELLED
    );
    const cancelledCount = appointments.filter(
      (a) => a.status === AppointmentStatus.CANCELLED
    ).length;
    const completedCount = appointments.filter(
      (a) => a.status === AppointmentStatus.COMPLETED
    ).length;

    const uniqueActiveDates = Array.from(
      new Set(activeAppointments.map((a) => a.date).filter(Boolean))
    );
    const activeDaysCount = Math.max(uniqueActiveDates.length, 1);
    const capacitySlots = activeDaysCount * slotsPerDay;
    const overallRate =
      activeAppointments.length > 0
        ? Math.min(100, Math.round((activeAppointments.length / capacitySlots) * 100))
        : 0;

    // Occupancy rate per time slot across active scheduled days
    const hourlyData = dailySlots.map((slot) => {
      const count = activeAppointments.filter((a) => a.time === slot).length;
      const rate =
        activeAppointments.length > 0
          ? Math.min(100, Math.round((count / activeDaysCount) * 100))
          : 0;
      return {
        label: `${slot}`,
        reservas: count,
        tasa: rate
      };
    });

    // Occupancy rate by weekday (Lun..Sáb + Dom if any bookings)
    const weekdayDayCounts = new Map<number, Set<string>>();
    const weekdayBookingCounts = new Map<number, number>();

    activeAppointments.forEach((a) => {
      if (!a.date) return;
      const d = new Date(`${a.date}T00:00:00`);
      if (Number.isNaN(d.getTime())) return;
      const dayIdx = d.getDay();
      weekdayBookingCounts.set(dayIdx, (weekdayBookingCounts.get(dayIdx) || 0) + 1);
      if (!weekdayDayCounts.has(dayIdx)) {
        weekdayDayCounts.set(dayIdx, new Set());
      }
      weekdayDayCounts.get(dayIdx)!.add(a.date);
    });

    const orderedDays = [1, 2, 3, 4, 5, 6, 0].filter(
      (dayIdx) => dayIdx !== 0 || (weekdayBookingCounts.get(0) || 0) > 0
    );

    const weekdayData = orderedDays.map((dayIdx) => {
      const bookings = weekdayBookingCounts.get(dayIdx) || 0;
      const distinctDates = Math.max(weekdayDayCounts.get(dayIdx)?.size || 1, 1);
      const dayCapacity = distinctDates * slotsPerDay;
      const rate = bookings > 0 ? Math.min(100, Math.round((bookings / dayCapacity) * 100)) : 0;
      return {
        label: WEEKDAY_LABELS[dayIdx],
        reservas: bookings,
        tasa: rate
      };
    });

    return {
      slotsPerDay,
      activeDaysCount,
      capacitySlots,
      activeCount: activeAppointments.length,
      completedCount,
      cancelledCount,
      overallRate,
      hourlyData,
      weekdayData
    };
  }, [appointments, settings.slotInterval]);

  const handleExportAppointmentsPdf = () => {
    exportAppointmentsToPDF(appointments, exportMonth);
  };

  const handleExportMonthlyRevenuePdf = () => {
    const scopedAppointments =
      exportMonth === 'all'
        ? appointments
        : appointments.filter((a) => a.date?.startsWith(exportMonth));
    const scopedExpenses =
      exportMonth === 'all'
        ? expenses
        : expenses.filter((e) => e.date?.startsWith(exportMonth));

    const confirmedOrCompleted = scopedAppointments.filter(
      (a) =>
        a.status === AppointmentStatus.CONFIRMED ||
        a.status === AppointmentStatus.COMPLETED
    );
    const income = confirmedOrCompleted.reduce((sum, a) => sum + (a.amount || 0), 0);
    const totalExpenses = scopedExpenses.reduce((sum, e) => sum + (e.amount || 0), 0);
    const net = income - totalExpenses;
    const margin = income > 0 ? Math.round((net / income) * 100) : 0;

    // Build full monthly rows across all months or filtered month
    const monthBucket = new Map<
      string,
      { ingresos: number; egresos: number; citas: number }
    >();
    scopedAppointments.forEach((a) => {
      if (
        a.status !== AppointmentStatus.CONFIRMED &&
        a.status !== AppointmentStatus.COMPLETED
      ) {
        return;
      }
      if (!a.date || a.date.length < 7) return;
      const key = a.date.slice(0, 7);
      const cur = monthBucket.get(key) || { ingresos: 0, egresos: 0, citas: 0 };
      cur.ingresos += a.amount || 0;
      cur.citas += 1;
      monthBucket.set(key, cur);
    });
    scopedExpenses.forEach((e) => {
      if (!e.date || e.date.length < 7) return;
      const key = e.date.slice(0, 7);
      const cur = monthBucket.get(key) || { ingresos: 0, egresos: 0, citas: 0 };
      cur.egresos += e.amount || 0;
      monthBucket.set(key, cur);
    });

    const monthlyRows: MonthlyRevenueReportRow[] = Array.from(monthBucket.keys())
      .sort((a, b) => a.localeCompare(b))
      .map((key) => {
        const [yearStr, monthStr] = key.split('-');
        const d = new Date(Number(yearStr), Number(monthStr) - 1, 1);
        const fullLabel = d.toLocaleDateString('es-ES', {
          month: 'long',
          year: 'numeric'
        });
        const entry = monthBucket.get(key)!;
        const utilidad = entry.ingresos - entry.egresos;
        return {
          monthKey: key,
          fullLabel: fullLabel.charAt(0).toUpperCase() + fullLabel.slice(1),
          citas: entry.citas,
          ingresos: entry.ingresos,
          egresos: entry.egresos,
          utilidad,
          margin: entry.ingresos > 0 ? Math.round((utilidad / entry.ingresos) * 100) : 0
        };
      });

    const activeScoped = scopedAppointments.filter(
      (a) => a.status !== AppointmentStatus.CANCELLED
    );
    const srvMap = new Map<string, { name: string; bookings: number; revenue: number }>();
    activeScoped.forEach((a) => {
      const title =
        (a.service_id && catalog[a.service_id]?.title) || a.service || 'Otro servicio';
      const entry = srvMap.get(title) || { name: title, bookings: 0, revenue: 0 };
      entry.bookings += 1;
      if (
        a.status === AppointmentStatus.CONFIRMED ||
        a.status === AppointmentStatus.COMPLETED
      ) {
        entry.revenue += a.amount || 0;
      }
      srvMap.set(title, entry);
    });

    const serviceBreakdown: ServiceRevenueReportRow[] = Array.from(srvMap.values())
      .map((s) => ({
        ...s,
        share: activeScoped.length > 0 ? Math.round((s.bookings / activeScoped.length) * 100) : 0
      }))
      .sort((a, b) => b.revenue - a.revenue || b.bookings - a.bookings);

    const periodLabel =
      exportMonth === 'all'
        ? 'Todo el período'
        : availableMonths.find((m) => m.key === exportMonth)?.label || exportMonth;

    exportMonthlyRevenueToPDF(
      monthlyRows,
      {
        income,
        expenses: totalExpenses,
        net,
        margin,
        confirmedCount: confirmedOrCompleted.length
      },
      serviceBreakdown,
      periodLabel
    );
  };

  return (
    <div className="space-y-8 animate-in slide-in-from-bottom-4 duration-300">
      {/* Barra Contable de Exportación a PDF */}
      <div className="bg-white p-5 md:p-6 rounded-3xl border border-brand-200 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-gold-600 mb-0.5">
            Reportes Contables en PDF
          </p>
          <h3 className="font-serif text-xl md:text-2xl text-brand-900">
            Exportación para Contabilidad
          </h3>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            aria-label="Filtrar mes para exportación PDF"
            value={exportMonth}
            onChange={(e) => setExportMonth(e.target.value)}
            className="bg-brand-50 border border-brand-200 px-3.5 py-2.5 rounded-xl text-xs font-semibold text-brand-900 outline-none focus:border-brand-900"
          >
            <option value="all">Todo el historial</option>
            {availableMonths.map((m) => (
              <option key={m.key} value={m.key}>
                {m.label}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={handleExportAppointmentsPdf}
            className="px-4 py-2.5 bg-brand-50 border border-brand-200 text-brand-900 rounded-xl text-xs font-semibold hover:bg-brand-100 transition-colors flex items-center gap-2 whitespace-nowrap shrink-0"
          >
            <FileText className="w-4 h-4 text-gold-600" />
            Exportar Citas (PDF)
          </button>

          <button
            type="button"
            onClick={handleExportMonthlyRevenuePdf}
            className="px-4 py-2.5 bg-brand-900 text-white rounded-xl text-xs font-semibold hover:bg-black transition-colors flex items-center gap-2 whitespace-nowrap shrink-0"
          >
            <Download className="w-4 h-4 text-gold-400" />
            Reporte de Ingresos Mensual (PDF)
          </button>
        </div>
      </div>

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-6 rounded-3xl border border-brand-200 flex flex-col justify-between">
          <div className="flex items-center justify-between text-xs font-semibold text-brand-400">
            <span>Ingresos Brutos</span>
            <TrendingUp className="w-4 h-4 text-green-600" />
          </div>
          <p className="text-2xl xl:text-3xl font-mono tabular-nums font-bold text-green-700 mt-3">
            {formatCurrency(financialSummary.income)}
          </p>
          <p className="text-xs text-brand-400 mt-2">
            {financialSummary.confirmedCount} citas confirmadas o finalizadas
          </p>
        </div>

        <div className="bg-brand-900 p-6 rounded-3xl text-white flex flex-col justify-between">
          <div className="flex items-center justify-between text-xs font-semibold text-gold-400">
            <span>Utilidad Neta</span>
            <span className="font-mono tabular-nums">{financialSummary.margin}%</span>
          </div>
          <p
            className={`text-2xl xl:text-3xl font-mono tabular-nums font-bold mt-3 ${
              financialSummary.net < 0 ? 'text-red-300' : 'text-white'
            }`}
          >
            {formatCurrency(financialSummary.net)}
          </p>
          <p className="text-xs text-brand-200/80 mt-2 font-mono tabular-nums">
            Egresos: {formatCurrency(financialSummary.totalExpenses)}
          </p>
        </div>

        <div className="bg-white p-6 rounded-3xl border border-brand-200 flex flex-col justify-between">
          <div className="flex items-center justify-between text-xs font-semibold text-brand-400">
            <span>Tasa de Ocupación</span>
            <CalendarCheck className="w-4 h-4 text-gold-600" />
          </div>
          <p className="text-2xl xl:text-3xl font-mono tabular-nums font-bold text-brand-900 mt-3">
            {occupancyAnalytics.overallRate}%
          </p>
          <p className="text-xs text-brand-400 mt-2 font-mono tabular-nums">
            {occupancyAnalytics.activeCount} / {occupancyAnalytics.capacitySlots} cupos en{' '}
            {occupancyAnalytics.activeDaysCount} días
          </p>
        </div>

        <div className="bg-white p-6 rounded-3xl border border-brand-200 flex flex-col justify-between">
          <div className="flex items-center justify-between text-xs font-semibold text-brand-400">
            <span>Servicio Más Popular</span>
            <Award className="w-4 h-4 text-gold-600" />
          </div>
          <p className="font-serif text-xl xl:text-2xl text-brand-900 mt-3 truncate">
            {topService.name}
          </p>
          <p className="text-xs text-brand-400 mt-2 font-mono tabular-nums">
            {topService.bookings} reservas · {topService.share}% del total
          </p>
        </div>
      </div>

      {/* Ingresos Mensuales vs Egresos */}
      <div className="bg-white p-6 md:p-8 rounded-3xl border border-brand-200 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold text-gold-600 mb-1">
              Evolución Financiera
            </p>
            <h3 className="font-serif text-2xl md:text-3xl text-brand-900 text-balance">
              Ingresos y Egresos Mensuales
            </h3>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex bg-brand-50 p-1 rounded-xl border border-brand-200">
              {(['6m', '12m', 'all'] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setChartRange(r)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    chartRange === r
                      ? 'bg-brand-900 text-white'
                      : 'text-brand-800 hover:text-brand-900'
                  }`}
                >
                  {r === 'all' ? 'Todo' : r.toUpperCase()}
                </button>
              ))}
            </div>

            <div className="flex bg-brand-50 p-1 rounded-xl border border-brand-200">
              <button
                type="button"
                onClick={() => setChartType('area')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                  chartType === 'area'
                    ? 'bg-gold-500 text-white'
                    : 'text-brand-800 hover:text-brand-900'
                }`}
              >
                <TrendingUp className="w-3.5 h-3.5" /> Área
              </button>
              <button
                type="button"
                onClick={() => setChartType('bar')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                  chartType === 'bar'
                    ? 'bg-gold-500 text-white'
                    : 'text-brand-800 hover:text-brand-900'
                }`}
              >
                <BarChart3 className="w-3.5 h-3.5" /> Barras
              </button>
            </div>
          </div>
        </div>

        {monthlyFinancialData.length === 0 ? (
          <div className="h-[300px] flex flex-col items-center justify-center bg-brand-50/60 rounded-2xl border border-dashed border-brand-200 text-center p-6">
            <BarChart3 className="w-9 h-9 text-brand-300 mb-3" />
            <p className="font-serif text-lg text-brand-800">
              Sin movimientos mensuales registrados
            </p>
            <p className="text-xs text-brand-400 mt-1">
              Confirma citas o registra gastos para visualizar los ingresos por mes.
            </p>
          </div>
        ) : (
          <div className="h-[320px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              {chartType === 'area' ? (
                <AreaChart
                  data={monthlyFinancialData}
                  margin={{ top: 10, right: 12, left: 0, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="analyticsIncomeGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#D4AF37" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#D4AF37" stopOpacity={0.02} />
                    </linearGradient>
                    <linearGradient id="analyticsExpenseGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#DC2626" stopOpacity={0.25} />
                      <stop offset="95%" stopColor="#DC2626" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#EADFD0" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: '#5D534A', fontSize: 11, fontWeight: 600 }}
                    axisLine={{ stroke: '#DCC8B3' }}
                    tickLine={false}
                  />
                  <YAxis
                    tickFormatter={formatCompactCurrency}
                    tick={{ fill: '#5D534A', fontSize: 11, fontWeight: 600 }}
                    axisLine={false}
                    tickLine={false}
                    width={52}
                  />
                  <Tooltip
                    content={({ active, payload }) => {
                      if (!active || !payload || !payload.length) return null;
                      const row = payload[0].payload;
                      return (
                        <div className="bg-brand-900 text-white p-4 rounded-2xl border border-gold-500/30 min-w-[210px] space-y-2">
                          <div className="flex items-center justify-between border-b border-white/10 pb-2">
                            <span className="font-serif text-sm text-gold-400">
                              {row.fullLabel}
                            </span>
                            <span className="text-xs font-mono tabular-nums text-brand-200">
                              {row.citas} citas
                            </span>
                          </div>
                          <div className="flex justify-between items-center text-xs">
                            <span className="text-gold-400">Ingresos</span>
                            <span className="font-mono tabular-nums font-bold">
                              {formatCurrency(row.ingresos)}
                            </span>
                          </div>
                          <div className="flex justify-between items-center text-xs">
                            <span className="text-red-300">Egresos</span>
                            <span className="font-mono tabular-nums font-bold">
                              {formatCurrency(row.egresos)}
                            </span>
                          </div>
                          <div className="flex justify-between items-center text-xs pt-2 border-t border-white/10">
                            <span className="text-brand-200">Utilidad</span>
                            <span
                              className={`font-mono tabular-nums font-bold ${
                                row.utilidad >= 0 ? 'text-green-400' : 'text-red-400'
                              }`}
                            >
                              {formatCurrency(row.utilidad)}
                            </span>
                          </div>
                        </div>
                      );
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '10px' }} />
                  <Area
                    type="monotone"
                    dataKey="ingresos"
                    name="Ingresos"
                    stroke="#D4AF37"
                    strokeWidth={3}
                    fillOpacity={1}
                    fill="url(#analyticsIncomeGrad)"
                    dot={{ r: 4, fill: '#D4AF37', strokeWidth: 2, stroke: '#fff' }}
                    activeDot={{ r: 6 }}
                  />
                  <Area
                    type="monotone"
                    dataKey="egresos"
                    name="Egresos"
                    stroke="#DC2626"
                    strokeWidth={2.5}
                    fillOpacity={1}
                    fill="url(#analyticsExpenseGrad)"
                    dot={{ r: 4, fill: '#DC2626', strokeWidth: 2, stroke: '#fff' }}
                    activeDot={{ r: 6 }}
                  />
                </AreaChart>
              ) : (
                <BarChart
                  data={monthlyFinancialData}
                  margin={{ top: 10, right: 12, left: 0, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#EADFD0" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: '#5D534A', fontSize: 11, fontWeight: 600 }}
                    axisLine={{ stroke: '#DCC8B3' }}
                    tickLine={false}
                  />
                  <YAxis
                    tickFormatter={formatCompactCurrency}
                    tick={{ fill: '#5D534A', fontSize: 11, fontWeight: 600 }}
                    axisLine={false}
                    tickLine={false}
                    width={52}
                  />
                  <Tooltip
                    content={({ active, payload }) => {
                      if (!active || !payload || !payload.length) return null;
                      const row = payload[0].payload;
                      return (
                        <div className="bg-brand-900 text-white p-4 rounded-2xl border border-gold-500/30 min-w-[210px] space-y-2">
                          <div className="flex items-center justify-between border-b border-white/10 pb-2">
                            <span className="font-serif text-sm text-gold-400">
                              {row.fullLabel}
                            </span>
                            <span className="text-xs font-mono tabular-nums text-brand-200">
                              {row.citas} citas
                            </span>
                          </div>
                          <div className="flex justify-between items-center text-xs">
                            <span className="text-gold-400">Ingresos</span>
                            <span className="font-mono tabular-nums font-bold">
                              {formatCurrency(row.ingresos)}
                            </span>
                          </div>
                          <div className="flex justify-between items-center text-xs">
                            <span className="text-red-300">Egresos</span>
                            <span className="font-mono tabular-nums font-bold">
                              {formatCurrency(row.egresos)}
                            </span>
                          </div>
                          <div className="flex justify-between items-center text-xs pt-2 border-t border-white/10">
                            <span className="text-brand-200">Utilidad</span>
                            <span
                              className={`font-mono tabular-nums font-bold ${
                                row.utilidad >= 0 ? 'text-green-400' : 'text-red-400'
                              }`}
                            >
                              {formatCurrency(row.utilidad)}
                            </span>
                          </div>
                        </div>
                      );
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '10px' }} />
                  <Bar
                    dataKey="ingresos"
                    name="Ingresos"
                    fill="#2C241B"
                    radius={[8, 8, 0, 0]}
                    maxBarSize={36}
                  />
                  <Bar
                    dataKey="egresos"
                    name="Egresos"
                    fill="#DC2626"
                    radius={[8, 8, 0, 0]}
                    maxBarSize={36}
                  />
                </BarChart>
              )}
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* Servicios Más Populares + Tasa de Ocupación de Citas */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Servicios Más Populares */}
        <div className="lg:col-span-6 bg-white p-6 md:p-8 rounded-3xl border border-brand-200 flex flex-col justify-between space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-gold-600 mb-1">
                Demanda de Catálogo
              </p>
              <h3 className="font-serif text-2xl text-brand-900">
                Servicios Más Populares
              </h3>
            </div>
            <div className="flex bg-brand-50 p-1 rounded-xl border border-brand-200 self-start sm:self-auto">
              <button
                type="button"
                onClick={() => setServiceMetric('bookings')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  serviceMetric === 'bookings'
                    ? 'bg-brand-900 text-white'
                    : 'text-brand-800 hover:text-brand-900'
                }`}
              >
                Reservas
              </button>
              <button
                type="button"
                onClick={() => setServiceMetric('revenue')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  serviceMetric === 'revenue'
                    ? 'bg-brand-900 text-white'
                    : 'text-brand-800 hover:text-brand-900'
                }`}
              >
                Ingresos
              </button>
            </div>
          </div>

          {popularServicesData.length === 0 ? (
            <div className="h-[280px] flex flex-col items-center justify-center bg-brand-50/60 rounded-2xl border border-dashed border-brand-200 text-center p-6">
              <Award className="w-8 h-8 text-brand-300 mb-2" />
              <p className="text-sm text-brand-800 font-medium">
                Aún no hay reservas activas para rankear servicios
              </p>
            </div>
          ) : (
            <div className="h-[290px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={popularServicesData}
                  layout="vertical"
                  margin={{ top: 4, right: 20, left: 10, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#EADFD0" horizontal={false} />
                  <XAxis
                    type="number"
                    allowDecimals={false}
                    tickFormatter={(val) =>
                      serviceMetric === 'revenue' ? formatCompactCurrency(val) : `${val}`
                    }
                    tick={{ fill: '#5D534A', fontSize: 11, fontWeight: 600 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    type="category"
                    dataKey="shortName"
                    width={126}
                    tick={{ fill: '#2C241B', fontSize: 11, fontWeight: 600 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    content={({ active, payload }) => {
                      if (!active || !payload || !payload.length) return null;
                      const item = payload[0].payload;
                      return (
                        <div className="bg-brand-900 text-white p-3.5 rounded-xl border border-gold-500/30 space-y-1.5 text-xs min-w-[190px]">
                          <p className="font-serif text-sm text-gold-400">{item.name}</p>
                          <div className="flex justify-between">
                            <span className="text-brand-200">Reservas</span>
                            <span className="font-mono tabular-nums font-bold">
                              {item.bookings} ({item.share}%)
                            </span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-brand-200">Facturado</span>
                            <span className="font-mono tabular-nums font-bold">
                              {formatCurrency(item.revenue)}
                            </span>
                          </div>
                        </div>
                      );
                    }}
                  />
                  <Bar
                    dataKey={serviceMetric}
                    name={serviceMetric === 'bookings' ? 'Reservas' : 'Ingresos'}
                    radius={[0, 8, 8, 0]}
                    maxBarSize={24}
                  >
                    {popularServicesData.map((entry, idx) => (
                      <Cell
                        key={entry.name}
                        fill={SERVICE_BAR_COLORS[idx % SERVICE_BAR_COLORS.length]}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Tasa de Ocupación de Citas */}
        <div className="lg:col-span-6 bg-white p-6 md:p-8 rounded-3xl border border-brand-200 flex flex-col justify-between space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-gold-600 mb-1">
                Capacidad de Agenda · {occupancyAnalytics.slotsPerDay} turnos/día
              </p>
              <h3 className="font-serif text-2xl text-brand-900">
                Tasa de Ocupación de Citas
              </h3>
            </div>
            <div className="flex bg-brand-50 p-1 rounded-xl border border-brand-200 self-start sm:self-auto">
              <button
                type="button"
                onClick={() => setOccupancyView('hourly')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  occupancyView === 'hourly'
                    ? 'bg-brand-900 text-white'
                    : 'text-brand-800 hover:text-brand-900'
                }`}
              >
                Por Horario
              </button>
              <button
                type="button"
                onClick={() => setOccupancyView('weekday')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  occupancyView === 'weekday'
                    ? 'bg-brand-900 text-white'
                    : 'text-brand-800 hover:text-brand-900'
                }`}
              >
                Por Día
              </button>
            </div>
          </div>

          <div className="h-[250px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={
                  occupancyView === 'hourly'
                    ? occupancyAnalytics.hourlyData
                    : occupancyAnalytics.weekdayData
                }
                margin={{ top: 8, right: 12, left: -12, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#EADFD0" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: '#5D534A', fontSize: 11, fontWeight: 600 }}
                  axisLine={{ stroke: '#DCC8B3' }}
                  tickLine={false}
                />
                <YAxis
                  domain={[0, 100]}
                  tickFormatter={(v) => `${v}%`}
                  tick={{ fill: '#5D534A', fontSize: 11, fontWeight: 600 }}
                  axisLine={false}
                  tickLine={false}
                  width={44}
                />
                <Tooltip
                  content={({ active, payload }) => {
                    if (!active || !payload || !payload.length) return null;
                    const row = payload[0].payload;
                    return (
                      <div className="bg-brand-900 text-white p-3.5 rounded-xl border border-gold-500/30 space-y-1 text-xs min-w-[175px]">
                        <p className="font-serif text-sm text-gold-400">
                          {occupancyView === 'hourly'
                            ? `Horario ${row.label} hs`
                            : `Día ${row.label}`}
                        </p>
                        <div className="flex justify-between">
                          <span className="text-brand-200">Ocupación</span>
                          <span className="font-mono tabular-nums font-bold">
                            {row.tasa}%
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-brand-200">Citas activas</span>
                          <span className="font-mono tabular-nums font-bold">
                            {row.reservas}
                          </span>
                        </div>
                      </div>
                    );
                  }}
                />
                <Bar
                  dataKey="tasa"
                  name="Ocupación %"
                  fill="#D4AF37"
                  radius={[8, 8, 0, 0]}
                  maxBarSize={32}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-brand-100 text-xs text-brand-800">
            <span className="font-mono tabular-nums">
              Activas: <strong>{occupancyAnalytics.activeCount}</strong> · Finalizadas:{' '}
              <strong>{occupancyAnalytics.completedCount}</strong>
            </span>
            <span className="font-mono tabular-nums text-brand-400">
              Canceladas: {occupancyAnalytics.cancelledCount}
            </span>
          </div>
        </div>
      </div>

      {/* Tabla Detalle Mensual */}
      {monthlyFinancialData.length > 0 && (
        <div className="bg-white p-6 md:p-8 rounded-3xl border border-brand-200 overflow-hidden">
          <h4 className="font-serif text-xl text-brand-900 mb-4">Detalle Mensual</h4>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-brand-200 text-xs font-semibold text-brand-400">
                  <th className="py-3 pr-4">Mes</th>
                  <th className="py-3 px-4 text-right">Citas</th>
                  <th className="py-3 px-4 text-right">Ingresos</th>
                  <th className="py-3 px-4 text-right">Egresos</th>
                  <th className="py-3 px-4 text-right">Utilidad Neta</th>
                  <th className="py-3 pl-4 text-right">Margen</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-brand-100 text-xs">
                {monthlyFinancialData
                  .slice()
                  .reverse()
                  .map((row) => (
                    <tr
                      key={row.monthKey}
                      className="hover:bg-brand-50/70 transition-colors"
                    >
                      <td className="py-3.5 pr-4 font-semibold text-brand-900">
                        {row.fullLabel}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-brand-800">
                        {row.citas}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums font-bold text-green-700">
                        {formatCurrency(row.ingresos)}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums font-bold text-red-600">
                        {formatCurrency(row.egresos)}
                      </td>
                      <td
                        className={`py-3.5 px-4 text-right font-mono tabular-nums font-bold ${
                          row.utilidad >= 0 ? 'text-brand-900' : 'text-red-600'
                        }`}
                      >
                        {formatCurrency(row.utilidad)}
                      </td>
                      <td className="py-3.5 pl-4 text-right font-mono tabular-nums">
                        <span
                          className={`inline-flex items-center gap-1 font-bold ${
                            row.margin >= 0 ? 'text-green-700' : 'text-red-600'
                          }`}
                        >
                          {row.margin >= 0 ? (
                            <TrendingUp className="w-3.5 h-3.5" />
                          ) : (
                            <TrendingDown className="w-3.5 h-3.5" />
                          )}
                          {row.margin}%
                        </span>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};

export default AnalyticsDashboard;
