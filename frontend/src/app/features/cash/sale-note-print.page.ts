import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { Router } from '@angular/router';
import { ReceiptTicket } from '../../core/services/cash.models';
import { CashService } from '../../core/services/cash.service';
import { FechaPipe } from '../../shared/pipes/fecha.pipe';
import { BackLinkComponent } from '../../shared/ui/back-link/back-link.component';
import { IconComponent } from '../../shared/ui/icon/icon.component';
import { ToastService } from '../../shared/ui/toast/toast.service';
import { downloadPdf } from '../../shared/utils/pdf';
import { money } from '../../shared/utils/stock';
import { apiErrorMessage } from '../../shared/utils/validators';
import { whatsappNumber } from '../billing/document-print.page';

/**
 * Hoja A4 de una nota de venta (cobro sin boleta ni factura). Mismo diseño que la boleta para que
 * se vea profesional, pero sin nada que la haga pasar por comprobante: sin desglose de IGV, sin QR
 * ni leyendas de SUNAT, con "Nota de venta" en el recuadro y el aviso de documento interno.
 */
@Component({
  selector: 'app-sale-note-print-page',
  imports: [BackLinkComponent, IconComponent, FechaPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="space-y-6">
      <div class="no-print flex flex-wrap items-center justify-between gap-3">
        <app-back-link fallback="/comprobantes/notas-de-venta" fallbackLabel="Notas de venta" />
        @if (ticket(); as t) {
          <div class="flex flex-wrap items-start gap-2">
            <div class="w-44">
              <label for="wa-phone" class="sr-only">Celular del cliente para WhatsApp</label>
              <input
                id="wa-phone"
                type="tel"
                inputmode="tel"
                autocomplete="off"
                maxlength="15"
                class="field-input"
                placeholder="Celular (9 dígitos)"
                [value]="phone()"
                (input)="phone.set($any($event.target).value); phoneError.set(null)"
                (keydown.enter)="openChat()"
                [attr.aria-invalid]="phoneError() ? true : null"
                aria-describedby="wa-phone-hint"
              />
              <p
                id="wa-phone-hint"
                class="mt-1 text-xs"
                [class.text-rose-700]="phoneError()"
                [class.text-slate-600]="!phoneError()"
              >
                {{ phoneError() ?? 'Aunque no esté guardado' }}
              </p>
            </div>
            <button type="button" class="btn btn-secondary" (click)="openChat()">
              <app-icon name="phone" class="size-4" /> Abrir chat de WhatsApp
            </button>
            <button
              type="button"
              class="btn btn-secondary"
              [disabled]="downloading()"
              (click)="download(t)"
            >
              <app-icon name="download" class="size-4" />
              {{ downloading() ? 'Generando…' : 'Descargar PDF' }}
            </button>
            <button type="button" class="btn btn-primary" (click)="print()">
              <app-icon name="printer" class="size-4" /> Imprimir
            </button>
          </div>
        }
      </div>

      @if (loadError(); as error) {
        <div class="card flex flex-col items-center px-6 py-12 text-center">
          <app-icon name="alert" class="size-8 text-rose-600" />
          <p class="mt-3 font-medium text-slate-900">{{ error }}</p>
          <button type="button" class="btn btn-secondary mt-4" (click)="load(id())">
            Reintentar
          </button>
        </div>
      } @else if (ticket(); as t) {
        <p class="no-print text-sm text-slate-600">
          Para enviarla: <strong>Descargar PDF</strong>, abre el chat de WhatsApp y adjunta el
          archivo.
        </p>
        <div class="min-w-0 overflow-x-auto">
          <article
            #sheet
            class="print-sheet relative mx-auto max-w-[210mm] overflow-hidden bg-white text-[12px] leading-snug text-slate-900 shadow-card ring-1 ring-slate-200"
            [attr.aria-label]="'Nota de venta ' + t.code"
          >
            <div class="h-1.5 bg-slate-900 print:bg-black" aria-hidden="true"></div>

            @if (t.status === 'VOID') {
              <p
                class="pointer-events-none absolute inset-0 grid place-items-center select-none"
                aria-hidden="true"
              >
                <span
                  class="-rotate-[24deg] rounded-xl border-4 border-rose-600/25 px-6 py-2 font-display text-6xl font-bold tracking-widest text-rose-600/20 uppercase print:border-black/20 print:text-black/15"
                  >Anulada</span
                >
              </p>
            }

            <div class="p-6 sm:p-10">
              <header class="flex flex-wrap items-start justify-between gap-6">
                <div class="flex min-w-0 flex-1 items-start gap-4">
                  @if (t.clinic.logoUrl && !logoFailed()) {
                    <img
                      [src]="t.clinic.logoUrl"
                      alt=""
                      class="h-16 w-auto max-w-[40mm] object-contain"
                      (error)="logoFailed.set(true)"
                    />
                  }
                  <div class="min-w-0">
                    <p class="font-display text-lg font-bold break-words">{{ t.clinic.name }}</p>
                    @if (t.clinic.address) {
                      <p class="text-slate-600">{{ t.clinic.address }}</p>
                    }
                    @if (t.clinic.phone) {
                      <p class="text-slate-600">Tel. {{ t.clinic.phone }}</p>
                    }
                  </div>
                </div>
                <div
                  class="w-full overflow-hidden rounded-xl text-center ring-2 ring-slate-900 sm:w-[62mm]"
                  data-testid="sheet-box"
                >
                  <p
                    class="bg-slate-900 px-3 py-1.5 text-[11px] font-semibold tracking-[0.12em] text-white uppercase"
                  >
                    Nota de venta
                  </p>
                  <p class="px-4 py-2.5 font-display text-xl font-bold tracking-wide tabular-nums">
                    {{ t.code }}
                  </p>
                </div>
              </header>

              @if (t.status === 'VOID') {
                <p
                  class="mt-5 rounded-lg bg-rose-50 px-3 py-2 text-center text-[11px] font-semibold text-rose-800 ring-1 ring-rose-200 print:bg-white print:ring-black"
                  role="status"
                >
                  Anulada{{ t.voidedAt ? ' el ' + (t.voidedAt | fecha: 'datetime') : ''
                  }}{{ t.voidReason ? ': ' + t.voidReason : '' }}
                </p>
              }

              <section
                class="mt-6 grid gap-x-8 gap-y-1.5 rounded-xl bg-slate-50 p-4 ring-1 ring-slate-200 sm:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] print:bg-white"
                aria-label="Datos de la nota de venta"
              >
                <dl class="space-y-1.5">
                  <div>
                    <dt class="text-[10px] font-semibold tracking-wide text-slate-500 uppercase">
                      Cliente
                    </dt>
                    <dd class="font-semibold break-words">{{ t.client.name }}</dd>
                  </div>
                  @if (t.client.docNumber) {
                    <div class="flex gap-1.5">
                      <dt class="text-slate-500">{{ docLabel(t.client.docType) }}:</dt>
                      <dd class="font-medium tabular-nums">{{ t.client.docNumber }}</dd>
                    </div>
                  }
                </dl>
                <dl class="space-y-1.5 sm:text-right">
                  <div class="flex gap-1.5 sm:justify-end">
                    <dt class="text-slate-500">Fecha:</dt>
                    <dd class="font-medium tabular-nums">{{ t.createdAt | fecha: 'datetime' }}</dd>
                  </div>
                  <div class="flex gap-1.5 sm:justify-end">
                    <dt class="text-slate-500">Moneda:</dt>
                    <dd class="font-medium">Soles (PEN)</dd>
                  </div>
                  <div class="flex gap-1.5 sm:justify-end">
                    <dt class="text-slate-500">Atendió:</dt>
                    <dd class="font-medium">{{ t.cashier }}</dd>
                  </div>
                </dl>
              </section>

              <table class="mt-6 w-full border-collapse">
                <thead>
                  <tr
                    class="border-y-2 border-slate-900 text-left text-[10.5px] tracking-wide uppercase"
                  >
                    <th scope="col" class="w-14 py-2 pr-2 font-semibold">Cant.</th>
                    <th scope="col" class="py-2 pr-2 font-semibold">Descripción</th>
                    <th scope="col" class="w-24 py-2 pr-2 text-right font-semibold">P. unit.</th>
                    <th scope="col" class="w-24 py-2 text-right font-semibold">Importe</th>
                  </tr>
                </thead>
                <tbody>
                  @for (l of t.lines; track l.chargeId) {
                    <tr class="border-b border-slate-200 align-top break-inside-avoid">
                      <td class="py-2 pr-2 tabular-nums">{{ qty(l.quantity) }}</td>
                      <td class="py-2 pr-2 break-words">
                        {{ l.description }}
                        @if (l.discount) {
                          <span class="block text-[10.5px] text-slate-500"
                            >Descuento {{ money(l.discount) }}</span
                          >
                        }
                      </td>
                      <td class="py-2 pr-2 text-right tabular-nums">
                        {{ l.unitPrice.toFixed(2) }}
                      </td>
                      <td class="py-2 text-right font-medium tabular-nums">
                        {{ l.total.toFixed(2) }}
                      </td>
                    </tr>
                  }
                </tbody>
              </table>

              <div class="mt-5 grid gap-6 break-inside-avoid sm:grid-cols-[minmax(0,1fr)_68mm]">
                <div class="min-w-0">
                  <p class="text-[10.5px] font-semibold tracking-wide text-slate-500 uppercase">
                    Forma de pago
                  </p>
                  <ul class="mt-1 space-y-0.5 tabular-nums">
                    @for (p of t.payments; track $index) {
                      <li class="flex justify-between gap-3 sm:max-w-[60mm]">
                        <span
                          >{{ p.label }}
                          @if (p.operationCode) {
                            <span class="text-[10.5px] text-slate-500"
                              >· Op. {{ p.operationCode }}</span
                            >
                          }
                        </span>
                        <span>{{ money(p.amount) }}</span>
                      </li>
                    }
                    @if (t.totals.change) {
                      <li class="flex justify-between gap-3 text-slate-600 sm:max-w-[60mm]">
                        <span>Vuelto</span><span>{{ money(t.totals.change) }}</span>
                      </li>
                    }
                  </ul>
                </div>
                <dl class="space-y-1 tabular-nums" data-testid="sheet-totals">
                  <div
                    class="flex items-baseline justify-between gap-3 border-t-2 border-slate-900 pt-2"
                  >
                    <dt class="font-semibold">Total</dt>
                    <dd class="font-display text-lg font-bold">{{ money(t.totals.lines) }}</dd>
                  </div>
                  @if (partial()) {
                    <div class="flex justify-between gap-3">
                      <dt class="text-slate-600">Pagado</dt>
                      <dd>{{ money(t.totals.paid) }}</dd>
                    </div>
                  }
                  @if (pending(); as amount) {
                    <div class="flex justify-between gap-3 font-semibold">
                      <dt>Saldo pendiente</dt>
                      <dd>{{ money(amount) }}</dd>
                    </div>
                  }
                </dl>
              </div>

              <footer
                class="mt-8 flex flex-wrap items-center justify-between gap-2 border-t border-dashed border-slate-300 pt-3 text-[10px] text-slate-500 print:border-black"
              >
                <span>No es comprobante de pago.</span>
                <span>Emitido con Uywa</span>
              </footer>
            </div>
          </article>
        </div>
      } @else {
        <div class="mx-auto h-[297mm] max-w-[210mm] animate-pulse rounded bg-slate-100"></div>
      }
    </section>
  `,
})
export class SaleNotePrintPage {
  private readonly cash = inject(CashService);
  private readonly document = inject(DOCUMENT);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly sheet = viewChild<ElementRef<HTMLElement>>('sheet');

  readonly id = input.required<string>();

  protected readonly money = money;
  protected readonly ticket = signal<ReceiptTicket | null>(null);
  protected readonly loadError = signal<string | null>(null);
  protected readonly logoFailed = signal(false);
  /** Celular al que se envía: el de la ficha del cliente, editable */
  protected readonly phone = signal('');
  protected readonly phoneError = signal<string | null>(null);
  protected readonly downloading = signal(false);
  /** Abono: se pagó menos que lo cobrado en esta nota */
  protected readonly partial = computed(() => {
    const t = this.ticket();
    return !!t && t.totals.paid < t.totals.lines;
  });
  /** Lo que el cliente aún debe (no para "Cliente varios" ni si la nota está anulada) */
  protected readonly pending = computed(() => {
    const t = this.ticket();
    return t && t.status === 'ACTIVE' && !t.client.walkIn && t.totals.balance > 0
      ? t.totals.balance
      : null;
  });

  constructor() {
    effect(() => this.load(this.id()));
  }

  protected load(id: string): void {
    this.loadError.set(null);
    this.ticket.set(null);
    this.cash.ticket(Number(id)).subscribe({
      next: (t) => {
        // Si el cobro tiene boleta o factura, su A4 es el del comprobante
        if (t.document) {
          void this.router.navigate(['/comprobantes', t.document.id, 'a4'], { replaceUrl: true });
          return;
        }
        this.ticket.set(t);
        // Solo un celular válido (el de "Cliente varios" suele ser de relleno)
        this.phone.set(whatsappNumber(t.client.phone) ? (t.client.phone ?? '') : '');
      },
      error: (error: unknown) =>
        this.loadError.set(apiErrorMessage(error, 'No se pudo cargar la nota de venta.')),
    });
  }

  protected docLabel(type: string | null): string {
    return type === 'RUC'
      ? 'RUC'
      : type === 'CE'
        ? 'CE'
        : type === 'PASSPORT'
          ? 'Pasaporte'
          : 'DNI';
  }

  protected qty(value: number): string {
    return Number.isInteger(value) ? String(value) : value.toFixed(3).replace(/0+$/, '');
  }

  protected print(): void {
    const style = this.document.createElement('style');
    style.textContent = '@page { size: A4 portrait; margin: 10mm; }';
    this.document.head.appendChild(style);
    window.print();
    style.remove();
  }

  /** PDF con el número como nombre (NV-000009.pdf) */
  protected async download(t: ReceiptTicket): Promise<void> {
    const element = this.sheet()?.nativeElement;
    if (!element || this.downloading()) return;
    this.downloading.set(true);
    try {
      await downloadPdf(element, t.code);
    } catch {
      this.toast.error('No se pudo generar el PDF. Usa Imprimir y elige "Guardar como PDF".');
    } finally {
      this.downloading.set(false);
    }
  }

  protected openChat(): void {
    const phone = whatsappNumber(this.phone());
    if (!phone) {
      this.phoneError.set(
        this.phone().trim()
          ? 'Celular de 9 dígitos que empiece con 9 (extranjero: con + y código)'
          : 'Escribe el celular',
      );
      this.document.getElementById('wa-phone')?.focus();
      return;
    }
    window.open(`https://wa.me/${phone}`, '_blank', 'noopener');
  }
}
