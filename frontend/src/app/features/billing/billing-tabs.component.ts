import { ChangeDetectionStrategy, Component } from '@angular/core';
import { IsActiveMatchOptions, RouterLink, RouterLinkActive } from '@angular/router';

/** Comprobantes: lo que va a SUNAT y, aparte, las notas de venta internas */
@Component({
  selector: 'app-billing-tabs',
  imports: [RouterLink, RouterLinkActive],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    <nav aria-label="Tipo de documento" class="flex gap-1 border-b border-slate-200">
      @for (t of tabs; track t.route) {
        <a
          [routerLink]="t.route"
          routerLinkActive
          #rla="routerLinkActive"
          [routerLinkActiveOptions]="match"
          ariaCurrentWhenActive="page"
          class="-mb-px inline-flex min-h-11 items-center border-b-2 px-3 text-sm font-semibold transition-colors"
          [class]="
            rla.isActive
              ? 'border-anil-600 text-anil-800'
              : 'border-transparent text-slate-600 hover:text-slate-900'
          "
        >
          <span class="sm:hidden">{{ t.short }}</span>
          <span class="hidden sm:inline">{{ t.label }}</span>
        </a>
      }
    </nav>
  `,
})
export class BillingTabsComponent {
  /** Activa por la ruta, aunque la dirección lleve filtros (?periodo=…) */
  protected readonly match: IsActiveMatchOptions = {
    paths: 'exact',
    queryParams: 'ignored',
    matrixParams: 'ignored',
    fragment: 'ignored',
  };
  protected readonly tabs = [
    { route: '/comprobantes', label: 'Comprobantes SUNAT', short: 'SUNAT' },
    {
      route: '/comprobantes/notas-de-venta',
      label: 'Notas de venta',
      short: 'Notas de venta',
    },
  ];
}
