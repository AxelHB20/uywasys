import { DOCUMENT } from '@angular/common';
import { DestroyRef, Injectable, inject } from '@angular/core';
import { GuardsCheckEnd, NavigationError, Router } from '@angular/router';
import { filter, fromEvent, interval, merge } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

/** Cada cuánto se revisa si se publicó una versión nueva */
export const VERSION_CHECK_MS = 5 * 60_000;
/** Si una pantalla vieja no carga, se recarga una vez; si vuelve a fallar enseguida, no insiste */
const CHUNK_RELOAD_KEY = 'uywa:chunk-reload';
const CHUNK_RELOAD_GUARD_MS = 15_000;

/** La versión de un sistema publicado es el nombre de su archivo principal (main-HASH.js) */
export function versionOf(html: string): string | null {
  return /main-([A-Za-z0-9_-]{6,})\.js/.exec(html)?.[1] ?? null;
}

/** La pantalla pedida es de una versión que ya no está en el servidor */
export function isStaleChunkError(error: unknown): boolean {
  const message = String((error as { message?: unknown })?.message ?? error);
  return /dynamically imported module|Importing a module script failed|error loading dynamically imported module|ChunkLoadError/i.test(
    message,
  );
}

/**
 * Pasa a la versión nueva sin que nadie tenga que recargar: cuando se publica, el sistema lo
 * nota y, la próxima vez que el usuario cambia de pantalla, esa pantalla abre ya con la versión
 * nueva (carga completa en vez de cambio interno). Nunca recarga en medio de un formulario o un
 * cobro: solo al cambiar de pantalla, y después de que la pantalla anterior dejó salir.
 * Red de seguridad: si una pantalla de la versión vieja ya no existe, recarga y la abre.
 */
@Injectable({ providedIn: 'root' })
export class VersionUpdateService {
  private readonly router = inject(Router);
  private readonly document = inject(DOCUMENT);
  private loaded: string | null = null;
  /** Hay una versión nueva publicada: se aplica en el próximo cambio de pantalla */
  private outdated = false;

  start(destroyRef: DestroyRef): void {
    this.router.events.pipe(takeUntilDestroyed(destroyRef)).subscribe((event) => {
      if (event instanceof GuardsCheckEnd && event.shouldActivate && this.outdated)
        this.document.location.assign(event.urlAfterRedirects);
      if (event instanceof NavigationError && isStaleChunkError(event.error))
        this.reloadOnce(event.url);
    });

    // En desarrollo no hay versión en el nombre del archivo: no se revisa
    this.loaded = versionOf(
      [...this.document.querySelectorAll('script[src]')]
        .map((s) => s.getAttribute('src'))
        .join(' '),
    );
    if (!this.loaded) return;
    merge(
      interval(VERSION_CHECK_MS),
      fromEvent(this.document, 'visibilitychange').pipe(
        filter(() => this.document.visibilityState === 'visible'),
      ),
    )
      .pipe(takeUntilDestroyed(destroyRef))
      .subscribe(() => void this.check());
  }

  /** Lee la página principal (nunca queda guardada) y compara la versión */
  async check(): Promise<void> {
    if (this.outdated || !this.loaded) return;
    try {
      const res = await fetch('/', { cache: 'no-store', credentials: 'same-origin' });
      if (!res.ok) return; // el servidor se está reiniciando: se revisa en la próxima vuelta
      const published = versionOf(await res.text());
      if (published && published !== this.loaded) this.outdated = true;
    } catch {
      // Sin conexión: se revisa en la próxima vuelta
    }
  }

  private reloadOnce(url: string): void {
    const storage = this.document.defaultView?.sessionStorage;
    try {
      const last = Number(storage?.getItem(CHUNK_RELOAD_KEY) ?? 0);
      if (Date.now() - last < CHUNK_RELOAD_GUARD_MS) return;
      storage?.setItem(CHUNK_RELOAD_KEY, String(Date.now()));
    } catch {
      // Sin almacenamiento de sesión: igual se recarga una vez
    }
    this.document.location.assign(url);
  }
}
