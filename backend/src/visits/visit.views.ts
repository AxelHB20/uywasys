import type { Prisma } from '../generated/prisma/client.js';
import type {
  AppointmentStatus,
  BaseUnit,
  CareServiceCategory,
  ChargeKind,
  ChargeStatus,
  GroomingStatus,
  HospitalizationStatus,
  PetSize,
  Species,
  VisitStatus,
  VisitType,
} from '../generated/prisma/enums.js';

import {
  IMMUNIZATION_SELECT,
  toImmunizationView,
} from '../medical/immunization.views.js';
import type { ImmunizationView } from '../medical/immunization.views.js';
import {
  PRESCRIPTION_SUMMARY_SELECT,
  toPrescriptionSummary,
} from '../medical/prescription.views.js';
import type { PrescriptionSummary } from '../medical/prescription.views.js';
import { fromDbDate } from '../common/time/clinic-day.js';
import { readOpeningHours } from '../clinic/opening-hours.js';

type Tx = Prisma.TransactionClient;

/** Montos como número (2 decimales) para la API; en la base siguen siendo Decimal. */
const num = (value: Prisma.Decimal | null): number | null =>
  value === null ? null : Number(value);

// ── Cargos ──

export const CHARGE_SELECT = {
  id: true,
  kind: true,
  visitId: true,
  petId: true,
  careServiceId: true,
  productId: true,
  presentationId: true,
  description: true,
  quantity: true,
  unitPrice: true,
  discount: true,
  discountReason: true,
  igvAffectation: true,
  taxableAmount: true,
  igvAmount: true,
  total: true,
  paidAmount: true,
  prescriptionRef: true,
  status: true,
  createdAt: true,
  voidedAt: true,
  voidReason: true,
  createdBy: { select: { id: true, fullName: true } },
  pet: { select: { id: true, name: true } },
  careService: { select: { systemKey: true, category: true } },
  immunization: { select: { id: true } },
  shortages: {
    select: {
      quantity: true,
      resolvedAt: true,
      product: { select: { name: true, baseUnit: true } },
    },
  },
} satisfies Prisma.ChargeSelect;

type ChargeRow = Prisma.ChargeGetPayload<{ select: typeof CHARGE_SELECT }>;

export interface ChargeView {
  id: number;
  kind: ChargeKind;
  visitId: number | null;
  pet: { id: number; name: string } | null;
  careServiceId: number | null;
  productId: number | null;
  presentationId: number | null;
  description: string;
  quantity: number;
  unitPrice: number;
  discount: number;
  discountReason: string | null;
  igvAffectation: string;
  taxableAmount: number;
  igvAmount: number;
  total: number;
  /** Lo cobrado de este cargo (pagos parciales) */
  paidAmount: number;
  /** Lo que falta cobrar (0 si está pagado o anulado) */
  balance: number;
  prescriptionRef: string | null;
  status: ChargeStatus;
  createdAt: Date;
  createdBy: { id: number; fullName: string };
  voidedAt: Date | null;
  voidReason: string | null;
  /** Movilidad (recojo o entrega): su precio se cambia en caja mientras no se cobre */
  transport: boolean;
  /** Categoría del servicio (null en productos) */
  category: CareServiceCategory | null;
  /** Vacuna o desparasitación del carné cobrada con este cargo */
  immunizationId: number | null;
  /** Insumos que se usaron sin stock registrado */
  shortages: {
    product: string;
    baseUnit: BaseUnit;
    quantity: number;
    resolved: boolean;
  }[];
}

export function toChargeView(row: ChargeRow): ChargeView {
  return {
    id: row.id,
    kind: row.kind,
    visitId: row.visitId,
    pet: row.pet,
    transport: row.careService?.systemKey === 'TRANSPORT',
    category: row.careService?.category ?? null,
    immunizationId: row.immunization?.id ?? null,
    careServiceId: row.careServiceId,
    productId: row.productId,
    presentationId: row.presentationId,
    description: row.description,
    quantity: Number(row.quantity),
    unitPrice: Number(row.unitPrice),
    discount: Number(row.discount),
    discountReason: row.discountReason,
    igvAffectation: row.igvAffectation,
    taxableAmount: Number(row.taxableAmount),
    igvAmount: Number(row.igvAmount),
    total: Number(row.total),
    paidAmount: Number(row.paidAmount),
    balance:
      row.status === 'PENDING' ? Number(row.total.minus(row.paidAmount)) : 0,
    prescriptionRef: row.prescriptionRef,
    status: row.status,
    createdAt: row.createdAt,
    createdBy: row.createdBy,
    voidedAt: row.voidedAt,
    voidReason: row.voidReason,
    shortages: row.shortages.map((s) => ({
      product: s.product.name,
      baseUnit: s.product.baseUnit,
      quantity: Number(s.quantity),
      resolved: s.resolvedAt !== null,
    })),
  };
}

// ── Atenciones ──

export const VISIT_SUMMARY_SELECT = {
  id: true,
  type: true,
  status: true,
  reason: true,
  weightKg: true,
  diagnosis: true,
  diagnosisDefinitive: true,
  openedAt: true,
  closedAt: true,
  queueEntryId: true,
  pet: {
    select: { id: true, number: true, name: true, species: true },
  },
  client: { select: { id: true, number: true, name: true } },
  attendedBy: { select: { id: true, fullName: true } },
} satisfies Prisma.VisitSelect;

export const VISIT_DETAIL_SELECT = {
  ...VISIT_SUMMARY_SELECT,
  temperatureC: true,
  notes: true,
  nextVisitOn: true,
  // La cita que recepción agendó desde la recomendación (cancelada o no vino = sin reservar)
  followUps: {
    where: { status: { in: ['SCHEDULED', 'CONFIRMED', 'ARRIVED'] } },
    orderBy: { startsAt: 'asc' },
    take: 1,
    select: { id: true, startsAt: true, status: true },
  },
  clinic: { select: { phone: true, openingHours: true } },
  anamnesis: true,
  heartRate: true,
  respiratoryRate: true,
  capillaryRefillS: true,
  mucosa: true,
  hydration: true,
  bodyCondition: true,
  physicalExam: true,
  cancelReason: true,
  closedBy: { select: { id: true, fullName: true } },
  pet: {
    select: {
      id: true,
      number: true,
      name: true,
      species: true,
      breed: true,
      sex: true,
      birthDate: true,
      weightKg: true,
      allergies: true,
      aggressive: true,
      aggressiveNote: true,
    },
  },
  client: {
    select: { id: true, number: true, name: true, phone: true },
  },
  charges: { select: CHARGE_SELECT, orderBy: { id: 'asc' } },
  addenda: {
    select: {
      id: true,
      text: true,
      createdAt: true,
      author: { select: { id: true, fullName: true } },
    },
    orderBy: { id: 'asc' },
  },
  immunizations: { select: IMMUNIZATION_SELECT, orderBy: { id: 'asc' } },
  prescriptions: {
    select: PRESCRIPTION_SUMMARY_SELECT,
    orderBy: { id: 'asc' },
  },
  grooming: { select: { id: true, number: true, status: true, size: true } },
  hospitalization: { select: { id: true, number: true, status: true } },
} satisfies Prisma.VisitSelect;

type SummaryRow = Prisma.VisitGetPayload<{
  select: typeof VISIT_SUMMARY_SELECT;
}>;
type DetailRow = Prisma.VisitGetPayload<{
  select: typeof VISIT_DETAIL_SELECT;
}>;

export interface VisitSummary {
  id: number;
  type: VisitType;
  status: VisitStatus;
  reason: string | null;
  weightKg: number | null;
  /** A del SOAP: lo que se ve en el historial */
  diagnosis: string | null;
  diagnosisDefinitive: boolean;
  openedAt: Date;
  closedAt: Date | null;
  queueEntryId: number | null;
  pet: { id: number; number: number; name: string; species: Species };
  client: { id: number; number: number; name: string };
  attendedBy: { id: number; fullName: string };
  /** Suma de los cargos no anulados */
  total: number;
  /** Lo que falta cobrar de esos cargos (solo en la lista) */
  pending?: number;
}

export interface VisitDetail extends Omit<VisitSummary, 'pet' | 'client'> {
  temperatureC: number | null;
  notes: string | null;
  /** Próxima cita que recomienda el veterinario (AAAA-MM-DD) */
  nextVisitOn: string | null;
  /** La cita reservada desde esa recomendación, si sigue vigente */
  nextAppointment: {
    id: number;
    startsAt: Date;
    status: AppointmentStatus;
  } | null;
  /** Para los textos al dueño y el aviso de día sin atención (1 = lunes … 7 = domingo) */
  clinic: { phone: string | null; closedDays: number[] };
  anamnesis: string | null;
  heartRate: number | null;
  respiratoryRate: number | null;
  capillaryRefillS: number | null;
  mucosa: string | null;
  hydration: string | null;
  bodyCondition: number | null;
  physicalExam: string | null;
  cancelReason: string | null;
  closedBy: { id: number; fullName: string } | null;
  pet: SummaryRow['pet'] & {
    breed: string | null;
    sex: string | null;
    birthDate: Date | null;
    weightKg: number | null;
    allergies: string | null;
    aggressive: boolean;
    aggressiveNote: string | null;
  };
  client: SummaryRow['client'] & { phone: string };
  charges: ChargeView[];
  addenda: {
    id: number;
    text: string;
    createdAt: Date;
    author: { id: number; fullName: string };
  }[];
  /** Vacunas y desparasitaciones aplicadas en esta atención (incluidas las anuladas) */
  immunizations: ImmunizationView[];
  /** Recetas emitidas en esta atención (incluidas las anuladas) */
  prescriptions: PrescriptionSummary[];
  /** Si es un servicio de grooming: se maneja desde el tablero y se cierra al entregar */
  grooming: {
    id: number;
    number: number;
    status: GroomingStatus;
    size: PetSize;
  } | null;
  /** Si es un internamiento: se maneja desde Hospitalización y se cierra al dar de alta */
  hospitalization: {
    id: number;
    number: number;
    status: HospitalizationStatus;
  } | null;
}

export function toVisitSummary(
  row: SummaryRow,
  total: number,
  pending?: number,
): VisitSummary {
  return {
    ...row,
    weightKg: num(row.weightKg),
    total,
    ...(pending === undefined
      ? {}
      : { pending: Math.round(pending * 100) / 100 }),
  };
}

export function toVisitDetail(row: DetailRow): VisitDetail {
  const charges = row.charges.map(toChargeView);
  const { followUps, clinic, nextVisitOn, ...rest } = row;
  return {
    ...rest,
    nextVisitOn: fromDbDate(nextVisitOn),
    nextAppointment: followUps[0] ?? null,
    clinic: {
      phone: clinic.phone,
      closedDays: readOpeningHours(clinic.openingHours)
        .filter((d) => !d.open)
        .map((d) => d.day),
    },
    weightKg: num(row.weightKg),
    temperatureC: num(row.temperatureC),
    capillaryRefillS: num(row.capillaryRefillS),
    pet: { ...row.pet, weightKg: num(row.pet.weightKg) },
    charges,
    immunizations: row.immunizations.map(toImmunizationView),
    prescriptions: row.prescriptions.map(toPrescriptionSummary),
    total: sumActive(charges),
  };
}

/** Total de los cargos que siguen vigentes (pendientes o pagados). */
export function sumActive(charges: { status: ChargeStatus; total: number }[]) {
  return (
    Math.round(
      charges
        .filter((c) => c.status !== 'VOID')
        .reduce((sum, c) => sum + c.total * 100, 0),
    ) / 100
  );
}

/**
 * Bloquea la fila de la atención hasta el fin de la transacción: agregar un cargo, cerrarla
 * o cancelarla se atienden uno detrás de otro.
 */
export async function lockVisit(
  tx: Tx,
  clinicId: number,
  id: number,
): Promise<{
  id: number;
  status: VisitStatus;
  pet_id: number;
  client_id: number;
  queue_entry_id: number | null;
  type: VisitType;
} | null> {
  const rows = await tx.$queryRaw<
    {
      id: number;
      status: VisitStatus;
      pet_id: number;
      client_id: number;
      queue_entry_id: number | null;
      type: VisitType;
    }[]
  >`SELECT id, status::text AS status, pet_id, client_id, queue_entry_id, type::text AS type
    FROM visits WHERE id = ${id} AND clinic_id = ${clinicId} FOR UPDATE`;
  return rows[0] ?? null;
}

/** Lo que el veterinario necesita ver del paciente mientras atiende */
export interface VisitContext {
  /** Última consulta u hospitalización de la mascota (el groomer: su último grooming) */
  previous: {
    id: number;
    type: VisitType;
    openedAt: Date;
    reason: string | null;
    diagnosis: string | null;
    attendedBy: string;
  } | null;
  /** Último peso tomado antes de esta atención */
  previousWeight: { kg: number; at: Date } | null;
  /** Vacunas y antiparasitarios con el refuerzo vencido (lo último de cada uno) */
  overdue: { name: string; kind: string; nextDueAt: string }[];
}

/** Una atención en la historia completa (para imprimir o derivar) */
export const VISIT_HISTORY_SELECT = {
  id: true,
  type: true,
  status: true,
  openedAt: true,
  closedAt: true,
  reason: true,
  weightKg: true,
  temperatureC: true,
  anamnesis: true,
  heartRate: true,
  respiratoryRate: true,
  capillaryRefillS: true,
  mucosa: true,
  hydration: true,
  bodyCondition: true,
  physicalExam: true,
  diagnosis: true,
  diagnosisDefinitive: true,
  notes: true,
  attendedBy: { select: { id: true, fullName: true } },
  addenda: {
    select: {
      id: true,
      text: true,
      createdAt: true,
      author: { select: { id: true, fullName: true } },
    },
    orderBy: { id: 'asc' },
  },
  immunizations: { select: IMMUNIZATION_SELECT, orderBy: { id: 'asc' } },
  prescriptions: {
    select: PRESCRIPTION_SUMMARY_SELECT,
    orderBy: { id: 'asc' },
  },
} satisfies Prisma.VisitSelect;

type HistoryRow = Prisma.VisitGetPayload<{
  select: typeof VISIT_HISTORY_SELECT;
}>;

export type VisitHistoryItem = Omit<
  HistoryRow,
  | 'weightKg'
  | 'temperatureC'
  | 'capillaryRefillS'
  | 'immunizations'
  | 'prescriptions'
> & {
  weightKg: number | null;
  temperatureC: number | null;
  capillaryRefillS: number | null;
  immunizations: ImmunizationView[];
  prescriptions: PrescriptionSummary[];
};

export function toVisitHistoryItem(row: HistoryRow): VisitHistoryItem {
  return {
    ...row,
    weightKg: num(row.weightKg),
    temperatureC: num(row.temperatureC),
    capillaryRefillS: num(row.capillaryRefillS),
    immunizations: row.immunizations.map(toImmunizationView),
    prescriptions: row.prescriptions.map(toPrescriptionSummary),
  };
}

/** Historia clínica completa de una mascota */
export interface PetHistory {
  clinic: {
    name: string;
    address: string | null;
    phone: string | null;
    logoUrl: string | null;
  };
  pet: {
    id: number;
    number: number;
    name: string;
    species: string;
    breed: string | null;
    sex: string | null;
    birthDate: string | null;
    allergies: string | null;
  };
  client: { id: number; name: string; phone: string };
  /** Pesos tomados en las atenciones, del más antiguo al más reciente */
  weights: { at: Date; kg: number }[];
  /** Consultas e internamientos (sin anuladas ni grooming), de la más reciente a la más antigua */
  visits: VisitHistoryItem[];
}
