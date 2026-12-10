import { DOCUMENT } from '@angular/common';
import { DestroyRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { GuardsCheckEnd, NavigationError, Router, provideRouter } from '@angular/router';
import { Subject } from 'rxjs';
import {
  VERSION_CHECK_MS,
  VersionUpdateService,
  isStaleChunkError,
  versionOf,
} from './version-update.service';

describe('VersionUpdateService (pasar a la versión nueva sin recargar a mano)', () => {
  const events = new Subject<unknown>();
  let assign: ReturnType<typeof vi.fn>;
  let fetchMock: ReturnType<typeof vi.fn>;
  let destroy: () => void;

  function setup(loaded: string | null) {
    assign = vi.fn();
    const script = loaded ? `<script src="main-${loaded}.js"></script>` : '';
    const doc = {
      querySelectorAll: () => (script ? [{ getAttribute: () => `main-${loaded}.js` }] : []),
      location: { assign },
      visibilityState: 'visible',
      defaultView: { sessionStorage: window.sessionStorage },
      addEventListener: document.addEventListener.bind(document),
      removeEventListener: document.removeEventListener.bind(document),
    };
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: DOCUMENT, useValue: doc },
        { provide: Router, useValue: { events } },
      ],
    });
    const callbacks: (() => void)[] = [];
    destroy = () => callbacks.forEach((c) => c());
    const ref = { onDestroy: (c: () => void) => callbacks.push(c) } as unknown as DestroyRef;
    const service = TestBed.inject(VersionUpdateService);
    service.start(ref);
    return service;
  }

  beforeEach(() => {
    vi.useFakeTimers();
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    window.sessionStorage.clear();
  });
  afterEach(() => {
    destroy?.();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  const page = (version: string) =>
    Promise.resolve({ ok: true, text: () => Promise.resolve(`<script src="main-${version}.js">`) });

  it('lee la versión del archivo principal', () => {
    expect(versionOf('<script src="main-7WOFDNZ2.js" type="module">')).toBe('7WOFDNZ2');
    expect(versionOf('<script src="main.js">')).toBeNull();
  });

  it('misma versión publicada: no cambia nada al navegar', async () => {
    const service = setup('AAAA1111');
    fetchMock.mockReturnValue(page('AAAA1111'));
    await service.check();
    events.next(new GuardsCheckEnd(1, '/caja', '/caja', {} as never, true));
    expect(assign).not.toHaveBeenCalled();
  });

  it('versión nueva: abre la próxima pantalla ya actualizada, no antes; nunca si la pantalla no deja salir', async () => {
    setup('AAAA1111');
    fetchMock.mockReturnValue(page('BBBB2222'));
    await vi.advanceTimersByTimeAsync(VERSION_CHECK_MS);
    expect(fetchMock).toHaveBeenCalledWith('/', expect.objectContaining({ cache: 'no-store' }));
    expect(assign).not.toHaveBeenCalled(); // no recarga mientras trabaja
    events.next(new GuardsCheckEnd(1, '/caja', '/caja', {} as never, false));
    expect(assign).not.toHaveBeenCalled(); // la pantalla no dejó salir (formulario sin guardar)
    events.next(new GuardsCheckEnd(2, '/caja', '/caja', {} as never, true));
    expect(assign).toHaveBeenCalledWith('/caja');
  });

  it('servidor reiniciándose o sin conexión: no hace nada y vuelve a revisar luego', async () => {
    const service = setup('AAAA1111');
    fetchMock.mockReturnValueOnce(Promise.resolve({ ok: false }));
    await service.check();
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    await service.check();
    events.next(new GuardsCheckEnd(1, '/caja', '/caja', {} as never, true));
    expect(assign).not.toHaveBeenCalled();
  });

  it('pantalla de una versión que ya no existe: recarga una vez y la abre; no entra en bucle', () => {
    setup('AAAA1111');
    const stale = new Error('Failed to fetch dynamically imported module: /chunk-OLD.js');
    expect(isStaleChunkError(stale)).toBe(true);
    events.next(new NavigationError(1, '/reportes', stale));
    expect(assign).toHaveBeenCalledWith('/reportes');
    events.next(new NavigationError(2, '/reportes', stale));
    expect(assign).toHaveBeenCalledTimes(1);
    // Otro error cualquiera no recarga
    events.next(new NavigationError(3, '/caja', new Error('403')));
    expect(assign).toHaveBeenCalledTimes(1);
  });

  it('en desarrollo (sin versión en el archivo) no revisa', async () => {
    setup(null);
    await vi.advanceTimersByTimeAsync(VERSION_CHECK_MS * 2);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
