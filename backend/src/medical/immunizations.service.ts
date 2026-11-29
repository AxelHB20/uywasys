import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AuditService } from '../common/audit/audit.service.js';
import type { AuthUser } from '../common/auth/auth-user.js';
import { clinicDay, fromDbDate, toDbDate } from '../common/time/clinic-day.js';
import { Prisma } from '../generated/prisma/client.js';
import type {
  CareServiceCategory,
  ImmunizationKind,
  ProductCategory,
  Species,
} from '../generated/prisma/enums.js';
import { clinicLogoUrl } from '../auth/session-user.js';
import { PET_SELECT, toPetView } from '../pets/pet.mapper.js';
import type { PetView } from '../pets/pet.mapper.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { clientsWithPush, reminderMarks } from '../reminders/reminder-marks.js';
import type { ReminderMark } from '../reminders/reminder-marks.js';
import { ChargesService } from '../visits/charges.service.js';
import type { ChargePrep, CreatedCharges } from '../visits/charges.service.js';
import { lockVisit } from '../visits/visit.views.js';
import type {
  CreateImmunizationDto,
  ImmunizationOptionsQuery,
  DueImmunizationsQuery,
  VoidImmunizationDto,
} from './dto/immunization.dto.js';
import {
  IMMUNIZATION_SELECT,
  toImmunizationView,
} from './immunization.views.js';
import type { ImmunizationView } from './immunization.views.js';

/** Vacuna → servicio de vacunación; desparasitación → servicio de desparasitación */
const SERVICE_CATEGORY: Record<ImmunizationKind, CareServiceCategory> = {
  VACCINE: 'VACCINATION',
  DEWORMING_INTERNAL: 'DEWORMING',
  DEWORMING_EXTERNAL: 'DEWORMING',
};
/** El insumo del servicio que es "la vacuna" (su lote va al carné) */
const MAIN_PRODUCT: Record<ImmunizationKind, ProductCategory[]> = {
  VACCINE: ['VACCINE'],
  DEWORMING_INTERNAL: ['ANTIPARASITIC', 'MEDICINE'],
  DEWORMING_EXTERNAL: ['ANTIPARASITIC', 'MEDICINE'],
};

/** Lo que se elige al aplicar en la atención: servicio (precio) y lote de la vacuna en stock */
export interface ImmunizationOption {
  id: number;
  name: string;
  price: number;
  /** La vacuna o el antiparasitario que gasta el servicio (null si no tiene uno cargado) */
  product: { id: number; name: string } | null;
  /** Lotes con stock y sin vencer, el que vence primero arriba */
  batches: {
    id: number;
    lotNumber: string | null;
    expiresAt: string | null;
    quantity: number;
  }[];
  /** Ya está en la cuenta de esta atención sin vacuna en el carné (por ejemplo, de un presupuesto) */
  inAccount: { chargeId: number; lotNumber: string | null } | null;
}

/** Un refuerzo pendiente: la última aplicación de esa vacuna o producto, con su próxima fecha. */
export interface DueImmunization {
  id: number;
  kind: ImmunizationKind;
  name: string;
  appliedAt: string;
  nextDueAt: string;
  /** Negativo = vencido hace N días */
  daysLeft: number;
  pet: { id: number; number: number; name: string; species: Species };
  client: { id: number; name: string; phone: string };
  /** A quién ya se avisó de este refuerzo y por dónde */
  reminded: ReminderMark[];
  /** El dueño activó los avisos en su portal: le llega solo al celular */
  autoNotice: boolean;
}

/** Carnet imprimible: datos de la clínica y de la mascota, y las aplicaciones vigentes */
export interface ImmunizationCard {
  clinic: {
    name: string;
    address: string | null;
    phone: string | null;
    logoUrl: string | null;
  };
  pet: PetView & {
    client: {
      id: number;
      name: string;
      phone: string;
      address: string | null;
      district: string | null;
    };
  };
  /** Próxima cita que sigue en pie (para el encabezado de la historia) */
  nextAppointment: {
    id: number;
    startsAt: Date;
    type: string;
    reason: string | null;
    vet: string | null;
  } | null;
  items: ImmunizationView[];
}

/** Vencidos de hasta 6 meses: más atrás ya no es un recordatorio útil */
const OVERDUE_WINDOW_DAYS = 180;
const DAY_MS = 86_400_000;

/**
 * Carnet de vacunas y desparasitaciones. Se registran en una atención abierta (fecha de hoy)
 * o como antecedente (aplicadas antes o en otra clínica). No se borran: se anulan con motivo.
 */
@Injectable()
export class ImmunizationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly charges: ChargesService,
  ) {}

  /** Servicios de vacunación o desparasitación con los lotes de su vacuna en stock. */
  async options(
    clinicId: number,
    query: ImmunizationOptionsQuery,
  ): Promise<ImmunizationOption[]> {
    const { timezone } = await this.prisma.clinic.findUniqueOrThrow({
      where: { id: clinicId },
      select: { timezone: true },
    });
    const today = toDbDate(clinicDay(timezone));
    const mainCategories = MAIN_PRODUCT[query.kind];
    const services = await this.prisma.careService.findMany({
      where: { clinicId, active: true, category: SERVICE_CATEGORY[query.kind] },
      select: {
        id: true,
        name: true,
        price: true,
        supplies: {
          select: {
            product: { select: { id: true, name: true, category: true } },
          },
          orderBy: { productId: 'asc' },
        },
      },
      orderBy: { name: 'asc' },
    });
    const pending = query.visitId
      ? await this.prisma.charge.findMany({
          where: {
            clinicId,
            visitId: query.visitId,
            status: { not: 'VOID' },
            immunization: null,
            careServiceId: { in: services.map((s) => s.id) },
          },
          select: { id: true, careServiceId: true },
          orderBy: { id: 'asc' },
        })
      : [];
    const result: ImmunizationOption[] = [];
    for (const s of services) {
      const main =
        s.supplies.find((x) => mainCategories.includes(x.product.category))
          ?.product ?? null;
      const batches = main
        ? await this.prisma.productBatch.findMany({
            where: {
              clinicId,
              productId: main.id,
              quantity: { gt: 0 },
              OR: [{ expiresAt: null }, { expiresAt: { gte: today } }],
            },
            select: {
              id: true,
              lotNumber: true,
              expiresAt: true,
              quantity: true,
            },
            orderBy: [
              { expiresAt: { sort: 'asc', nulls: 'last' } },
              { id: 'asc' },
            ],
          })
        : [];
      const charge = pending.find((c) => c.careServiceId === s.id);
      result.push({
        id: s.id,
        name: s.name,
        price: Number(s.price),
        product: main ? { id: main.id, name: main.name } : null,
        batches: batches.map((b) => ({
          id: b.id,
          lotNumber: b.lotNumber,
          expiresAt: fromDbDate(b.expiresAt),
          quantity: Number(b.quantity),
        })),
        inAccount: charge
          ? {
              chargeId: charge.id,
              lotNumber: main
                ? await this.usedLot(this.prisma, clinicId, charge.id, main.id)
                : null,
            }
          : null,
      });
    }
    return result;
  }

  /** Número de lote que salió del stock con ese cargo para ese producto */
  private async usedLot(
    db: Pick<Prisma.TransactionClient, 'stockMovement'>,
    clinicId: number,
    chargeId: number,
    productId: number,
  ): Promise<string | null> {
    const move = await db.stockMovement.findFirst({
      where: {
        clinicId,
        refType: 'charge',
        refId: chargeId,
        productId,
        quantity: { lt: 0 },
        batchId: { not: null },
      },
      select: { batch: { select: { lotNumber: true } } },
      orderBy: { id: 'asc' },
    });
    return move?.batch?.lotNumber ?? null;
  }

  async forPet(clinicId: number, petId: number): Promise<ImmunizationView[]> {
    await this.findPet(clinicId, petId);
    const rows = await this.prisma.immunization.findMany({
      where: { clinicId, petId },
      select: IMMUNIZATION_SELECT,
      orderBy: [{ appliedAt: 'desc' }, { id: 'desc' }],
    });
    return rows.map(toImmunizationView);
  }

  async card(clinicId: number, petId: number): Promise<ImmunizationCard> {
    const [clinic, pet, rows, next] = await Promise.all([
      this.prisma.clinic.findUniqueOrThrow({
        where: { id: clinicId },
        select: {
          name: true,
          address: true,
          phone: true,
          logoMime: true,
          logoUpdatedAt: true,
        },
      }),
      this.prisma.pet.findFirst({
        where: { id: petId, clinicId },
        select: {
          ...PET_SELECT,
          client: {
            select: {
              id: true,
              name: true,
              phone: true,
              address: true,
              district: true,
            },
          },
        },
      }),
      this.prisma.immunization.findMany({
        where: { clinicId, petId, voidedAt: null },
        select: IMMUNIZATION_SELECT,
        orderBy: [{ appliedAt: 'asc' }, { id: 'asc' }],
      }),
      this.prisma.appointment.findFirst({
        where: {
          clinicId,
          petId,
          status: { in: ['SCHEDULED', 'CONFIRMED'] },
          startsAt: { gte: new Date() },
        },
        select: {
          id: true,
          startsAt: true,
          type: true,
          reason: true,
          vet: { select: { fullName: true } },
        },
        orderBy: { startsAt: 'asc' },
      }),
    ]);
    if (!pet) throw new NotFoundException('La mascota no existe');
    const { client, ...petRow } = pet;
    return {
      clinic: {
        name: clinic.name,
        address: clinic.address,
        phone: clinic.phone,
        logoUrl: clinicLogoUrl(clinic),
      },
      pet: { ...toPetView(petRow), client },
      items: rows.map(toImmunizationView),
      nextAppointment: next
        ? {
            id: next.id,
            startsAt: next.startsAt,
            type: next.type,
            reason: next.reason,
            vet: next.vet?.fullName ?? null,
          }
        : null,
    };
  }

  async create(
    actor: AuthUser,
    dto: CreateImmunizationDto,
    ip?: string,
  ): Promise<ImmunizationView> {
    const { timezone } = await this.prisma.clinic.findUniqueOrThrow({
      where: { id: actor.clinicId },
      select: { timezone: true },
    });
    const today = clinicDay(timezone);
    // Una vacuna aplicada aquí la firma un veterinario (sale en el carnet con su CMVP);
    // recepción solo registra antecedentes de otra clínica
    const vet = actor.role === 'ADMIN' || actor.role === 'VET';
    if (!vet && (dto.visitId || dto.external === false))
      throw new ForbiddenException(
        'Solo un veterinario registra una vacuna aplicada en la clínica; tú puedes registrarla como antecedente de otra clínica',
      );

    // Cobro al aplicar: el servicio (precio y vacuna que gasta) y el lote elegido
    let service: {
      id: number;
      name: string;
      mainProductId: number | null;
    } | null = null;
    let prep: ChargePrep | null = null;
    if (dto.careServiceId) {
      if (!dto.visitId)
        throw new BadRequestException(
          'El cobro se registra al aplicarla en una atención',
        );
      const row = await this.prisma.careService.findFirst({
        where: { id: dto.careServiceId, clinicId: actor.clinicId },
        select: {
          id: true,
          name: true,
          category: true,
          active: true,
          supplies: {
            select: { product: { select: { id: true, category: true } } },
            orderBy: { productId: 'asc' },
          },
        },
      });
      if (!row || !row.active)
        throw new NotFoundException('El servicio no existe o está desactivado');
      if (row.category !== SERVICE_CATEGORY[dto.kind])
        throw new BadRequestException(
          `«${row.name}» no es un servicio de ${dto.kind === 'VACCINE' ? 'vacunación' : 'desparasitación'}`,
        );
      const main =
        row.supplies.find((x) =>
          MAIN_PRODUCT[dto.kind].includes(x.product.category),
        )?.product ?? null;
      service = { id: row.id, name: row.name, mainProductId: main?.id ?? null };
      prep = await this.charges.prepare(actor);
      if (dto.batchId) {
        const batch = await this.prisma.productBatch.findFirst({
          where: { id: dto.batchId, clinicId: actor.clinicId },
          select: { productId: true },
        });
        if (
          !batch ||
          !row.supplies.some((x) => x.product.id === batch.productId)
        )
          throw new BadRequestException(
            `Ese lote no es de la vacuna que usa «${row.name}»`,
          );
        prep.preferBatches = new Map([[batch.productId, dto.batchId]]);
      }
    } else if (dto.batchId) {
      throw new BadRequestException(
        'Elige el servicio para usar un lote del stock',
      );
    }

    const { id, created } = await this.prisma.$transaction(async (tx) => {
      const pet = await this.findPet(actor.clinicId, dto.petId, tx);
      let appliedAt: string;
      let external = false;
      if (dto.visitId) {
        const visit = await lockVisit(tx, actor.clinicId, dto.visitId);
        if (!visit) throw new NotFoundException('La atención no existe');
        if (visit.pet_id !== dto.petId)
          throw new BadRequestException('La atención es de otra mascota');
        if (visit.status !== 'OPEN')
          throw new ConflictException(
            'La atención ya se cerró: registra la vacuna como antecedente',
          );
        if (pet.deceasedAt)
          throw new BadRequestException(
            `${pet.name} está registrada como fallecida`,
          );
        appliedAt = today;
      } else {
        if (!dto.appliedAt)
          throw new BadRequestException('Indica cuándo se aplicó');
        if (dto.appliedAt > today)
          throw new BadRequestException(
            'La fecha de aplicación no puede ser futura',
          );
        appliedAt = dto.appliedAt;
        external = dto.external ?? true;
      }
      if (dto.nextDueAt && dto.nextDueAt <= appliedAt)
        throw new BadRequestException(
          'El próximo refuerzo debe ser posterior a la aplicación',
        );

      let chargeId: number | null = null;
      let created: CreatedCharges | null = null;
      let batchNumber = dto.batchNumber ?? null;
      if (service && prep) {
        // Si ya está en la cuenta (un presupuesto aceptado) sin vacuna en el carné, se usa ese
        // cargo: no se cobra dos veces
        const existing = await tx.charge.findFirst({
          where: {
            clinicId: actor.clinicId,
            visitId: dto.visitId,
            careServiceId: service.id,
            status: { not: 'VOID' },
            immunization: null,
          },
          select: { id: true },
          orderBy: { id: 'asc' },
        });
        if (existing) chargeId = existing.id;
        else {
          created = await this.charges.createInTx(
            tx,
            actor,
            {
              visitId: dto.visitId,
              items: [{ careServiceId: service.id, quantity: 1 }],
            },
            prep,
          );
          chargeId = created.charges[0].id;
        }
        // En el carné va el lote que de verdad salió del stock
        if (service.mainProductId) {
          const lot = await this.usedLot(
            tx,
            actor.clinicId,
            chargeId,
            service.mainProductId,
          );
          if (lot) batchNumber = lot;
        }
      }

      const row = await tx.immunization.create({
        data: {
          clinicId: actor.clinicId,
          petId: dto.petId,
          visitId: dto.visitId ?? null,
          kind: dto.kind,
          name: dto.name,
          laboratory: dto.laboratory ?? null,
          batchNumber,
          chargeId,
          appliedAt: toDbDate(appliedAt),
          nextDueAt: dto.nextDueAt ? toDbDate(dto.nextDueAt) : null,
          external,
          externalClinic: external ? (dto.externalClinic ?? null) : null,
          notes: dto.notes ?? null,
          appliedById: actor.id,
        },
        select: { id: true },
      });
      return { id: row.id, created };
    });
    if (created)
      await this.charges.logCreated(actor, dto.visitId ?? null, created, ip);

    await this.audit.log({
      clinicId: actor.clinicId,
      userId: actor.id,
      action: 'immunization.create',
      entity: 'immunization',
      entityId: id,
      ip,
      data: {
        petId: dto.petId,
        visitId: dto.visitId ?? null,
        name: dto.name,
        careServiceId: service?.id ?? null,
      },
    });
    return this.get(actor.clinicId, id);
  }

  async void(
    actor: AuthUser,
    id: number,
    dto: VoidImmunizationDto,
    ip?: string,
  ): Promise<ImmunizationView> {
    const current = await this.prisma.immunization.findFirst({
      where: { id, clinicId: actor.clinicId },
      select: { voidedAt: true, petId: true, chargeId: true, name: true },
    });
    if (!current) throw new NotFoundException('El registro no existe');
    if (current.voidedAt)
      throw new ConflictException('Ese registro ya está anulado');
    const chargeVoided = await this.prisma.$transaction(async (tx) => {
      await tx.immunization.update({
        where: { id },
        data: {
          voidedAt: new Date(),
          voidedById: actor.id,
          voidReason: dto.reason,
        },
      });
      // Su cobro sin pagar se quita de la cuenta (y la vacuna vuelve al stock); ya pagado se
      // queda: se devuelve con nota de crédito
      if (!current.chargeId) return false;
      const charge = await tx.charge.findUnique({
        where: { id: current.chargeId },
        select: { status: true, paidAmount: true },
      });
      if (charge?.status !== 'PENDING' || Number(charge.paidAmount) > 0)
        return false;
      await this.charges.voidInTx(
        tx,
        actor,
        current.chargeId,
        `Se anuló ${current.name} del carné: ${dto.reason}`.slice(0, 200),
        true,
      );
      return true;
    });
    await this.audit.log({
      clinicId: actor.clinicId,
      userId: actor.id,
      action: 'immunization.void',
      entity: 'immunization',
      entityId: id,
      ip,
      data: { petId: current.petId, reason: dto.reason, chargeVoided },
    });
    return this.get(actor.clinicId, id);
  }

  /**
   * Refuerzos pendientes: por mascota y por vacuna (mismo tipo y nombre) cuenta solo la última
   * aplicación. Si la última no tiene próxima fecha, el esquema terminó y no hay recordatorio.
   */
  async due(
    clinicId: number,
    query: DueImmunizationsQuery,
  ): Promise<DueImmunization[]> {
    const { timezone } = await this.prisma.clinic.findUniqueOrThrow({
      where: { id: clinicId },
      select: { timezone: true },
    });
    const today = toDbDate(clinicDay(timezone));
    const overdue = query.status === 'overdue';
    const from = overdue
      ? new Date(today.getTime() - OVERDUE_WINDOW_DAYS * DAY_MS)
      : today;
    const to = overdue
      ? new Date(today.getTime() - DAY_MS)
      : new Date(today.getTime() + (query.days ?? 30) * DAY_MS);

    const rows = await this.prisma.$queryRaw<
      {
        id: number;
        kind: ImmunizationKind;
        name: string;
        applied_at: Date;
        next_due_at: Date;
        pet_id: number;
        pet_number: number;
        pet_name: string;
        species: Species;
        client_id: number;
        client_name: string;
        phone: string;
      }[]
    >(Prisma.sql`
      SELECT i.id, i.kind::text AS kind, i.name, i.applied_at, i.next_due_at, i.pet_id,
             p.number AS pet_number, p.name AS pet_name, p.species::text AS species,
             c.id AS client_id, c.name AS client_name, c.phone
      FROM immunizations i
      JOIN pets p ON p.id = i.pet_id
      JOIN clients c ON c.id = p.client_id
      WHERE i.clinic_id = ${clinicId} AND i.voided_at IS NULL
        AND i.next_due_at BETWEEN ${from} AND ${to}
        -- Solo la última aplicación de esa vacuna para la mascota (un refuerzo ya puesto no se avisa).
        -- Se busca por fila con immunizations_latest_idx: no recorre todo el historial de la clínica.
        AND i.id = (
          SELECT n.id FROM immunizations n
          WHERE n.pet_id = i.pet_id AND n.kind = i.kind AND lower(n.name) = lower(i.name)
            AND n.voided_at IS NULL
          ORDER BY n.applied_at DESC, n.id DESC
          LIMIT 1)
        AND p.active AND p.deceased_at IS NULL
        AND c.active AND c.anonymized_at IS NULL
      ORDER BY i.next_due_at ${overdue ? Prisma.sql`DESC` : Prisma.sql`ASC`}, p.name
      LIMIT 500`);

    const [marks, withPush] = await Promise.all([
      reminderMarks(
        this.prisma,
        clinicId,
        'VACCINE',
        rows.map((r) => r.id),
      ),
      clientsWithPush(this.prisma, clinicId, [
        ...new Set(rows.map((r) => r.client_id)),
      ]),
    ]);
    return rows.map((r) => ({
      reminded: marks.get(r.id) ?? [],
      autoNotice: withPush.has(r.client_id),
      id: r.id,
      kind: r.kind,
      name: r.name,
      appliedAt: fromDbDate(r.applied_at)!,
      nextDueAt: fromDbDate(r.next_due_at)!,
      daysLeft: Math.round(
        (r.next_due_at.getTime() - today.getTime()) / DAY_MS,
      ),
      pet: {
        id: r.pet_id,
        number: r.pet_number,
        name: r.pet_name,
        species: r.species,
      },
      client: { id: r.client_id, name: r.client_name, phone: r.phone },
    }));
  }

  private async get(clinicId: number, id: number): Promise<ImmunizationView> {
    const row = await this.prisma.immunization.findFirstOrThrow({
      where: { id, clinicId },
      select: IMMUNIZATION_SELECT,
    });
    return toImmunizationView(row);
  }

  private async findPet(
    clinicId: number,
    petId: number,
    tx: Prisma.TransactionClient = this.prisma,
  ) {
    const pet = await tx.pet.findFirst({
      where: { id: petId, clinicId },
      select: { name: true, deceasedAt: true },
    });
    if (!pet) throw new NotFoundException('La mascota no existe');
    return pet;
  }
}
