import { Injectable } from '@angular/core';
import { PreloadingStrategy, Route } from '@angular/router';
import { EMPTY, Observable, mergeMap, timer } from 'rxjs';

/** Tras abrir la primera pantalla, espera esto antes de bajar las demás (no compite con sus datos) */
export const PRELOAD_DELAY_MS = 3000;

/**
 * Baja en segundo plano las demás pantallas, poco después de entrar: luego abren al instante.
 * Se descargan una sola vez (el navegador las guarda hasta la próxima versión). Con "ahorro de
 * datos" activado en el celular no baja nada por adelantado.
 */
@Injectable({ providedIn: 'root' })
export class IdlePreloading implements PreloadingStrategy {
  preload(_route: Route, load: () => Observable<unknown>): Observable<unknown> {
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean } })
      .connection;
    if (connection?.saveData) return EMPTY;
    return timer(PRELOAD_DELAY_MS).pipe(mergeMap(() => load()));
  }
}
