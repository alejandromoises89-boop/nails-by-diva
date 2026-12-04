
import { Appointment, AppointmentStatus, Expense } from './types';
import { BUSINESS_PHONE } from './constants';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';

export const generateId = (): string => {
  return Math.random().toString(36).substring(2, 8).toUpperCase();
};

export const formatCurrency = (amount: number): string => {
  return new Intl.NumberFormat('es-PY', {
    style: 'currency',
    currency: 'PYG',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0
  }).format(amount);
};

export const formatDate = (dateString: string): string => {
  if (!dateString) return '';
  const date = new Date(dateString + 'T00:00:00');
  return new Intl.DateTimeFormat('es-ES', {
    weekday: 'long',
    day: 'numeric',
    month: 'long'
  }).format(date);
};

export const generateTimeSlots = (interval: 60 | 90 = 90): string[] => {
  const slots: string[] = [];
  let currentHour = 8;
  let currentMinute = 0;

  while (currentHour < 21 || (currentHour === 21 && currentMinute === 0)) {
    const time = `${currentHour.toString().padStart(2, '0')}:${currentMinute.toString().padStart(2, '0')}`;
    slots.push(time);
    
    currentMinute += interval;
    if (currentMinute >= 60) {
      currentHour += Math.floor(currentMinute / 60);
      currentMinute %= 60;
    }
  }
  return slots;
};

/**
 * Sincroniza una cita con Google Sheets mediante un Webhook de Apps Script.
 * Se utiliza 'no-cors' para evitar errores de preflight y asegurar el envío a Google Macros.
 */
export const syncToGoogleSheets = async (webhookUrl: string, appointment: Appointment): Promise<boolean> => {
  if (!webhookUrl || !webhookUrl.startsWith('http')) return false;
  
  try {
    const payload = {
      id: appointment.id,
      clientName: appointment.clientName,
      phone: appointment.phone,
      service: appointment.service,
      date: appointment.date,
      time: appointment.time,
      amount: appointment.amount || 0,
      paymentMethod: appointment.paymentMethod,
      status: appointment.status,
      timestamp: new Date().toLocaleString('es-PY')
    };

    // Usar 'text/plain' con 'no-cors' es la forma más efectiva de enviar datos
    // a Google Apps Script sin disparar errores de seguridad del navegador.
    await fetch(webhookUrl, {
      method: 'POST',
      mode: 'no-cors',
      cache: 'no-cache',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      body: JSON.stringify(payload),
    });
    
    return true; 
  } catch (error) {
    console.error('Error syncing to Google Sheets:', error);
    return false;
  }
};

export const sanitizeWhatsAppPhone = (raw: string): string => {
  const digits = (raw || '').replace(/\D/g, '');
  if (digits.startsWith('09') && digits.length >= 9) {
    return `595${digits.slice(1)}`;
  }
  return digits || BUSINESS_PHONE;
};

export const generateWhatsAppReminderLink = (apt: Appointment): string => {
  const text = `Hola ${apt.clientName}, te recordamos tu cita en Nails by Diva.\n\nServicio: ${apt.service}\nFecha: ${formatDate(apt.date)} (${apt.date})\nHora: ${apt.time} hs\n\nPor favor confírmanos tu asistencia. ¡Te esperamos!`;
  const phone = sanitizeWhatsAppPhone(apt.phone);
  return `https://api.whatsapp.com/send?phone=${phone}&text=${encodeURIComponent(text)}`;
};

export const generateWhatsAppLink = (
  apt: Appointment,
  isReminder: boolean = false,
  overrideStatus?: AppointmentStatus,
  businessPhone?: string
): string => {
  if (isReminder) {
    return generateWhatsAppReminderLink(apt);
  }

  let text = "";
  const status = overrideStatus || apt.status;

  if (status === AppointmentStatus.CONFIRMED) {
    text = `✅ *¡TU PAGO HA SIDO CONFIRMADO!* ✅\n\nHola ${apt.clientName}! Hemos validado tu reserva #${apt.id}.\n\n💅 *Servicio:* ${apt.service}\n📅 *Fecha:* ${formatDate(apt.date)}\n⏰ *Hora:* ${apt.time} hs\n\n📍 *Lugar:* Avenida Colón, Ciudad del Este.\n\n¡Prepárate para brillar! 🌸`;
  } else if (status === AppointmentStatus.COMPLETED) {
    text = `🌸 *¡GRACIAS POR TU VISITA!* 🌸\n\nHola ${apt.clientName}! Tus uñas quedaron increíbles ✨. ¡Vuelve pronto!\n\nNo olvides calificarnos en nuestra web 💖`;
  } else if (status === AppointmentStatus.IN_REVIEW) {
    text = `🧐 *PAGO EN REVISIÓN* 🧐\n\nHola ${apt.clientName}! Estamos verificando el comprobante de tu reserva #${apt.id}. Te avisaremos en cuanto el sistema lo confirme ✨.`;
  } else {
    text = `👋 ¡Hola Diva! Acabo de reservar un turno.\n\n🆔 *Orden:* #${apt.id}\n👤 *Cliente:* ${apt.clientName}\n💅 *Servicio:* ${apt.service}\n📅 *Fecha:* ${apt.date}\n⏰ *Hora:* ${apt.time} hs\n💰 *Pago:* ${apt.paymentMethod}\n\nEspero tu respuesta ✨`;
  }

  const useClientPhone = status === AppointmentStatus.CONFIRMED || status === AppointmentStatus.COMPLETED || status === AppointmentStatus.IN_REVIEW;
  const phone = sanitizeWhatsAppPhone(useClientPhone ? apt.phone : (businessPhone || BUSINESS_PHONE));
  return `https://api.whatsapp.com/send?phone=${phone}&text=${encodeURIComponent(text)}`;
};

export const compressImage = (file: File): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = (event) => {
      const img = new Image();
      img.src = event.target?.result as string;
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const MAX_WIDTH = 800;
        const scaleSize = Math.min(1, MAX_WIDTH / img.width);
        canvas.width = Math.round(img.width * scaleSize);
        canvas.height = Math.round(img.height * scaleSize);
        const ctx = canvas.getContext('2d');
        ctx?.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.75));
      };
    };
    reader.onerror = reject;
  });
};

export const exportToPDF = (
  incomeData: Appointment[],
  expenseData: Expense[],
  startDate: string,
  endDate: string,
  stats: { income: number; expenses: number; net: number }
) => {
  const doc = new jsPDF();
  doc.setFillColor(44, 36, 27);
  doc.rect(0, 0, 210, 40, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(22);
  doc.text('NAILS by Diva', 14, 25);
  doc.setFontSize(10);
  doc.text('REPORTE FINANCIERO', 14, 33);
  
  doc.setTextColor(44, 36, 27);
  doc.setFontSize(12);
  doc.text(`Periodo: ${startDate} al ${endDate}`, 14, 50);
  
  doc.setDrawColor(212, 175, 55);
  doc.rect(14, 55, 182, 35);
  doc.text(`INGRESOS: ${formatCurrency(stats.income)}`, 20, 65);
  doc.text(`EGRESOS: ${formatCurrency(stats.expenses)}`, 20, 75);
  doc.text(`NETO: ${formatCurrency(stats.net)}`, 20, 85);
  
  autoTable(doc, {
    startY: 100,
    head: [['Fecha', 'Cliente', 'Servicio', 'Monto']],
    body: incomeData.map(a => [a.date, a.clientName, a.service, formatCurrency(a.amount || 0)]),
    headStyles: { fillColor: [44, 36, 27] }
  });
  
  autoTable(doc, {
    startY: ((doc as any).lastAutoTable?.finalY || 110) + 15,
    head: [['Fecha', 'Concepto', 'Monto']],
    body: expenseData.map(e => [e.date, e.description, formatCurrency(e.amount)]),
    headStyles: { fillColor: [212, 175, 55] }
  });
  
  doc.save(`Auditoria_NailsDiva_${startDate}.pdf`);
};

export interface MonthlyRevenueReportRow {
  monthKey: string;
  fullLabel: string;
  citas: number;
  ingresos: number;
  egresos: number;
  utilidad: number;
  margin: number;
}

export interface ServiceRevenueReportRow {
  name: string;
  bookings: number;
  revenue: number;
  share: number;
}

export const exportAppointmentsToPDF = (
  appointments: Appointment[],
  monthFilter: string = 'all'
) => {
  const doc = new jsPDF();
  const filtered =
    monthFilter && monthFilter !== 'all'
      ? appointments.filter((a) => a.date?.startsWith(monthFilter))
      : appointments;

  const sorted = [...filtered].sort((a, b) =>
    `${b.date} ${b.time}`.localeCompare(`${a.date} ${a.time}`)
  );

  const totalConfirmed = sorted
    .filter(
      (a) =>
        a.status === AppointmentStatus.CONFIRMED ||
        a.status === AppointmentStatus.COMPLETED
    )
    .reduce((sum, a) => sum + (a.amount || 0), 0);

  const periodLabel = monthFilter === 'all' ? 'Histórico Completo' : monthFilter;
  const generatedAt = new Date().toLocaleDateString('es-ES');

  doc.setFillColor(44, 36, 27);
  doc.rect(0, 0, 210, 38, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(20);
  doc.text('NAILS by Diva', 14, 19);
  doc.setFontSize(10);
  doc.text(`REPORTE CONTABLE DE CITAS · ${periodLabel.toUpperCase()}`, 14, 29);

  doc.setTextColor(44, 36, 27);
  doc.setFontSize(10);
  doc.text(`Generado el: ${generatedAt}`, 14, 48);
  doc.text(`Total citas listadas: ${sorted.length}`, 14, 55);
  doc.text(`Ingresos confirmados/finalizados: ${formatCurrency(totalConfirmed)}`, 110, 55);

  autoTable(doc, {
    startY: 63,
    head: [['Fecha', 'Hora', 'Clienta', 'Servicio', 'Pago', 'Estado', 'Monto']],
    body: sorted.map((a) => [
      a.date || '-',
      `${a.time || '--:--'} hs`,
      a.clientName,
      a.service,
      a.paymentMethod,
      a.status,
      formatCurrency(a.amount || 0)
    ]),
    styles: { fontSize: 8.5, cellPadding: 2.5 },
    headStyles: { fillColor: [44, 36, 27], textColor: [255, 255, 255] },
    alternateRowStyles: { fillColor: [250, 249, 246] },
    columnStyles: {
      6: { halign: 'right', fontStyle: 'bold' }
    }
  });

  doc.save(`Citas_Contabilidad_NailsDiva_${monthFilter === 'all' ? 'historico' : monthFilter}.pdf`);
};

export const exportMonthlyRevenueToPDF = (
  monthlyRows: MonthlyRevenueReportRow[],
  summary: {
    income: number;
    expenses: number;
    net: number;
    margin: number;
    confirmedCount: number;
  },
  serviceBreakdown: ServiceRevenueReportRow[],
  periodLabel: string = 'Todo el período'
) => {
  const doc = new jsPDF();
  const generatedAt = new Date().toLocaleDateString('es-ES');

  doc.setFillColor(44, 36, 27);
  doc.rect(0, 0, 210, 38, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(20);
  doc.text('NAILS by Diva', 14, 19);
  doc.setFontSize(10);
  doc.text(`REPORTE DE INGRESOS MENSUAL · ${periodLabel.toUpperCase()}`, 14, 29);

  doc.setTextColor(44, 36, 27);
  doc.setFontSize(10);
  doc.text(`Emitido: ${generatedAt}`, 14, 47);
  doc.text(`Citas computadas: ${summary.confirmedCount}`, 140, 47);

  doc.setDrawColor(212, 175, 55);
  doc.setFillColor(250, 249, 246);
  doc.roundedRect(14, 52, 182, 24, 3, 3, 'FD');
  doc.setFontSize(10);
  doc.text(`Ingresos Brutos: ${formatCurrency(summary.income)}`, 20, 61);
  doc.text(`Egresos Totales: ${formatCurrency(summary.expenses)}`, 112, 61);
  doc.text(`Utilidad Neta: ${formatCurrency(summary.net)}`, 20, 70);
  doc.text(`Margen Neto: ${summary.margin}%`, 112, 70);

  autoTable(doc, {
    startY: 84,
    head: [['Mes', 'Citas', 'Ingresos', 'Egresos', 'Utilidad Neta', 'Margen']],
    body: monthlyRows.map((r) => [
      r.fullLabel,
      r.citas,
      formatCurrency(r.ingresos),
      formatCurrency(r.egresos),
      formatCurrency(r.utilidad),
      `${r.margin}%`
    ]),
    styles: { fontSize: 9, cellPadding: 3 },
    headStyles: { fillColor: [44, 36, 27], textColor: [255, 255, 255] },
    columnStyles: {
      1: { halign: 'right' },
      2: { halign: 'right' },
      3: { halign: 'right' },
      4: { halign: 'right', fontStyle: 'bold' },
      5: { halign: 'right' }
    }
  });

  if (serviceBreakdown.length > 0) {
    const nextY = ((doc as any).lastAutoTable?.finalY || 120) + 12;
    doc.setFontSize(11);
    doc.setTextColor(44, 36, 27);
    doc.text('Desglose de Servicios Más Solicitados', 14, nextY);

    autoTable(doc, {
      startY: nextY + 4,
      head: [['Servicio', 'Reservas', 'Participación', 'Ingresos']],
      body: serviceBreakdown.map((s) => [
        s.name,
        s.bookings,
        `${s.share}%`,
        formatCurrency(s.revenue)
      ]),
      styles: { fontSize: 9, cellPadding: 2.5 },
      headStyles: { fillColor: [212, 175, 55], textColor: [44, 36, 27] },
      columnStyles: {
        1: { halign: 'right' },
        2: { halign: 'right' },
        3: { halign: 'right', fontStyle: 'bold' }
      }
    });
  }

  doc.save(`Reporte_Ingresos_Mensual_NailsDiva_${new Date().toISOString().slice(0, 10)}.pdf`);
};
