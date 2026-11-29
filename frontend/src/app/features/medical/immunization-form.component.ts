import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { rxResource, toSignal } from '@angular/core/rxjs-interop';
import { of } from 'rxjs';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ImmunizationsService } from '../../core/services/immunizations.service';
import {
  COMMON_IMMUNIZATIONS,
  IMMUNIZATION_KIND_LABELS,
  Immunization,
  ImmunizationKind,
  ImmunizationOption,
  NEXT_DUE_SHORTCUTS,
  addDays,
} from '../../core/services/medical.models';
import { IconComponent } from '../../shared/ui/icon/icon.component';
import { IconName } from '../../shared/ui/icon/icons';
import { ToastService } from '../../shared/ui/toast/toast.service';
import { formatDate, limaToday } from '../../shared/utils/dates';
import { loaded } from '../../shared/utils/resource';
import { formatQty, money } from '../../shared/utils/stock';
import { apiErrorMessage } from '../../shared/utils/validators';

const KIND_ICONS: Record<ImmunizationKind, IconName> = {
  VACCINE: 'syringe',
  DEWORMING_INTERNAL: 'shield-check',
  DEWORMING_EXTERNAL: 'paw',
};

/** "2027-08-31" → "08/2027" */
const monthYear = (day: string) => `${day.slice(5, 7)}/${day.slice(0, 4)}`;

/**
 * Registrar una vacuna o desparasitación. Con `visitId` se aplica hoy en esa atención: se elige el
 * servicio (se cobra) y el lote del stock (sale ese y su número va al carnet), todo en un paso.
 * Sin atención, o «En otro lugar», se anota como antecedente (fecha pasada, sin cobro).
 */
@Component({
  selector: 'app-immunization-form',
  imports: [ReactiveFormsModule, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <form [formGroup]="form" (ngSubmit)="submit()" novalidate class="space-y-4">
      <div>
        <span [id]="uid + '-kind'" class="field-label">Qué se aplicó</span>
        <div
          class="mt-1.5 grid grid-cols-3 gap-2"
          role="radiogroup"
          [attr.aria-labelledby]="uid + '-kind'"
        >
          @for (k of kinds; track k) {
            <button
              type="button"
              role="radio"
              [attr.aria-checked]="kind() === k"
              (click)="setKind(k)"
              class="flex min-h-16 flex-col items-center justify-center gap-1 rounded-xl px-2 py-2 text-center text-[13px] leading-tight font-medium ring-1 transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-anil-600"
              [class]="
                kind() === k
                  ? 'bg-anil-50 text-anil-900 ring-2 ring-anil-600'
                  : 'bg-white text-slate-700 ring-slate-300 hover:bg-slate-50'
              "
            >
              <app-icon
                [name]="kindIcons[k]"
                class="size-[18px]"
                [class]="kind() === k ? 'text-anil-600' : 'text-slate-500'"
              />
              {{ kindShort[k] }}
            </button>
          }
        </div>
      </div>

      @if (visitId()) {
        <div>
          <span [id]="uid + '-place'" class="field-label">Dónde se aplicó</span>
          <div
            class="mt-1.5 grid grid-cols-2 gap-2"
            role="radiogroup"
            [attr.aria-labelledby]="uid + '-place'"
          >
            @for (w of places; track w.value) {
              <button
                type="button"
                role="radio"
                [attr.aria-checked]="where() === w.value"
                (click)="where.set(w.value)"
                class="min-h-14 rounded-xl px-3.5 py-2 text-left ring-1 transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-anil-600"
                [class]="
                  where() === w.value
                    ? 'bg-anil-50 ring-2 ring-anil-600'
                    : 'bg-white ring-slate-300 hover:bg-slate-50'
                "
              >
                <span class="block text-sm font-medium text-slate-900">{{ w.label }}</span>
                <span class="block text-xs text-slate-600">{{ w.hint }}</span>
              </button>
            }
          </div>
        </div>
      }

      @if (charging()) {
        <fieldset>
          <legend class="field-label">
            Servicio que se cobra <span class="text-rose-600" aria-hidden="true">*</span>
          </legend>
          @if (optionsRes.isLoading() && !options()) {
            <div class="mt-1.5 h-14 animate-pulse rounded-xl bg-slate-100" aria-busy="true"></div>
          } @else if (optionsRes.error()) {
            <p
              class="mt-1.5 rounded-xl bg-rose-50 px-3.5 py-2.5 text-sm text-rose-800"
              role="alert"
            >
              No se pudieron cargar los servicios.
              <button type="button" class="font-medium underline" (click)="optionsRes.reload()">
                Reintentar
              </button>
            </p>
          } @else {
            <div
              class="mt-1.5 grid gap-2"
              role="radiogroup"
              [attr.aria-label]="'Servicio que se cobra'"
            >
              @for (o of options() ?? []; track o.id) {
                <button
                  type="button"
                  role="radio"
                  [attr.aria-checked]="serviceChoice() === o.id"
                  [attr.data-service]="o.id"
                  (click)="chooseService(o.id)"
                  class="flex min-h-12 items-center gap-3 rounded-xl px-3.5 py-2 text-left ring-1 transition-colors"
                  [class]="
                    serviceChoice() === o.id
                      ? 'bg-anil-50 ring-2 ring-anil-600'
                      : 'bg-white ring-slate-200 hover:bg-slate-50'
                  "
                >
                  <span class="min-w-0 flex-1">
                    <span class="block text-sm font-medium text-slate-900">{{ o.name }}</span>
                    @if (o.inAccount) {
                      <span class="block text-xs text-emerald-800"
                        >Ya está en la cuenta: no se cobra otra vez</span
                      >
                    } @else if (o.product) {
                      <span class="block text-xs text-slate-600">Usa {{ o.product.name }}</span>
                    }
                  </span>
                  <span class="text-sm text-slate-700 tabular-nums">{{ money(o.price) }}</span>
                </button>
              }
              <button
                type="button"
                role="radio"
                [attr.aria-checked]="serviceChoice() === 'none'"
                (click)="chooseService('none')"
                class="flex min-h-12 items-center gap-3 rounded-xl px-3.5 py-2 text-left ring-1 transition-colors"
                [class]="
                  serviceChoice() === 'none'
                    ? 'bg-anil-50 ring-2 ring-anil-600'
                    : 'bg-white ring-slate-200 hover:bg-slate-50'
                "
              >
                <span class="min-w-0 flex-1">
                  <span class="block text-sm font-medium text-slate-900">Sin cobro</span>
                  <span class="block text-xs text-slate-600"
                    >Campaña, o ya incluida en otro servicio</span
                  >
                </span>
              </button>
            </div>
            @if (!(options() ?? []).length) {
              <p class="field-hint">
                No hay servicios de {{ kind() === 'VACCINE' ? 'vacunación' : 'desparasitación' }} en
                Servicios y precios: se registra sin cobro.
              </p>
            }
            @if (submitted() && serviceChoice() === null) {
              <p class="field-error">Elige el servicio que se cobra o «Sin cobro»</p>
            }
          }
        </fieldset>

        @if (service(); as s) {
          @if (s.inAccount) {
            <p
              class="flex gap-2 rounded-xl bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-900 ring-1 ring-emerald-200"
            >
              <app-icon name="check" class="mt-0.5 size-4 shrink-0 text-emerald-700" />
              <span>
                {{ s.name }} ya está en la cuenta (de un presupuesto): no se cobra otra vez.
                @if (s.inAccount.lotNumber) {
                  Lote que salió del stock:
                  <strong class="font-semibold">{{ s.inAccount.lotNumber }}</strong
                  >.
                }
              </span>
            </p>
          } @else if (s.product && s.batches.length) {
            <fieldset>
              <legend class="field-label">
                Lote de {{ s.product.name }} <span class="text-rose-600" aria-hidden="true">*</span>
              </legend>
              <div
                class="mt-1.5 grid gap-2 sm:grid-cols-2"
                role="radiogroup"
                [attr.aria-label]="'Lote de ' + s.product.name"
              >
                @for (b of s.batches; track b.id; let first = $first) {
                  <button
                    type="button"
                    role="radio"
                    [attr.aria-checked]="batchChoice() === b.id"
                    [attr.data-batch]="b.id"
                    (click)="batchChoice.set(b.id)"
                    class="min-h-12 rounded-xl px-3.5 py-2 text-left ring-1 transition-colors"
                    [class]="
                      batchChoice() === b.id
                        ? 'bg-anil-50 ring-2 ring-anil-600'
                        : 'bg-white ring-slate-200 hover:bg-slate-50'
                    "
                  >
                    <span class="block text-sm font-medium text-slate-900">
                      Lote {{ b.lotNumber || 'sin número' }}
                      @if (first && s.batches.length > 1) {
                        <span class="text-xs font-normal text-slate-600">· vence primero</span>
                      }
                    </span>
                    <span class="block text-xs text-slate-600 tabular-nums">
                      @if (b.expiresAt) {
                        Vence {{ monthYear(b.expiresAt) }} ·
                      }
                      quedan {{ qty(b.quantity) }}
                    </span>
                  </button>
                }
              </div>
              <p class="field-hint">Sale ese lote del inventario y su número va al carnet.</p>
            </fieldset>
          } @else if (s.product) {
            <p
              class="flex gap-2 rounded-xl bg-amber-50 px-3.5 py-2.5 text-sm text-amber-950 ring-1 ring-amber-200"
            >
              <app-icon name="alert" class="mt-0.5 size-4 shrink-0 text-amber-700" />
              <span>
                No hay {{ s.product.name }} en stock: se registra igual y queda el faltante en
                Inventario. Escribe el lote del frasco.
              </span>
            </p>
          }
        }
      }

      <div class="grid gap-4 sm:grid-cols-2">
        <div class="sm:col-span-2">
          <label [for]="uid + '-name'" class="field-label">
            {{ kind() === 'VACCINE' ? 'Vacuna' : 'Producto' }}
            <span class="text-rose-600" aria-hidden="true">*</span>
          </label>
          <input
            [id]="uid + '-name'"
            formControlName="name"
            class="field-input"
            autocomplete="off"
            maxlength="100"
            [attr.list]="uid + '-names'"
            [placeholder]="kind() === 'VACCINE' ? 'Séxtuple, antirrábica…' : 'Producto y peso'"
            [attr.aria-invalid]="invalid(form.controls.name)"
          />
          <datalist [id]="uid + '-names'">
            @for (n of suggestions(); track n) {
              <option [value]="n"></option>
            }
          </datalist>
          @if (invalid(form.controls.name)) {
            <p class="field-error">Escribe el nombre (mínimo 2 letras)</p>
          }
        </div>
        <div>
          <label [for]="uid + '-lab'" class="field-label">Laboratorio</label>
          <input
            [id]="uid + '-lab'"
            formControlName="laboratory"
            class="field-input"
            autocomplete="off"
            maxlength="60"
          />
        </div>
        @if (manualLot()) {
          <div>
            <label [for]="uid + '-lot'" class="field-label">Lote</label>
            <input
              [id]="uid + '-lot'"
              formControlName="batchNumber"
              class="field-input"
              autocomplete="off"
              maxlength="40"
            />
          </div>
        }
        @if (history()) {
          <div>
            <label [for]="uid + '-applied'" class="field-label">
              Fecha de aplicación <span class="text-rose-600" aria-hidden="true">*</span>
            </label>
            <input
              [id]="uid + '-applied'"
              type="date"
              formControlName="appliedAt"
              class="field-input"
              [max]="today"
              [attr.aria-invalid]="invalid(form.controls.appliedAt)"
            />
            @if (invalid(form.controls.appliedAt)) {
              <p class="field-error">Indica una fecha que no sea futura</p>
            }
          </div>
          <div>
            <label [for]="uid + '-where'" class="field-label">Clínica o campaña</label>
            <input
              [id]="uid + '-where'"
              formControlName="externalClinic"
              class="field-input"
              autocomplete="off"
              maxlength="120"
              placeholder="Otra clínica o campaña"
            />
          </div>
        }
      </div>

      <div>
        <label [for]="uid + '-next'" class="field-label">Próxima dosis o refuerzo</label>
        <div class="mt-1.5 flex flex-wrap gap-2">
          @for (s of shortcuts; track s.days) {
            <button
              type="button"
              class="h-9 rounded-full px-3 text-sm font-medium ring-1 transition-colors"
              [class]="
                form.controls.nextDueAt.value === dueFrom(s.days)
                  ? 'bg-anil-600 text-white ring-anil-600'
                  : 'bg-white text-slate-700 ring-slate-300 hover:bg-slate-50'
              "
              [attr.aria-pressed]="form.controls.nextDueAt.value === dueFrom(s.days)"
              (click)="setDue(s.days)"
            >
              {{ s.label }}
            </button>
          }
        </div>
        <div class="mt-2 flex items-center gap-2">
          <input
            [id]="uid + '-next'"
            type="date"
            formControlName="nextDueAt"
            class="field-input mt-0 max-w-48"
            [min]="base()"
            [attr.aria-invalid]="invalid(form.controls.nextDueAt)"
            [attr.aria-describedby]="uid + '-next-hint'"
          />
          @if (form.controls.nextDueAt.value) {
            <button type="button" class="btn btn-ghost h-9 px-3" (click)="setDue(null)">
              Sin refuerzo
            </button>
          }
        </div>
        <p [id]="uid + '-next-hint'" class="field-hint">
          @if (form.controls.nextDueAt.value; as next) {
            Saldrá en los recordatorios del {{ calendar(next) }}.
          } @else {
            Sin fecha no se genera recordatorio (esquema completo).
          }
        </p>
        @if (invalid(form.controls.nextDueAt)) {
          <p class="field-error">Debe ser posterior a la aplicación</p>
        }
      </div>

      <div>
        <label [for]="uid + '-notes'" class="field-label">Notas</label>
        <input
          [id]="uid + '-notes'"
          formControlName="notes"
          class="field-input"
          autocomplete="off"
          maxlength="300"
          placeholder="Reacción, dosis, vía…"
        />
      </div>

      <div class="flex flex-wrap justify-end gap-2 pt-1">
        <button type="button" class="btn btn-secondary" (click)="cancelled.emit()">Cancelar</button>
        <button type="submit" class="btn btn-primary" [disabled]="saving()">
          @if (saving()) {
            <app-icon name="loader" class="size-4 animate-spin" />
          }
          {{ submitLabel() }}
        </button>
      </div>
    </form>
  `,
})
export class ImmunizationFormComponent {
  private readonly api = inject(ImmunizationsService);
  private readonly toast = inject(ToastService);

  readonly petId = input.required<number>();
  /** Atención abierta: se aplica hoy. Sin ella: antecedente */
  readonly visitId = input<number | null>(null);
  /** Servicio ya elegido (al buscar «vacunación» en Servicios y productos de la atención) */
  readonly presetServiceId = input<number | null>(null);
  readonly presetKind = input<ImmunizationKind | null>(null);
  readonly saved = output<Immunization>();
  readonly cancelled = output<void>();

  protected readonly uid = `imm-${Math.random().toString(36).slice(2, 8)}`;
  protected readonly kinds = Object.keys(IMMUNIZATION_KIND_LABELS) as ImmunizationKind[];
  protected readonly kindIcons = KIND_ICONS;
  protected readonly kindShort: Record<ImmunizationKind, string> = {
    VACCINE: 'Vacuna',
    DEWORMING_INTERNAL: 'Parásitos internos',
    DEWORMING_EXTERNAL: 'Pulgas y garrapatas',
  };
  protected readonly shortcuts = NEXT_DUE_SHORTCUTS;
  protected readonly today = limaToday();
  protected readonly calendar = (day: string) => formatDate(day, 'calendar');
  protected readonly saving = signal(false);
  protected readonly submitted = signal(false);
  protected readonly money = money;
  protected readonly qty = formatQty;
  protected readonly monthYear = monthYear;
  protected readonly places = [
    { value: 'here', label: 'Aquí, en esta atención', hint: 'Va al carnet y se cobra' },
    { value: 'elsewhere', label: 'En otro lugar', hint: 'Solo va al carnet, sin cobro' },
  ] as const;
  protected readonly where = signal<'here' | 'elsewhere'>('here');
  /** Servicio elegido, 'none' = sin cobro, null = falta elegir */
  protected readonly serviceChoice = signal<number | 'none' | null>(null);
  protected readonly batchChoice = signal<number | null>(null);

  protected readonly form = new FormGroup({
    kind: new FormControl<ImmunizationKind>('VACCINE', { nonNullable: true }),
    name: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.minLength(2), Validators.maxLength(100)],
    }),
    laboratory: new FormControl('', { nonNullable: true }),
    batchNumber: new FormControl('', { nonNullable: true }),
    appliedAt: new FormControl('', { nonNullable: true }),
    externalClinic: new FormControl('', { nonNullable: true }),
    nextDueAt: new FormControl('', { nonNullable: true }),
    notes: new FormControl('', { nonNullable: true }),
  });

  protected readonly kind = toSignal(this.form.controls.kind.valueChanges, {
    initialValue: this.form.controls.kind.value,
  });
  private readonly appliedAt = toSignal(this.form.controls.appliedAt.valueChanges, {
    initialValue: '',
  });
  protected readonly suggestions = computed(() => COMMON_IMMUNIZATIONS[this.kind()]);
  /** Antecedente: sin atención, o aplicada en otro lugar */
  protected readonly history = computed(() => !this.visitId() || this.where() === 'elsewhere');
  /** Aplicada aquí: se elige el servicio que se cobra y el lote */
  protected readonly charging = computed(() => !this.history());
  protected readonly optionsRes = rxResource({
    params: () => (this.charging() ? { kind: this.kind(), visitId: this.visitId() } : undefined),
    stream: ({ params }) => (params ? this.api.options(params.kind, params.visitId) : of([])),
  });
  protected readonly options = loaded(this.optionsRes);
  protected readonly service = computed<ImmunizationOption | null>(() => {
    const choice = this.serviceChoice();
    return typeof choice === 'number'
      ? ((this.options() ?? []).find((o) => o.id === choice) ?? null)
      : null;
  });
  /** El lote se escribe a mano si no sale de una lista del stock */
  protected readonly manualLot = computed(() => {
    if (!this.charging()) return true;
    const s = this.service();
    if (!s) return this.serviceChoice() === 'none';
    return !s.inAccount && !s.batches.length;
  });
  protected readonly submitLabel = computed(() => {
    if (this.history()) return 'Agregar al carnet';
    const s = this.service();
    if (s?.inAccount) return 'Aplicar (ya está en la cuenta)';
    if (s) return `Aplicar y cobrar ${money(s.price)}`;
    return this.serviceChoice() === 'none' ? 'Aplicar sin cobro' : 'Aplicar';
  });

  constructor() {
    // Al llegar los servicios: el ya elegido, el único que hay o «Sin cobro» si no hay ninguno
    effect(() => {
      const list = this.options();
      if (!list || !this.charging()) return;
      untracked(() => {
        const current = this.serviceChoice();
        if (
          current === 'none' ||
          (typeof current === 'number' && list.some((o) => o.id === current))
        )
          return;
        const preset = this.presetServiceId();
        const pick =
          list.find((o) => o.id === preset)?.id ?? (list.length === 1 ? list[0].id : null);
        if (pick !== null) this.chooseService(pick);
        else if (!list.length) this.serviceChoice.set('none');
        else this.serviceChoice.set(null);
      });
    });
    effect(() => {
      const kind = this.presetKind();
      if (kind) untracked(() => this.form.controls.kind.setValue(kind));
    });
  }

  protected chooseService(choice: number | 'none'): void {
    const before = this.service();
    this.serviceChoice.set(choice);
    const s = this.service();
    this.batchChoice.set(s?.batches[0]?.id ?? null);
    // El nombre del carnet sale de la vacuna del servicio (se puede cambiar)
    const name = this.form.controls.name;
    const auto = (o: ImmunizationOption | null) => (o ? (o.product?.name ?? o.name) : '');
    if (s && (!name.value.trim() || name.value === auto(before))) name.setValue(auto(s));
  }
  /** Desde dónde se cuentan los atajos del refuerzo */
  protected readonly base = computed(() =>
    this.visitId() ? this.today : this.appliedAt() || this.today,
  );

  protected setKind(kind: ImmunizationKind): void {
    if (kind === this.form.controls.kind.value) return;
    this.form.controls.kind.setValue(kind);
    // Otro tipo, otros servicios
    const name = this.form.controls.name;
    const s = this.service();
    if (s && name.value === (s.product?.name ?? s.name)) name.setValue('');
    this.serviceChoice.set(null);
    this.batchChoice.set(null);
  }

  protected dueFrom(days: number): string {
    return addDays(this.base(), days);
  }

  protected setDue(days: number | null): void {
    this.form.controls.nextDueAt.setValue(days === null ? '' : this.dueFrom(days));
    this.form.controls.nextDueAt.markAsTouched();
  }

  protected invalid(control: { invalid: boolean; touched: boolean }): boolean {
    return control.invalid && control.touched;
  }

  protected submit(): void {
    if (this.saving()) return;
    this.submitted.set(true);
    const v = this.form.getRawValue();
    const history = this.history();
    // Validaciones que dependen de otros campos
    this.form.controls.appliedAt.setErrors(
      history && (!v.appliedAt || v.appliedAt > this.today) ? { date: true } : null,
    );
    this.form.controls.nextDueAt.setErrors(
      v.nextDueAt && v.nextDueAt <= this.base() ? { order: true } : null,
    );
    if (this.form.invalid || (this.charging() && this.serviceChoice() === null)) {
      this.form.markAllAsTouched();
      return;
    }
    const s = history ? null : this.service();
    this.saving.set(true);
    this.api
      .create({
        petId: this.petId(),
        visitId: history ? undefined : (this.visitId() ?? undefined),
        kind: v.kind,
        careServiceId: s?.id,
        batchId: s && !s.inAccount ? (this.batchChoice() ?? undefined) : undefined,
        name: v.name.trim(),
        laboratory: v.laboratory.trim() || null,
        batchNumber: this.manualLot() ? v.batchNumber.trim() || null : null,
        appliedAt: history ? v.appliedAt : undefined,
        nextDueAt: v.nextDueAt || null,
        external: history ? true : undefined,
        externalClinic: history ? v.externalClinic.trim() || null : null,
        notes: v.notes.trim() || null,
      })
      .subscribe({
        next: (item) => {
          this.saving.set(false);
          this.toast.success(
            s?.inAccount
              ? `Se aplicó ${item.name}: quedó en el carnet (ya estaba en la cuenta).`
              : s
                ? `Se aplicó ${item.name}: quedó en el carnet y en la cuenta (${money(s.price)}).`
                : `Se agregó ${item.name} al carnet${history ? '' : ' sin cobro'}.`,
          );
          this.form.reset({ kind: v.kind });
          this.submitted.set(false);
          this.serviceChoice.set(null);
          this.optionsRes.reload();
          this.saved.emit(item);
        },
        error: (error: unknown) => {
          this.saving.set(false);
          this.toast.error(apiErrorMessage(error));
        },
      });
  }
}
