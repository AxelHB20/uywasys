import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { rxResource, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { catchError, debounceTime, distinctUntilChanged, map, merge, of } from 'rxjs';
import { METHOD_LABELS, SaleNote } from '../../core/services/cash.models';
import { CashService } from '../../core/services/cash.service';
import { reportRange } from '../../core/services/reports.models';
import { FechaPipe } from '../../shared/pipes/fecha.pipe';
import { IconComponent } from '../../shared/ui/icon/icon.component';
import { limaDate } from '../../shared/utils/records';
import { loaded } from '../../shared/utils/resource';
import { money } from '../../shared/utils/stock';
import { BillingTabsComponent } from './billing-tabs.component';
import { SaleNoteIssueComponent } from './sale-note-issue.component';
import { BillingService } from '../../core/services/billing.service';
import { DocumentSummary } from '../../core/services/billing.models';
import { PERIODS, Period } from './documents.page';

const PERIOD_PHRASE: Record<Period, string> = {
  today: 'hoy',
  last7: 'en los últimos 7 días',
  month: 'en este mes',
  lastMonth: 'en el mes pasado',
  all: 'en todo el historial',
  custom: 'en las fechas elegidas',
};
const isDay = (value: string | null) => (value && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null);

/**
 * Notas de venta: cobros sin boleta ni factura (no se envían a SUNAT). Se buscan, se reimprimen y,
 * si el cliente pide comprobante después, se emite su boleta o factura (anular sigue en Caja).
 */
@Component({
  selector: 'app-sale-notes-page',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    IconComponent,
    FechaPipe,
    BillingTabsComponent,
    SaleNoteIssueComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="space-y-6">
      <div>
        <h1 class="font-display text-2xl font-semibold text-slate-900">Comprobantes</h1>
        <p class="mt-1 max-w-2xl text-sm text-slate-600">
          Recibos internos de la clínica: no se envían a SUNAT.
          @if (billingOn()) {
            Si el cliente pide comprobante después, usa
            <span class="font-medium text-slate-800">Emitir boleta</span> en su fila.
          } @else {
            Si el cliente pide comprobante, elige Boleta o Factura al cobrar.
          }
        </p>
      </div>

      <app-billing-tabs />

      <!-- Resumen del periodo (como en Comprobantes SUNAT, sin la tarjeta de "Ventas netas":
           eso es solo lo declarado) -->
      <!-- Totales del periodo: solo los recibe el administrador -->
      @if (data()?.totals; as d) {
        <ul
          class="grid grid-cols-2 gap-3 lg:max-w-xl"
          aria-label="Resumen del periodo"
          aria-live="polite"
        >
          <li class="card p-4 sm:p-5">
            <p
              class="flex items-center gap-2 text-xs font-semibold tracking-wide text-slate-500 uppercase"
            >
              <span class="size-2 rounded-full bg-slate-400" aria-hidden="true"></span> Notas de
              venta
            </p>
            <p
              class="mt-2 font-display text-xl font-semibold text-slate-900 tabular-nums sm:text-2xl"
            >
              {{ money(d.activeTotal) }}
            </p>
            <p class="mt-0.5 text-sm text-slate-600 tabular-nums">
              {{ d.activeCount }} {{ periodLabel() }}
            </p>
          </li>
          <li class="card p-4 sm:p-5">
            <p
              class="flex items-center gap-2 text-xs font-semibold tracking-wide text-slate-500 uppercase"
            >
              <span class="size-2 rounded-full bg-rose-500" aria-hidden="true"></span> Anuladas
            </p>
            <p
              class="mt-2 font-display text-xl font-semibold text-slate-900 tabular-nums sm:text-2xl"
            >
              {{ money(d.voidedTotal) }}
            </p>
            <p class="mt-0.5 text-sm text-slate-600 tabular-nums">
              {{ d.voidedCount }} {{ d.voidedCount === 1 ? 'nota' : 'notas' }}
            </p>
          </li>
        </ul>
      }

      <!-- Filtros (como en Comprobantes SUNAT) -->
      <form
        [formGroup]="filters"
        class="card space-y-4 p-4 sm:p-5"
        aria-label="Filtrar notas de venta"
        (submit)="$event.preventDefault()"
      >
        <div class="flex flex-col gap-3 lg:flex-row lg:items-center">
          <div class="sm:hidden">
            <label for="nv-period" class="sr-only">Periodo</label>
            <select id="nv-period" formControlName="period" class="field-input mt-0 h-11">
              @for (p of periods; track p.value) {
                <option [ngValue]="p.value">Periodo: {{ p.label }}</option>
              }
            </select>
          </div>
          <div
            role="radiogroup"
            aria-label="Periodo"
            class="-mx-1 hidden gap-1 overflow-x-auto px-1 sm:flex lg:mx-0 lg:px-0"
          >
            <div class="flex shrink-0 gap-1 rounded-xl bg-slate-100 p-1">
              @for (p of periods; track p.value) {
                <button
                  type="button"
                  role="radio"
                  [attr.aria-checked]="filters.controls.period.value === p.value"
                  class="min-h-10 rounded-lg px-3 text-sm font-medium whitespace-nowrap transition-colors"
                  [class]="
                    filters.controls.period.value === p.value
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  "
                  (click)="filters.controls.period.setValue(p.value)"
                >
                  {{ p.label }}
                </button>
              }
            </div>
          </div>
          <div class="relative lg:ml-auto lg:w-80">
            <label for="nv-q" class="sr-only">Buscar nota de venta</label>
            <app-icon
              name="search"
              class="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-slate-400"
            />
            <input
              id="nv-q"
              type="search"
              formControlName="q"
              class="field-input mt-0 pl-10"
              placeholder="NV-000123, cliente o DNI"
              autocomplete="off"
            />
          </div>
        </div>
        @if (filters.controls.period.value === 'custom') {
          <div class="grid grid-cols-2 gap-3 sm:max-w-md">
            <div>
              <label for="nv-from" class="field-label">Desde</label>
              <input id="nv-from" type="date" formControlName="from" class="field-input" />
            </div>
            <div>
              <label for="nv-to" class="field-label">Hasta</label>
              <input id="nv-to" type="date" formControlName="to" class="field-input" />
            </div>
          </div>
        }
      </form>

      <!-- Lista -->
      @if (list.isLoading() && !items().length) {
        <div
          class="card divide-y divide-slate-100"
          aria-busy="true"
          aria-label="Cargando notas de venta"
        >
          @for (i of [1, 2, 3, 4]; track i) {
            <div class="flex items-center gap-4 p-5">
              <div class="h-4 w-24 animate-pulse rounded bg-slate-100"></div>
              <div class="h-4 w-48 animate-pulse rounded bg-slate-100"></div>
              <div class="ml-auto h-4 w-20 animate-pulse rounded bg-slate-100"></div>
            </div>
          }
        </div>
      } @else if (list.error()) {
        <div class="card flex flex-col items-center px-6 py-12 text-center">
          <app-icon name="alert" class="size-8 text-rose-600" />
          <p class="mt-3 font-medium text-slate-900">No se pudieron cargar las notas de venta.</p>
          <button type="button" class="btn btn-secondary mt-5" (click)="list.reload()">
            Reintentar
          </button>
        </div>
      } @else if (issuedHint(); as iss) {
        <!-- Buscaron una nota que ya pasó a boleta o factura: no se perdió -->
        <div
          class="card flex flex-col items-center px-6 py-12 text-center"
          role="status"
          data-testid="sale-note-issued"
        >
          <span class="grid size-14 place-items-center rounded-2xl bg-anil-50 text-anil-700"
            ><app-icon name="file-text" class="size-7"
          /></span>
          <p class="mt-4 font-medium text-slate-900">
            {{ iss.code }} ya tiene {{ iss.document.type === 'FACTURA' ? 'factura' : 'boleta' }}
          </p>
          <p class="mt-1 max-w-md text-sm text-slate-600">
            Se emitió como
            <span class="font-semibold text-slate-900"
              >{{ iss.document.type === 'FACTURA' ? 'factura' : 'boleta' }}
              {{ iss.document.code }}</span
            >
            el {{ iss.document.issueDate | fecha: 'calendar' }}, por eso ya no está en esta lista.
            El cobro fue el {{ iss.collectedAt | fecha: 'date' }}.
          </p>
          <div class="mt-5 flex flex-wrap justify-center gap-2">
            <a
              [routerLink]="['/comprobantes']"
              [queryParams]="{ q: iss.document.code, periodo: 'all' }"
              class="btn btn-secondary"
            >
              Ver en Comprobantes SUNAT <app-icon name="chevron-right" class="size-4" />
            </a>
            <a [routerLink]="['/caja/tickets', iss.receiptId]" class="btn btn-ghost">
              <app-icon name="receipt" class="size-4" /> Ver ticket
            </a>
          </div>
        </div>
      } @else if (!items().length) {
        <div class="card flex flex-col items-center px-6 py-14 text-center">
          <span class="grid size-14 place-items-center rounded-2xl bg-anil-50 text-anil-700"
            ><app-icon name="file-text" class="size-7"
          /></span>
          <p class="mt-4 font-medium text-slate-900">No hay notas de venta con esos filtros</p>
          <p class="mt-1 text-sm text-slate-600">
            Prueba con otro periodo o quita la búsqueda. Los cobros con boleta o factura están en
            «Comprobantes SUNAT».
          </p>
        </div>
      } @else {
        <div class="card overflow-hidden" [class.opacity-60]="list.isLoading()">
          <table class="w-full text-sm">
            <caption class="sr-only">
              Notas de venta
            </caption>
            <thead class="hidden border-b border-slate-200 bg-slate-50/80 md:table-header-group">
              <tr class="text-left text-xs font-semibold tracking-wide text-slate-500 uppercase">
                <th scope="col" class="px-5 py-3 font-semibold">Nota de venta</th>
                <th scope="col" class="px-3 py-3 font-semibold">Cliente</th>
                <th scope="col" class="hidden px-3 py-3 font-semibold lg:table-cell">Pagó con</th>
                <th scope="col" class="px-3 py-3 text-right font-semibold">Importe</th>
                <th scope="col" class="px-5 py-3"><span class="sr-only">Acciones</span></th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100">
              @for (n of items(); track n.id) {
                <tr
                  class="grid grid-cols-[1fr_auto] gap-x-3 gap-y-1 px-4 py-4 align-top hover:bg-slate-50/70 md:table-row md:p-0"
                  [class.bg-slate-50/40]="n.voided"
                >
                  <td class="md:px-5 md:py-4">
                    <p class="flex flex-wrap items-center gap-2">
                      <span
                        class="font-semibold whitespace-nowrap tabular-nums"
                        [class]="n.voided ? 'text-slate-500' : 'text-slate-900'"
                        >{{ n.code }}</span
                      >
                      @if (n.voided) {
                        <span
                          class="rounded-md bg-slate-200 px-1.5 py-0.5 text-[11px] font-semibold text-slate-700"
                          >Anulada</span
                        >
                      }
                    </p>
                    <p class="mt-0.5 text-xs text-slate-600">
                      {{ n.createdAt | fecha: 'datetime' }} · {{ n.cashier }}
                    </p>
                  </td>
                  <td class="col-start-1 md:px-3 md:py-4">
                    @if (n.client.walkIn) {
                      <span class="font-medium text-slate-800">{{ n.client.name }}</span>
                    } @else {
                      <a
                        [routerLink]="['/clientes', n.client.id]"
                        class="font-medium text-slate-800 underline-offset-2 hover:underline"
                        >{{ n.client.name }}</a
                      >
                    }
                    @if (n.client.docNumber) {
                      <p class="text-xs text-slate-600">
                        {{ n.client.docType === 'RUC' ? 'RUC' : 'Doc.' }} {{ n.client.docNumber }}
                      </p>
                    }
                    <p class="text-xs text-slate-600 lg:hidden">{{ methodsText(n) }}</p>
                  </td>
                  <td class="hidden text-slate-700 md:px-3 md:py-4 lg:table-cell">
                    {{ methodsText(n) }}
                  </td>
                  <td
                    class="col-start-2 row-start-1 text-right font-semibold whitespace-nowrap tabular-nums md:px-3 md:py-4"
                    [class]="n.voided ? 'text-slate-500 line-through' : 'text-slate-900'"
                  >
                    {{ money(n.total) }}
                  </td>
                  <td
                    class="col-span-2 flex flex-wrap items-center gap-1 md:table-cell md:px-5 md:py-4 md:text-right md:whitespace-nowrap"
                  >
                    @if (billingOn() && !n.voided) {
                      <button
                        type="button"
                        class="btn btn-secondary h-11 w-full px-3 text-sm md:mr-1 md:h-10 md:w-auto md:text-xs"
                        [attr.aria-label]="'Emitir boleta o factura de ' + n.code"
                        data-testid="issue-sale-note"
                        (click)="issuing.set(n.id)"
                      >
                        <app-icon name="file-text" class="size-4" /> Emitir boleta
                      </button>
                    }
                    <a
                      [routerLink]="['/caja/tickets', n.id, 'a4']"
                      class="btn btn-ghost h-10 px-2.5 text-xs"
                      [attr.aria-label]="'Ver ' + n.code + ' en A4, PDF o WhatsApp'"
                    >
                      <app-icon name="download" class="size-4" /> A4
                    </a>
                    <a
                      [routerLink]="['/caja/tickets', n.id]"
                      class="btn btn-ghost h-10 px-2.5 text-xs"
                      [attr.aria-label]="'Ver o imprimir el ticket de ' + n.code"
                    >
                      <app-icon name="receipt" class="size-4" /> Ticket
                    </a>
                  </td>
                </tr>
              }
            </tbody>
          </table>
          <div
            class="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-5 py-3 text-sm text-slate-600"
          >
            <span class="tabular-nums">
              {{ data()?.total }} {{ data()?.total === 1 ? 'nota de venta' : 'notas de venta' }}
            </span>
            @if (pages() > 1) {
              <nav class="flex items-center gap-2" aria-label="Páginas">
                <button
                  type="button"
                  class="btn btn-secondary h-9 px-3"
                  [disabled]="page() === 1"
                  (click)="page.set(page() - 1)"
                  aria-label="Página anterior"
                >
                  <app-icon name="chevron-left" class="size-4" />
                </button>
                <span class="tabular-nums">{{ page() }} de {{ pages() }}</span>
                <button
                  type="button"
                  class="btn btn-secondary h-9 px-3"
                  [disabled]="page() === pages()"
                  (click)="page.set(page() + 1)"
                  aria-label="Página siguiente"
                >
                  <app-icon name="chevron-right" class="size-4" />
                </button>
              </nav>
            }
          </div>
        </div>
      }
    </section>

    <app-sale-note-issue
      [receiptId]="issuing()"
      (closed)="issuing.set(null)"
      (issued)="onIssued($event)"
    />
  `,
})
export class SaleNotesPage {
  private readonly cash = inject(CashService);
  /** Con facturación activa, cada nota de venta puede pasar a boleta o factura */
  protected readonly billingOn = toSignal(
    inject(BillingService)
      .status()
      .pipe(
        map((s) => s.enabled),
        catchError(() => of(false)),
      ),
    { initialValue: false },
  );
  /** Nota de venta abierta en "Boleta o factura de NV-…" */
  protected readonly issuing = signal<number | null>(null);
  private readonly router = inject(Router);
  private readonly today = limaDate(new Date());
  /** Los filtros viven en la dirección: al volver del ticket, la lista sigue igual */
  private readonly url = inject(ActivatedRoute).snapshot.queryParamMap;
  protected readonly periods = PERIODS;
  protected readonly money = money;

  protected readonly filters = new FormGroup({
    q: new FormControl(this.url.get('q') ?? '', { nonNullable: true }),
    period: new FormControl<Period>(
      PERIODS.find((p) => p.value === this.url.get('periodo'))?.value ?? 'month',
      { nonNullable: true },
    ),
    from: new FormControl<string | null>(isDay(this.url.get('desde'))),
    to: new FormControl<string | null>(isDay(this.url.get('hasta'))),
  });
  protected readonly page = signal(Math.max(1, Number(this.url.get('pagina')) || 1));
  private readonly values = toSignal(
    merge(
      this.filters.controls.q.valueChanges.pipe(debounceTime(300)),
      this.filters.controls.period.valueChanges,
      this.filters.controls.from.valueChanges,
      this.filters.controls.to.valueChanges,
    ).pipe(
      map(() => this.filters.getRawValue()),
      distinctUntilChanged((a, b) => JSON.stringify(a) === JSON.stringify(b)),
      map((v) => {
        this.page.set(1);
        return v;
      }),
    ),
    { initialValue: this.filters.getRawValue() },
  );
  private readonly range = computed(() => {
    const v = this.values();
    if (v.period === 'all') return { from: null, to: null };
    if (v.period === 'custom') return { from: v.from || null, to: v.to || null };
    return reportRange(v.period, this.today);
  });
  protected readonly list = rxResource({
    params: () => ({ q: this.values().q, ...this.range(), page: this.page() }),
    stream: ({ params }) => this.cash.saleNotes(params),
  });
  protected readonly data = loaded(this.list);
  protected readonly items = computed(() => this.data()?.items ?? []);
  /** La búsqueda fue una nota que ya tiene boleta o factura (y no hay otras) */
  protected readonly issuedHint = computed(() =>
    this.items().length ? null : (this.data()?.issued ?? null),
  );
  protected readonly pages = computed(() => {
    const d = this.data();
    return d ? Math.max(1, Math.ceil(d.total / d.pageSize)) : 1;
  });
  protected readonly periodLabel = computed(() => PERIOD_PHRASE[this.values().period]);

  constructor() {
    // Guarda los filtros en la dirección (sin recargar)
    effect(() => {
      const v = this.values();
      const page = this.page();
      void this.router.navigate([], {
        queryParams: {
          q: v.q.trim() || null,
          periodo: v.period === 'month' ? null : v.period,
          desde: v.period === 'custom' ? v.from : null,
          hasta: v.period === 'custom' ? v.to : null,
          pagina: page > 1 ? page : null,
        },
        replaceUrl: true,
      });
    });
  }

  /** Emitida: se abre el ticket del cobro, que ahora es la boleta o factura */
  protected onIssued(doc: DocumentSummary): void {
    this.issuing.set(null);
    if (doc.receiptId) void this.router.navigate(['/caja/tickets', doc.receiptId]);
  }

  protected methodsText(n: SaleNote): string {
    return n.methods.map((m) => METHOD_LABELS[m]).join(' + ') || '—';
  }
}
