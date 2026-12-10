import { Injectable, inject } from '@angular/core';
import { PreloadingStrategy, Route } from '@angular/router';
import { EMPTY, Observable, mergeMap, timer } from 'rxjs';
import { RoleGuard, SUPPORT_ONLY } from '../auth/auth.guards';
import { SessionService } from '../auth/session.service';

/** Tras abrir la primera pantalla, espera esto antes de bajar las demás (no compite con sus datos) */
export const PRELOAD_DELAY_MS = 3000;

/**
 * Baja en segundo plano las demás pantallas, poco después de entrar: luego abren al instante.
 * Se descargan una sola vez (el navegador las guarda hasta la próxima versión). Solo las que el
 * usuario puede abrir según su rol. Con "ahorro de datos" en el celular no baja nada por adelantado.
 */
@Injectable({ providedIn: 'root' })
export class IdlePreloading implements PreloadingStrategy {
  private readonly session = inject(SessionService);

  preload(route: Route, load: () => Observable<unknown>): Observable<unknown> {
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean } })
      .connection;
    if (connection?.saveData) return EMPTY;
    return timer(PRELOAD_DELAY_MS).pipe(
      // Se decide al momento de bajar (ya se sabe quién entró): solo lo que ese rol puede abrir
      mergeMap(() => (this.allowed(route) ? load() : EMPTY)),
    );
  }

  /** Recepción no baja Reportes ni configuración; caja no baja lo clínico; etc. */
  private allowed(route: Route): boolean {
    const guards = (route.canActivate ?? []) as unknown[];
    const role = this.session.role();
    for (const guard of guards) {
      if ((guard as { [SUPPORT_ONLY]?: true })[SUPPORT_ONLY] && !this.session.isSupport())
        return false;
      const roles = (guard as Partial<RoleGuard>).roles;
      if (roles && (!role || !roles.includes(role))) return false;
    }
    return true;
  }
}
