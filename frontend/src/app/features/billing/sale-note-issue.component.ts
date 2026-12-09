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
import { FormControl } from '@angular/forms';
import { Router } from '@angular/router';
import { startWith } from 'rxjs';
import {
  BOLETA_ID_THRESHOLD,
  BillingStatus,
  DocumentChoice,
  DocumentOption,
  DocumentSummary,
} from '../../core/services/billing.models';
import { ReceiptTicket } from '../../core/services/cash.models';
import { BillingService } from '../../core/services/billing.service';
import { CashService } from '../../core/services/cash.service';
import {
  BuyerFieldsComponent,
  BuyerMode,
  buyerForm,
  buyerPayload,
} from '../../shared/ui/buyer-fields/buyer-fields.component';
import { DocumentChoiceComponent } from '../../shared/ui/document-choice/document-choice.component';
import { IconComponent } from '../../shared/ui/icon/icon.component';
import { ModalComponent } from '../../shared/ui/modal/modal.component';
import { ToastService } from '../../shared/ui/toast/toast.service';
import { dayMonth, limaToday } from '../../shared/utils/dates';
import { money } from '../../shared/utils/stock';
import { apiErrorMessage } from '../../shared/utils/validators';

/** Hasta anteayer el comprobante sale con la fecha de la venta (la misma regla que en Caja) */
const MAX_BACKDATE_DAYS = 2;

const OPTIONS: DocumentOption[] = [
  { value: 'BOLETA', label: 'Boleta', disabled: false, hint: null },
  { value: 'FACTURA', label: 'Factura', disabled: false, hint: null },
];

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

const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);

/**
 * "Boleta o factura de NV-…": el cliente pide comprobante después de un cobro que salió como nota
 * de venta. No cobra de nuevo ni toca la caja; la fecha es la de la venta hasta anteayer, si no hoy.
 * La usan la lista de Notas de venta y el ticket.
 */
@Component({
  selector: 'app-sale-note-issue',
  imports: [ModalComponent, DocumentChoiceComponent, BuyerFieldsComponent, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-modal
      [open]="receiptId() !== null"
      [title]="title()"
      [description]="subtitle()"
      [dismissible]="!saving()"
      (closed)="close()"
    >
      @if (ticket(); as t) {
        <div class="space-y-4" data-testid="sale-note-issue">
          @if (taken(); as message) {
            <p
              role="alert"
              class="flex items-start gap-2.5 rounded-xl bg-anil-50 px-3.5 py-3 text-sm text-anil-950 ring-1 ring-anil-100"
            >
              <app-icon name="check" class="mt-px size-[18px] shrink-0 text-anil-700" />
              <span>{{ message }}</span>
            </p>
          } @else if (error(); as message) {
            <p
              role="alert"
              class="flex items-start gap-2.5 rounded-xl bg-rose-50 px-3.5 py-3 text-sm text-rose-900 ring-1 ring-rose-200"
            >
              <app-icon name="alert" class="mt-px size-[18px] shrink-0" />
              <span>{{ message }}</span>
            </p>
          }

          <!-- Lo que se cobró: va igual en la boleta -->
          <div class="overflow-hidden rounded-xl ring-1 ring-slate-200">
            <ul class="divide-y divide-slate-100">
              @for (l of lines(); track l.chargeId) {
                <li class="flex justify-between gap-3 px-3.5 py-2.5 text-sm text-slate-800">
                  <span class="min-w-0 break-words">{{ l.description }}</span>
                  <span class="shrink-0 tabular-nums">{{ money(l.paid) }}</span>
                </li>
              }
            </ul>
            <div
              class="flex items-baseline justify-between border-t border-slate-100 bg-slate-50 px-3.5 py-2.5"
            >
              <span class="text-sm font-semibold text-slate-900">{{
                partial() ? 'Pagó en este cobro' : 'Total'
              }}</span>
              <span class="font-display text-lg font-bold text-slate-900 tabular-nums">{{
                money(t.totals.paid)
              }}</span>
            </div>
          </div>
          @if (partial()) {
            <p class="-mt-1.5 flex items-start gap-1.5 text-[13px] text-anil-800">
              <app-icon name="info" class="mt-0.5 size-3.5 shrink-0" />
              <span
                ><span class="font-semibold">Es un abono:</span> la {{ word() }} es solo por los
                {{ money(t.totals.paid) }} que pagó ese día.</span
              >
            </p>
          }

          @if (!taken()) {
            <app-document-choice
              class="block"
              [options]="options"
              [control]="kind"
              [simulated]="!!status()?.simulated"
              variant="tabs"
            />

            @if (buyerMode(); as mode) {
              <app-buyer-fields
                class="block"
                [form]="buyer"
                [mode]="mode"
                [clientId]="t.client.walkIn ? null : t.client.id"
                [clientName]="t.client.walkIn ? null : t.client.name"
              />
            } @else {
              <p
                class="rounded-xl bg-slate-50 px-3.5 py-2.5 text-sm text-slate-600 ring-1 ring-slate-200"
              >
                A nombre de
                <span class="font-semibold text-slate-900">{{ t.client.name }}</span>
                @if (!t.client.walkIn && t.client.docNumber) {
                  · {{ t.client.docType ?? 'Doc.' }} {{ t.client.docNumber }}
                }
              </p>
            }

            @if (keepsDate()) {
              <p class="flex items-start gap-2 text-sm text-slate-700" data-testid="issue-date">
                <app-icon name="calendar" class="mt-0.5 size-4 shrink-0 text-slate-500" />
                <span
                  >La {{ word() }} sale con fecha
                  <span class="font-semibold text-slate-900 tabular-nums">{{ saleDayShort() }}</span
                  >, el día de la venta.</span
                >
              </p>
            } @else {
              <div
                class="flex items-start gap-2.5 rounded-xl bg-amber-50 px-3.5 py-3 text-sm text-amber-900 ring-1 ring-amber-200"
                data-testid="issue-date"
              >
                <app-icon name="calendar" class="mt-0.5 size-4 shrink-0" />
                <div class="space-y-1">
                  <p>
                    La {{ word() }} sale con
                    <span class="font-semibold">fecha de hoy ({{ todayShort }})</span>. La venta fue
                    el {{ saleDayShort() }} y pasaron más de 2 días.
                  </p>
                  @if (otherMonth(); as month) {
                    <p>
                      <span class="font-semibold">Esta venta es de {{ month }}.</span> Avísale al
                      contador.
                    </p>
                  }
                </div>
              </div>
            }
            <p class="text-xs text-slate-500">
              No se cobra de nuevo: el dinero ya entró en la caja el {{ saleDayShort() }}.
            </p>
          }
        </div>
      } @else if (loadError(); as message) {
        <p role="alert" class="text-sm text-rose-700">{{ message }}</p>
      } @else {
        <div class="h-48 animate-pulse rounded-xl bg-slate-100" aria-busy="true"></div>
      }

      <div modal-actions class="contents">
        @if (taken()) {
          <button type="button" class="btn btn-secondary" (click)="close()">Cerrar</button>
          <button type="button" class="btn btn-primary" (click)="viewIssued()">
            Ver {{ takenWord() }}
          </button>
        } @else {
          <button type="button" class="btn btn-secondary" [disabled]="saving()" (click)="close()">
            Cancelar
          </button>
          <button
            type="button"
            class="btn btn-primary whitespace-nowrap"
            data-testid="sale-note-issue-submit"
            [disabled]="saving() || !ticket()"
            [attr.aria-busy]="saving() || null"
            (click)="submit()"
          >
            @if (saving()) {
              <span
                class="size-4 animate-spin rounded-full border-2 border-white/40 border-t-white motion-reduce:animate-none"
                aria-hidden="true"
              ></span>
              Emitiendo…
            } @else {
              Emitir {{ word() }} del {{ issueDayShort() }}
            }
          </button>
        }
      </div>
    </app-modal>
  `,
})
export class SaleNoteIssueComponent {
  private readonly cash = inject(CashService);
  private readonly billing = inject(BillingService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);

  /** Cobro (nota de venta) a emitir; null = cerrado */
  readonly receiptId = input<number | null>(null);
  readonly closed = output<void>();
  readonly issued = output<DocumentSummary>();

  protected readonly money = money;
  protected readonly options = OPTIONS;
  protected readonly todayShort = dayMonth(limaToday());
  protected readonly kind = new FormControl<DocumentChoice>('BOLETA', { nonNullable: true });
  protected readonly buyer = buyerForm();
  private readonly kindValue = toSignal(this.kind.valueChanges.pipe(startWith(this.kind.value)), {
    initialValue: this.kind.value,
  });

  protected readonly status = signal<BillingStatus | null>(null);
  protected readonly ticket = signal<ReceiptTicket | null>(null);
  protected readonly loadError = signal<string | null>(null);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  /** Otra persona ya la emitió: el mensaje del servidor */
  protected readonly taken = signal<string | null>(null);

  protected readonly word = computed(() => (this.kindValue() === 'FACTURA' ? 'factura' : 'boleta'));
  protected readonly takenWord = computed(() =>
    this.taken()?.includes('ya tiene factura') ? 'factura' : 'boleta',
  );
  protected readonly lines = computed(() => (this.ticket()?.lines ?? []).filter((l) => l.paid > 0));
  /** Pagó solo una parte de lo que debía: la boleta es por lo pagado */
  protected readonly partial = computed(() =>
    (this.ticket()?.lines ?? []).some((l) => l.paid < l.total),
  );
  private readonly saleDay = computed(() => {
    const t = this.ticket();
    return t ? limaToday(new Date(t.createdAt)) : limaToday();
  });
  protected readonly saleDayShort = computed(() => dayMonth(this.saleDay()));
  /** Hoy, ayer o anteayer: sale con la fecha de la venta */
  protected readonly keepsDate = computed(
    () => daysBetween(this.saleDay(), limaToday()) <= MAX_BACKDATE_DAYS,
  );
  protected readonly issueDayShort = computed(() =>
    this.keepsDate() ? this.saleDayShort() : this.todayShort,
  );
  protected readonly otherMonth = computed(() => {
    const day = this.saleDay();
    return day.slice(0, 7) !== limaToday().slice(0, 7) ? MONTHS[Number(day.slice(5, 7)) - 1] : null;
  });
  /** Con guion que no se parte: en celular "NV-000168" queda en una línea */
  protected readonly title = computed(
    () => `Boleta o factura de ${(this.ticket()?.code ?? '').replace('-', '\u2011')}`,
  );
  protected readonly subtitle = computed(() => {
    const t = this.ticket();
    if (!t) return '';
    const methods = [...new Set(t.payments.map((p) => p.label))].join(' + ');
    const day = limaToday(new Date(t.createdAt)).split('-').reverse().join('/');
    return `${t.client.name} · cobrado el ${day}${methods ? ' con ' + methods : ''}`;
  });
  /** Qué datos del comprador pide: RUC (factura), DNI (boleta de más de S/ 700 de cliente varios) */
  protected readonly buyerMode = computed<BuyerMode | null>(() => {
    const t = this.ticket();
    if (!t) return null;
    if (this.kindValue() === 'FACTURA') return 'RUC';
    const hasDoc = !t.client.walkIn && !!t.client.docType;
    return !hasDoc && t.totals.paid > BOLETA_ID_THRESHOLD ? 'DNI' : null;
  });

  constructor() {
    effect(() => {
      const id = this.receiptId();
      untracked(() => (id === null ? this.reset() : this.load(id)));
    });
  }

  private reset(): void {
    this.ticket.set(null);
    this.loadError.set(null);
    this.error.set(null);
    this.taken.set(null);
    this.saving.set(false);
    this.kind.setValue('BOLETA');
    this.buyer.reset();
    this.buyer.enable();
  }

  private load(id: number): void {
    this.reset();
    if (!this.status())
      this.billing.status().subscribe({
        next: (s) => this.status.set(s),
        error: () => this.status.set(null),
      });
    this.cash.ticket(id).subscribe({
      next: (t) => this.ticket.set(t),
      error: (error: unknown) =>
        this.loadError.set(apiErrorMessage(error, 'No se pudo cargar la nota de venta.')),
    });
  }

  protected close(): void {
    if (this.saving()) return;
    this.closed.emit();
  }

  protected submit(): void {
    const t = this.ticket();
    if (!t || this.saving()) return;
    const mode = this.buyerMode();
    if (mode && !this.buyer.disabled && this.buyer.invalid) {
      this.buyer.markAllAsTouched();
      return;
    }
    this.saving.set(true);
    this.error.set(null);
    const kind = this.kindValue() === 'FACTURA' ? 'FACTURA' : 'BOLETA';
    this.billing
      .issueFromSaleNote(t.id, kind, buyerPayload(this.buyer, mode, !t.client.walkIn))
      .subscribe({
        next: (doc) => {
          this.saving.set(false);
          this.toast.success(`${kind === 'FACTURA' ? 'Factura' : 'Boleta'} ${doc.code} emitida.`);
          this.issued.emit(doc);
        },
        error: (error: unknown) => {
          this.saving.set(false);
          const message = apiErrorMessage(
            error,
            'No se pudo emitir: revisa la conexión y vuelve a intentarlo.',
          );
          if ((error as { status?: number })?.status === 409 && message.includes('ya tiene'))
            this.taken.set(message);
          else this.error.set(message);
        },
      });
  }

  /** Abre el ticket del cobro, que ya muestra el comprobante emitido */
  protected viewIssued(): void {
    const t = this.ticket();
    this.closed.emit();
    if (t) void this.router.navigate(['/caja/tickets', t.id]);
  }
}
