import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnInit,
  afterNextRender,
  computed,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { catchError, debounceTime, distinctUntilChanged, map, of, switchMap } from 'rxjs';
import { BillingService } from '../../core/services/billing.service';
import {
  DOCUMENT_LABELS,
  DOCUMENT_SHORT,
  DocumentType,
  NewClient,
} from '../../core/services/clients.models';
import { ClientsService } from '../../core/services/clients.service';
import { QueueService } from '../../core/services/queue.service';
import { IconComponent } from '../../shared/ui/icon/icon.component';
import { ToastService } from '../../shared/ui/toast/toast.service';
import {
  DOCUMENT_ERRORS,
  DOCUMENT_HINTS,
  documentValidator,
  isValidDocument,
  mobileValidator,
  normalizeDocNumber,
  normalizePhone,
} from '../../shared/utils/peru';
import { apiErrorMessage } from '../../shared/utils/validators';
import { PetFieldsComponent } from './pet-fields/pet-fields.component';
import { createPetForm, toPetInput } from './pet-fields/pet-form';
import { BackLinkComponent } from '../../shared/ui/back-link/back-link.component';

type DocChoice = DocumentType | 'NONE';
type Duplicate = { id: number; name: string; phone: string; active: boolean };

const DOC_CHOICES: DocChoice[] = ['DNI', 'CE', 'RUC', 'PASSPORT', 'NONE'];

/** Lo registrado en esta visita: la pantalla se queda para seguir registrando sin volver */
interface Registered {
  id: number;
  name: string;
  pet: string | null;
  queued: boolean;
}

/** Registro rápido: dueño + mascota en una sola pantalla (meta: menos de 1 minuto). */
@Component({
  selector: 'app-new-client-page',
  imports: [BackLinkComponent, ReactiveFormsModule, RouterLink, IconComponent, PetFieldsComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './new-client.page.html',
})
export class NewClientPage implements OnInit {
  private readonly clients = inject(ClientsService);
  private readonly queue = inject(QueueService);
  private readonly toast = inject(ToastService);

  private readonly billing = inject(BillingService);
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly docInput = viewChild<ElementRef<HTMLInputElement>>('docInput');

  protected readonly docChoices = DOC_CHOICES;
  protected readonly docShort: Record<DocChoice, string> = {
    ...DOCUMENT_SHORT,
    NONE: 'Sin documento',
  };
  protected readonly docLabels = DOCUMENT_LABELS;
  protected readonly docHints = DOCUMENT_HINTS;
  protected readonly docErrors = DOCUMENT_ERRORS;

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
    email: new FormControl('', {
      nonNullable: true,
      validators: [Validators.email, Validators.maxLength(120)],
    }),
    address: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(200)] }),
    district: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(60)] }),
    /** Viene marcada: recepción le pregunta al cliente y la desmarca si no autoriza */
    consent: new FormControl(true, { nonNullable: true, validators: [Validators.requiredTrue] }),
    marketingConsent: new FormControl(false, { nonNullable: true }),
    pet: createPetForm(),
    reason: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(200)] }),
    urgent: new FormControl(false, { nonNullable: true }),
  });

  protected readonly docType = toSignal(this.form.controls.docType.valueChanges, {
    initialValue: this.form.controls.docType.value,
  });
  protected readonly includePet = signal(true);
  protected readonly saving = signal<'save' | 'queue' | null>(null);
  protected readonly duplicate = signal<Duplicate | null>(null);
  protected readonly registered = signal<Registered[]>([]);

  /** Nombre que llegó solo con el DNI o el RUC (si se corrige a mano, ya no se pisa) */
  protected readonly autoName = signal<string | null>(null);
  protected readonly nameValue = toSignal(this.form.controls.name.valueChanges, {
    initialValue: '',
  });
  protected readonly nameFound = computed(
    () => !!this.autoName() && this.nameValue() === this.autoName(),
  );
  /** El celular ya es de otro cliente: se avisa, no bloquea (puede ser un familiar) */
  protected readonly phoneOwner = signal<{
    id: number;
    name: string;
    active: boolean;
    pets: string[];
  } | null>(null);
  protected readonly consentText = toSignal(
    this.clients.consentText().pipe(catchError(() => of(null))),
  );
  /** Tipo de documento para textos y límites (cuando no es "sin documento"). */
  protected readonly docKind = computed<DocumentType>(() => {
    const type = this.docType();
    return type === 'NONE' ? 'DNI' : type;
  });
  protected readonly nameLabel = computed(() =>
    this.docType() === 'RUC' ? 'Razón social' : 'Nombres y apellidos',
  );

  constructor() {
    this.form.controls.docType.valueChanges.subscribe(() => {
      this.duplicate.set(null);
      this.form.controls.docNumber.updateValueAndValidity();
      this.docInput()?.nativeElement.focus();
    });
    this.form.controls.docNumber.valueChanges.subscribe(() => this.duplicate.set(null));
    // DNI o RUC completo: avisa si ya es cliente y, si no, trae el nombre (la clínica o APISPERU)
    this.form.controls.docNumber.valueChanges
      .pipe(
        map((value) => normalizeDocNumber(value)),
        debounceTime(300),
        distinctUntilChanged(),
      )
      .subscribe(() => this.checkDuplicate(true));
    this.form.controls.phone.valueChanges
      .pipe(
        map((value) => normalizePhone(value)),
        debounceTime(300),
        distinctUntilChanged(),
        switchMap((phone) =>
          /^9\d{8}$/.test(phone)
            ? this.clients.lookupPhone(phone).pipe(catchError(() => of({ client: null })))
            : of({ client: null }),
        ),
      )
      .subscribe(({ client }) => this.phoneOwner.set(client));
    afterNextRender(() => this.docInput()?.nativeElement.focus());
  }

  /** ?buscar=… (desde "Agregar a la cola" sin resultados): lo escrito no se vuelve a teclear */
  readonly buscar = input<string>();

  ngOnInit(): void {
    const q = this.buscar()?.trim();
    if (!q) return;
    const digits = q.replace(/[\s-]/g, '');
    if (/^9\d{8}$/.test(digits)) this.form.controls.phone.setValue(digits);
    else if (/^\d{8}$/.test(digits)) {
      this.form.controls.docType.setValue('DNI');
      this.form.controls.docNumber.setValue(digits);
    } else if (/^(10|20)\d{9}$/.test(digits)) {
      this.form.controls.docType.setValue('RUC');
      this.form.controls.docNumber.setValue(digits);
    } else if (!/\d/.test(q)) this.form.controls.name.setValue(q.slice(0, 150));
  }

  private currentDocType(): DocumentType | null {
    const type = this.form?.controls.docType.value;
    return type && type !== 'NONE' ? type : null;
  }

  /**
   * Al completar o salir del documento: si ya está registrado, se avisa antes de llenar el resto;
   * si no, con DNI o RUC el nombre se llena solo (se puede corregir).
   */
  protected checkDuplicate(fill = false): void {
    const type = this.currentDocType();
    const number = normalizeDocNumber(this.form.controls.docNumber.value);
    if (!type || !isValidDocument(type, number)) return;
    this.clients
      .lookup(type, number)
      .pipe(catchError(() => of({ client: null })))
      .subscribe(({ client }) => {
        this.duplicate.set(client);
        if (!client && fill && (type === 'DNI' || type === 'RUC')) this.fillName(type, number);
      });
  }

  private fillName(type: 'DNI' | 'RUC', number: string): void {
    const name = this.form.controls.name;
    // No pisa lo que recepción ya escribió a mano
    if (name.value.trim() && name.value !== this.autoName()) return;
    this.billing
      .lookup(type, number)
      .pipe(catchError(() => of(null)))
      .subscribe((found) => {
        if (normalizeDocNumber(this.form.controls.docNumber.value) !== number) return;
        if (!found?.name || (name.value.trim() && name.value !== this.autoName())) return;
        const value = found.name.slice(0, 150);
        this.autoName.set(value);
        name.setValue(value);
        if (found.address && type === 'RUC' && !this.form.controls.address.value)
          this.form.controls.address.setValue(found.address.slice(0, 200));
      });
  }

  protected togglePet(include: boolean): void {
    this.includePet.set(include);
    const pet = this.form.controls.pet;
    if (include) pet.enable();
    else pet.disable();
  }

  protected submit(mode: 'save' | 'queue'): void {
    if (this.saving()) return;
    if (this.duplicate()) {
      this.focus('#duplicate-alert');
      return;
    }
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      // Esperar a que se pinten los errores y llevar el foco al primero
      setTimeout(() => this.focus('[aria-invalid="true"]', '.field-error'));
      return;
    }

    const v = this.form.getRawValue();
    const docType = this.currentDocType();
    const data: NewClient = {
      docType,
      docNumber: docType ? normalizeDocNumber(v.docNumber) : null,
      name: v.name.trim(),
      phone: normalizePhone(v.phone),
      email: v.email.trim().toLowerCase() || null,
      address: v.address.trim() || null,
      district: v.district.trim() || null,
      notes: null,
      marketingConsent: v.marketingConsent,
      consent: true,
      pet: this.includePet() ? toPetInput(this.form.controls.pet) : undefined,
    };
    const toQueue = mode === 'queue' && this.includePet();

    this.saving.set(mode);
    this.clients.create(data).subscribe({
      next: (client) => {
        const pet = client.pets[0];
        const entry: Registered = {
          id: client.id,
          name: client.name,
          pet: pet?.name ?? null,
          queued: false,
        };
        if (!toQueue || !pet) {
          this.toast.success(`${client.name} quedó registrado`);
          this.done(entry);
          return;
        }
        this.queue
          .add({ petId: pet.id, urgent: v.urgent, reason: v.reason.trim() || null })
          .subscribe({
            next: () => {
              this.toast.success(`${pet.name} está en la cola de hoy`);
              this.done({ ...entry, queued: true });
            },
            error: (error: unknown) => {
              this.toast.error(
                `Cliente guardado, pero no se pudo poner en cola: ${apiErrorMessage(error)}`,
              );
              this.done(entry);
            },
          });
      },
      error: (error: unknown) => {
        this.saving.set(null);
        this.toast.error(apiErrorMessage(error));
      },
    });
  }

  protected invalid(name: 'docNumber' | 'name' | 'phone' | 'email' | 'consent'): boolean {
    const control = this.form.controls[name];
    return control.invalid && control.touched;
  }

  /** Guardado: se anota arriba y el formulario queda limpio para el siguiente cliente */
  private done(entry: Registered): void {
    this.registered.update((list) => [entry, ...list]);
    this.form.reset();
    this.togglePet(true);
    this.duplicate.set(null);
    this.autoName.set(null);
    this.phoneOwner.set(null);
    this.saving.set(null);
    (this.host.nativeElement as HTMLElement).scrollIntoView?.({ block: 'start' });
    setTimeout(() => this.docInput()?.nativeElement.focus());
  }

  /** Lleva el foco al primer elemento que coincida; si no es enfocable (un error de la especie), lo muestra. */
  private focus(selector: string, fallback?: string): void {
    const root = this.host.nativeElement as HTMLElement;
    const target = root.querySelector<HTMLElement>(selector);
    if (target) {
      target.focus();
      return;
    }
    if (fallback) root.querySelector<HTMLElement>(fallback)?.scrollIntoView?.({ block: 'center' });
  }
}
