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
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { catchError, debounceTime, distinctUntilChanged, filter, map, of, switchMap } from 'rxjs';
import { BillingService } from '../../../core/services/billing.service';
import {
  ClientDetail,
  DOCUMENT_LABELS,
  DOCUMENT_SHORT,
  DocumentType,
  SPECIES,
  SPECIES_LABELS,
  Species,
} from '../../../core/services/clients.models';
import { ClientsService } from '../../../core/services/clients.service';
import {
  DOCUMENT_ERRORS,
  documentValidator,
  isValidDocument,
  mobileValidator,
  normalizeDocNumber,
  normalizePhone,
} from '../../utils/peru';
import { apiErrorMessage } from '../../utils/validators';
import { IconComponent } from '../icon/icon.component';
import { ModalComponent } from '../modal/modal.component';
import { CapitalizeFirstDirective } from '../../directives/capitalize-first.directive';

type DocChoice = DocumentType | 'NONE';
const DOC_CHOICES: DocChoice[] = ['DNI', 'CE', 'RUC', 'PASSPORT', 'NONE'];
/** Perro y gato a un toque; el resto en "Otra" */
const QUICK_SPECIES: Species[] = ['DOG', 'CAT'];

/** Lo que vuelve al guardar: el cliente con su mascota recién creada */
export interface QuickClientResult {
  client: ClientDetail;
  petId: number;
}

/**
 * Cliente nuevo sin salir de la pantalla (ingreso a grooming, cola, citas, presupuestos): lo justo
 * para atender. Documento obligatorio como en Nuevo cliente (o "Sin documento"), nombre, celular y
 * la mascota (nombre, especie, raza, peso). Lo demás se completa después en su ficha.
 */
@Component({
  selector: 'app-quick-client',
  imports: [ReactiveFormsModule, ModalComponent, IconComponent, CapitalizeFirstDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-modal
      [open]="open()"
      title="Cliente nuevo"
      description="Lo justo para atender. Lo demás se completa en su ficha."
      [compact]="true"
      (closed)="cancelled.emit()"
    >
      <form
        [id]="uid + '-form'"
        class="space-y-5"
        [formGroup]="form"
        (submit)="$event.preventDefault(); save()"
        novalidate
      >
        @if (error(); as message) {
          <p
            class="rounded-xl bg-rose-50 px-3.5 py-2.5 text-sm text-rose-800 ring-1 ring-rose-200"
            role="alert"
          >
            {{ message }}
          </p>
        }
        <fieldset class="space-y-3">
          <legend class="text-sm font-semibold text-slate-900">Dueño</legend>
          <div class="grid gap-3 sm:grid-cols-2">
            <div class="sm:col-span-2">
              <label [for]="uid + '-doc'" class="field-label">
                Documento <span class="text-rose-600" aria-hidden="true">*</span>
              </label>
              <div class="mt-1.5 flex">
                <label [for]="uid + '-doctype'" class="sr-only">Tipo de documento</label>
                <select
                  [id]="uid + '-doctype'"
                  formControlName="docType"
                  class="field-input mt-0 w-36 flex-none rounded-r-none pr-8"
                >
                  @for (c of docChoices; track c) {
                    <option [value]="c">{{ docShort[c] }}</option>
                  }
                </select>
                @if (docType() !== 'NONE') {
                  <input
                    [id]="uid + '-doc'"
                    formControlName="docNumber"
                    class="field-input mt-0 -ml-px min-w-0 flex-1 rounded-l-none tabular-nums"
                    autocomplete="off"
                    [attr.inputmode]="
                      docKind() === 'DNI' || docKind() === 'RUC' ? 'numeric' : 'text'
                    "
                    [attr.maxlength]="docKind() === 'DNI' ? 8 : docKind() === 'RUC' ? 11 : 12"
                    [attr.aria-label]="'N.º de ' + docLabels[docKind()]"
                    [attr.aria-invalid]="invalid('docNumber')"
                  />
                } @else {
                  <p
                    class="field-input mt-0 -ml-px flex flex-1 items-center rounded-l-none bg-slate-50 text-slate-600"
                  >
                    Se registra sin documento
                  </p>
                }
              </div>
              @if (invalid('docNumber')) {
                <p class="field-error">{{ docErrors[docKind()] }}</p>
              }
            </div>

            @if (duplicate(); as dup) {
              <div
                class="flex flex-wrap items-center gap-3 rounded-xl bg-maiz-100 px-3.5 py-3 text-sm text-amber-950 ring-1 ring-amber-600/25 sm:col-span-2"
                role="alert"
              >
                <app-icon name="info" class="size-5 shrink-0" />
                <p class="min-w-0 flex-1">
                  Ya está registrado: <strong class="font-semibold">{{ dup.name }}</strong>
                </p>
                <button
                  type="button"
                  class="btn btn-secondary h-10 px-3 text-sm"
                  (click)="useExisting.emit(dup.docNumber)"
                >
                  Buscarlo
                </button>
              </div>
            }

            <div>
              <label [for]="uid + '-name'" class="field-label">
                {{ docType() === 'RUC' ? 'Razón social' : 'Nombres y apellidos' }}
                <span class="text-rose-600" aria-hidden="true">*</span>
              </label>
              <input
                [id]="uid + '-name'"
                formControlName="name"
                class="field-input"
                autocomplete="off"
                maxlength="150"
                [attr.aria-invalid]="invalid('name')"
              />
              @if (invalid('name')) {
                <p class="field-error">Ingresa el nombre (mínimo 3 letras)</p>
              }
            </div>
            <div>
              <label [for]="uid + '-phone'" class="field-label">
                Celular <span class="text-rose-600" aria-hidden="true">*</span>
              </label>
              <input
                [id]="uid + '-phone'"
                type="tel"
                inputmode="numeric"
                formControlName="phone"
                class="field-input tabular-nums"
                autocomplete="off"
                placeholder="987 654 321"
                [attr.aria-invalid]="invalid('phone')"
              />
              @if (invalid('phone')) {
                <p class="field-error">Celular de 9 dígitos que empiece con 9</p>
              }
            </div>
          </div>
        </fieldset>

        <fieldset class="space-y-3" formGroupName="pet">
          <legend class="text-sm font-semibold text-slate-900">Mascota</legend>
          <div class="grid gap-3 sm:grid-cols-2">
            <div>
              <label [for]="uid + '-pet'" class="field-label">
                Nombre <span class="text-rose-600" aria-hidden="true">*</span>
              </label>
              <input
                [id]="uid + '-pet'"
                formControlName="name"
                appCapitalizeFirst
                class="field-input"
                autocomplete="off"
                maxlength="60"
                [attr.aria-invalid]="invalid('pet.name')"
              />
              @if (invalid('pet.name')) {
                <p class="field-error">Ingresa el nombre de la mascota</p>
              }
            </div>
            <div>
              <span [id]="uid + '-species'" class="field-label">
                Especie <span class="text-rose-600" aria-hidden="true">*</span>
              </span>
              <div
                class="mt-1.5 grid grid-cols-3 gap-1.5"
                role="radiogroup"
                [attr.aria-labelledby]="uid + '-species'"
              >
                @for (s of quickSpecies; track s) {
                  <button
                    type="button"
                    role="radio"
                    [attr.aria-checked]="species() === s"
                    class="h-11 rounded-xl text-sm font-medium ring-1 transition-colors"
                    [class]="
                      species() === s
                        ? 'bg-anil-50 text-anil-800 ring-2 ring-anil-600'
                        : 'bg-white text-slate-700 ring-slate-300 hover:bg-slate-50'
                    "
                    (click)="setSpecies(s)"
                  >
                    {{ speciesLabels[s] }}
                  </button>
                }
                <button
                  type="button"
                  role="radio"
                  [attr.aria-checked]="otherSpecies()"
                  class="h-11 rounded-xl text-sm font-medium ring-1 transition-colors"
                  [class]="
                    otherSpecies()
                      ? 'bg-anil-50 text-anil-800 ring-2 ring-anil-600'
                      : 'bg-white text-slate-700 ring-slate-300 hover:bg-slate-50'
                  "
                  (click)="setSpecies('RABBIT')"
                >
                  Otra
                </button>
              </div>
              @if (otherSpecies()) {
                <label [for]="uid + '-species-other'" class="sr-only">Cuál especie</label>
                <select
                  [id]="uid + '-species-other'"
                  class="field-input mt-2"
                  formControlName="species"
                >
                  @for (s of otherSpeciesList; track s) {
                    <option [value]="s">{{ speciesLabels[s] }}</option>
                  }
                </select>
              }
              @if (invalid('pet.species')) {
                <p class="field-error">Elige la especie</p>
              }
            </div>
            <div>
              <label [for]="uid + '-breed'" class="field-label">Raza</label>
              <input
                [id]="uid + '-breed'"
                formControlName="breed"
                class="field-input"
                autocomplete="off"
                maxlength="60"
              />
            </div>
            <div>
              <label [for]="uid + '-weight'" class="field-label">Peso (kg)</label>
              <input
                [id]="uid + '-weight'"
                type="number"
                inputmode="decimal"
                step="0.1"
                min="0.01"
                formControlName="weightKg"
                class="field-input tabular-nums"
                [attr.aria-invalid]="invalid('pet.weightKg')"
              />
              @if (invalid('pet.weightKg')) {
                <p class="field-error">Revisa el peso</p>
              }
            </div>
          </div>
        </fieldset>

        @if (showText()) {
          <p
            class="rounded-xl bg-slate-50 px-4 py-3 text-xs leading-relaxed text-slate-700 ring-1 ring-slate-200"
          >
            {{ consentText()?.text ?? 'Cargando el texto…' }}
          </p>
        }
      </form>

      <ng-container modal-actions>
        <p class="order-last max-w-xs text-xs text-slate-600 sm:order-first sm:mr-auto">
          Al guardar confirmas que el cliente autorizó el uso de sus datos.
          <button
            type="button"
            class="font-medium text-anil-700 underline underline-offset-2"
            [attr.aria-expanded]="showText()"
            (click)="toggleText()"
          >
            {{ showText() ? 'Ocultar texto' : 'Ver texto' }}
          </button>
        </p>
        <button type="button" class="btn btn-secondary" (click)="cancelled.emit()">Cancelar</button>
        <button
          type="submit"
          [attr.form]="uid + '-form'"
          class="btn btn-primary"
          [disabled]="saving()"
        >
          @if (saving()) {
            <app-icon name="loader" class="size-4 animate-spin" />
          }
          {{ petName() ? 'Guardar y elegir a ' + petName() : 'Guardar' }}
        </button>
      </ng-container>
    </app-modal>
  `,
})
export class QuickClientComponent {
  private readonly clients = inject(ClientsService);
  private readonly billing = inject(BillingService);
  private static seq = 0;
  protected readonly uid = `qc-${++QuickClientComponent.seq}`;

  readonly open = input(false);
  /** Lo escrito en el buscador: números al documento o al celular, letras al nombre */
  readonly query = input('');
  readonly created = output<QuickClientResult>();
  /** El documento ya es de un cliente: se busca en el buscador para elegir su mascota */
  readonly useExisting = output<string>();
  readonly cancelled = output<void>();

  protected readonly docChoices = DOC_CHOICES;
  protected readonly docShort: Record<DocChoice, string> = {
    ...DOCUMENT_SHORT,
    NONE: 'Sin documento',
  };
  protected readonly docLabels = DOCUMENT_LABELS;
  protected readonly docErrors = DOCUMENT_ERRORS;
  protected readonly speciesLabels = SPECIES_LABELS;
  protected readonly quickSpecies = QUICK_SPECIES;
  protected readonly otherSpeciesList = SPECIES.filter((s) => !QUICK_SPECIES.includes(s));

  protected readonly saving = signal(false);
  protected readonly submitted = signal(false);
  protected readonly showText = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly duplicate = signal<{ name: string; docNumber: string } | null>(null);
  private autoName = '';

  protected readonly form = new FormGroup({
    docType: new FormControl<DocChoice>('DNI', { nonNullable: true }),
    docNumber: new FormControl('', {
      nonNullable: true,
      validators: [documentValidator(() => this.currentDocType())],
    }),
    name: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.minLength(3), Validators.maxLength(150)],
    }),
    phone: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, mobileValidator],
    }),
    pet: new FormGroup({
      name: new FormControl('', {
        nonNullable: true,
        validators: [Validators.required, Validators.maxLength(60)],
      }),
      species: new FormControl<Species | null>(null, { validators: [Validators.required] }),
      breed: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(60)] }),
      weightKg: new FormControl<number | null>(null, [
        Validators.min(0.01),
        Validators.max(999.99),
      ]),
    }),
  });

  protected readonly docType = toSignal(this.form.controls.docType.valueChanges, {
    initialValue: this.form.controls.docType.value,
  });
  protected readonly docKind = computed<DocumentType>(() => {
    const type = this.docType();
    return type === 'NONE' ? 'DNI' : type;
  });
  protected readonly species = toSignal(this.form.controls.pet.controls.species.valueChanges, {
    initialValue: null,
  });
  protected readonly otherSpecies = computed(() => {
    const s = this.species();
    return !!s && !QUICK_SPECIES.includes(s);
  });
  protected readonly petName = toSignal(
    this.form.controls.pet.controls.name.valueChanges.pipe(map((v) => v.trim().slice(0, 20))),
    { initialValue: '' },
  );
  /** El texto del consentimiento se pide solo si lo quieren leer */
  protected readonly consentText = signal<{ text: string } | null>(null);

  constructor() {
    // Al abrir: formulario limpio con lo que se escribió en el buscador
    effect(() => {
      if (!this.open()) return;
      const q = this.query().trim();
      untracked(() => this.reset(q));
    });
    this.form.controls.docType.valueChanges.subscribe(() => {
      this.duplicate.set(null);
      this.form.controls.docNumber.updateValueAndValidity();
    });
    // Documento completo: avisa si ya es cliente; si no, el nombre se llena solo (DNI o RUC)
    this.form.controls.docNumber.valueChanges
      .pipe(
        map((v) => normalizeDocNumber(v)),
        debounceTime(300),
        distinctUntilChanged(),
        map((number) => ({ type: this.currentDocType(), number })),
        filter(
          (d): d is { type: DocumentType; number: string } =>
            !!d.type && isValidDocument(d.type, d.number),
        ),
        switchMap((d) =>
          this.clients.lookup(d.type, d.number).pipe(
            catchError(() => of({ client: null })),
            map(({ client }) => ({ ...d, client })),
          ),
        ),
      )
      .subscribe(({ type, number, client }) => {
        this.duplicate.set(client ? { name: client.name, docNumber: number } : null);
        if (!client && (type === 'DNI' || type === 'RUC')) this.fillName(type, number);
      });
  }

  protected invalid(path: string): boolean {
    const c = this.form.get(path);
    return !!c && c.invalid && (c.touched || this.submitted());
  }

  protected toggleText(): void {
    this.showText.update((v) => !v);
    if (this.showText() && !this.consentText())
      this.clients
        .consentText()
        .pipe(catchError(() => of({ text: 'No se pudo cargar el texto.' })))
        .subscribe((t) => this.consentText.set(t));
  }

  protected setSpecies(s: Species): void {
    const c = this.form.controls.pet.controls.species;
    c.setValue(s);
    c.markAsTouched();
  }

  protected save(): void {
    if (this.saving()) return;
    this.submitted.set(true);
    if (this.duplicate()) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const v = this.form.getRawValue();
    const docType = this.currentDocType();
    this.saving.set(true);
    this.clients
      .create({
        docType,
        docNumber: docType ? normalizeDocNumber(v.docNumber) : null,
        name: v.name.trim(),
        phone: normalizePhone(v.phone),
        email: null,
        address: null,
        district: null,
        notes: null,
        marketingConsent: false,
        consent: true,
        pet: {
          name: v.pet.name.trim(),
          species: v.pet.species as Species,
          breed: v.pet.breed.trim() || null,
          sex: null,
          neutered: false,
          birthDate: null,
          birthDateEstimated: false,
          weightKg: v.pet.weightKg == null ? null : Math.round(v.pet.weightKg * 100) / 100,
          color: null,
          microchip: null,
          allergies: null,
          aggressive: false,
          aggressiveNote: null,
          notes: null,
        },
      })
      .subscribe({
        next: (client) => {
          this.saving.set(false);
          const pet = client.pets[0];
          if (pet) this.created.emit({ client, petId: pet.id });
        },
        error: (error: unknown) => {
          this.saving.set(false);
          this.error.set(apiErrorMessage(error, 'No se pudo registrar al cliente.'));
        },
      });
  }

  private currentDocType(): DocumentType | null {
    const type = this.form?.controls.docType.value;
    return type && type !== 'NONE' ? type : null;
  }

  private fillName(type: 'DNI' | 'RUC', number: string): void {
    const name = this.form.controls.name;
    if (name.value.trim() && name.value !== this.autoName) return;
    this.billing
      .lookup(type, number)
      .pipe(catchError(() => of(null)))
      .subscribe((found) => {
        if (normalizeDocNumber(this.form.controls.docNumber.value) !== number) return;
        if (!found?.name || (name.value.trim() && name.value !== this.autoName)) return;
        this.autoName = found.name.slice(0, 150);
        name.setValue(this.autoName);
      });
  }

  private reset(q: string): void {
    this.submitted.set(false);
    this.saving.set(false);
    this.showText.set(false);
    this.duplicate.set(null);
    this.error.set(null);
    this.autoName = '';
    this.form.reset({ docType: 'DNI' });
    const digits = q.replace(/[\s-]/g, '');
    if (/^9\d{8}$/.test(digits)) this.form.controls.phone.setValue(digits);
    else if (/^(10|20)\d{9}$/.test(digits)) {
      this.form.controls.docType.setValue('RUC');
      this.form.controls.docNumber.setValue(digits);
    } else if (/^\d{1,12}$/.test(digits)) this.form.controls.docNumber.setValue(digits);
    else if (q && !/\d/.test(q)) this.form.controls.name.setValue(q.slice(0, 150));
  }
}
