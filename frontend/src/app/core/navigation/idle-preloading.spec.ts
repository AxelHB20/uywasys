import { TestBed } from '@angular/core/testing';
import { Route } from '@angular/router';
import { of } from 'rxjs';
import { SessionUser } from '../auth/auth.models';
import { roleGuard, supportGuard } from '../auth/auth.guards';
import { SessionService } from '../auth/session.service';
import { IdlePreloading, PRELOAD_DELAY_MS } from './idle-preloading';

const as = (role: SessionUser['role'], support = false) =>
  TestBed.inject(SessionService).user.set({ id: 1, role, support } as SessionUser);

describe('IdlePreloading (pantallas en segundo plano)', () => {
  let strategy: IdlePreloading;
  beforeEach(() => {
    vi.useFakeTimers();
    strategy = TestBed.inject(IdlePreloading);
  });
  afterEach(() => {
    vi.useRealTimers();
    Object.defineProperty(navigator, 'connection', { value: undefined, configurable: true });
  });

  /** ¿La pantalla se bajó por adelantado? */
  function preloads(route: Route): boolean {
    const load = vi.fn(() => of(true));
    strategy.preload(route, load).subscribe();
    vi.advanceTimersByTime(PRELOAD_DELAY_MS);
    return load.mock.calls.length > 0;
  }

  it('baja las demás pantallas un rato después de entrar, no de inmediato', () => {
    as('RECEPTION');
    const load = vi.fn(() => of(true));
    strategy.preload({}, load).subscribe();
    expect(load).not.toHaveBeenCalled();
    vi.advanceTimersByTime(PRELOAD_DELAY_MS);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('solo las pantallas que ese rol puede abrir', () => {
    const reports: Route = { canActivate: [roleGuard('ADMIN')] };
    const queue: Route = { canActivate: [roleGuard('ADMIN', 'VET', 'RECEPTION')] };
    const billing: Route = { canActivate: [supportGuard] };
    as('RECEPTION');
    expect(preloads(reports)).toBe(false);
    expect(preloads(queue)).toBe(true);
    expect(preloads(billing)).toBe(false);
    expect(preloads({})).toBe(true); // sin restricción
    as('ADMIN');
    expect(preloads(reports)).toBe(true);
    expect(preloads(billing)).toBe(false);
    as('ADMIN', true);
    expect(preloads(billing)).toBe(true);
  });

  it('sin sesión (pantalla de ingreso) no baja pantallas con rol', () => {
    expect(preloads({ canActivate: [roleGuard('ADMIN')] })).toBe(false);
    expect(preloads({})).toBe(true);
  });

  it('con "ahorro de datos" no baja nada por adelantado', () => {
    as('ADMIN');
    Object.defineProperty(navigator, 'connection', {
      value: { saveData: true },
      configurable: true,
    });
    expect(preloads({})).toBe(false);
  });
});
