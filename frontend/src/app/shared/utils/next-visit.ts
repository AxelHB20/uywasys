import { formatPhone } from './peru';

/**
 * Próxima cita recomendada: la fecha la pone el veterinario en la atención; no reserva nada.
 * Los mismos textos salen en la atención, la receta impresa y las indicaciones para el dueño.
 */

/** Hasta un año después (igual que el servidor) */
export const NEXT_VISIT_MAX_DAYS = 365;

/** Atajos: 7 días, 15 días y 1 mes */
export const NEXT_VISIT_SHORTCUTS = [
  { label: '7 días', days: 7, months: 0 },
  { label: '15 días', days: 15, months: 0 },
  { label: '1 mes', days: 0, months: 1 },
] as const;

const WEEKDAYS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const MONTHS = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
];

const utc = (day: string) => new Date(`${day}T00:00:00Z`);
const iso = (date: Date) => date.toISOString().slice(0, 10);

export function addDaysTo(day: string, days: number): string {
  const d = utc(day);
  d.setUTCDate(d.getUTCDate() + days);
  return iso(d);
}

/** Mismo día del mes siguiente; si no existe (31 → febrero), el último día de ese mes */
export function addMonthsTo(day: string, months: number): string {
  const d = utc(day);
  const target = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + months, 1));
  const last = new Date(
    Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0),
  ).getUTCDate();
  target.setUTCDate(Math.min(d.getUTCDate(), last));
  return iso(target);
}

export function daysBetween(from: string, to: string): number {
  return Math.round((utc(to).getTime() - utc(from).getTime()) / 86_400_000);
}

/** "miércoles 16/12/2026" */
export function weekdayDate(day: string): string {
  const [y, m, d] = day.split('-');
  return `${WEEKDAYS[utc(day).getUTCDay()]} ${d}/${m}/${y}`;
}

/** "Miércoles 16 de diciembre" (para avisos en pantalla) */
export function longDate(day: string): string {
  const d = utc(day);
  const text = `${WEEKDAYS[d.getUTCDay()]} ${d.getUTCDate()} de ${MONTHS[d.getUTCMonth()]}`;
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** "en 7 días", "mañana", "en 1 mes" (cuenta desde el día de la atención) */
export function relativeDays(from: string, to: string): string {
  const days = daysBetween(from, to);
  if (days === 1) return 'mañana';
  for (let months = 1; months <= 12; months++)
    if (addMonthsTo(from, months) === to) return months === 1 ? 'en 1 mes' : `en ${months} meses`;
  return `en ${days} días`;
}

/** "Toffee debe volver el miércoles 16/12/2026 (en 7 días)" */
export function nextVisitSentence(pet: string, day: string, from: string): string {
  return `${pet} debe volver el ${weekdayDate(day)} (${relativeDays(from, day)})`;
}

/** Cómo reservar: siempre en recepción; con el teléfono si la clínica lo tiene */
export function howToBook(phone: string | null | undefined): string {
  return phone
    ? `Para reservar tu cita, acércate a recepción o llama al ${formatPhone(phone)}.`
    : 'Para reservar tu cita, acércate a recepción.';
}

/** Error de la fecha elegida, o null: desde mañana y dentro de un año */
export function nextVisitError(day: string, today: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || iso(utc(day)) !== day) return 'La fecha no es válida';
  if (day <= today) return 'Esa fecha ya pasó: elige una desde mañana.';
  if (day > addDaysTo(today, NEXT_VISIT_MAX_DAYS)) return 'Elige una fecha dentro del próximo año.';
  return null;
}

/** Día de la semana como lo guarda el horario de la clínica: 1 = lunes … 7 = domingo */
export function isoWeekday(day: string): number {
  return utc(day).getUTCDay() || 7;
}
