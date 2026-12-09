import { of } from 'rxjs';
import { IdlePreloading, PRELOAD_DELAY_MS } from './idle-preloading';

describe('IdlePreloading (pantallas en segundo plano)', () => {
  afterEach(() => {
    vi.useRealTimers();
    Object.defineProperty(navigator, 'connection', { value: undefined, configurable: true });
  });

  it('baja las demás pantallas un rato después de entrar, no de inmediato', () => {
    vi.useFakeTimers();
    const load = vi.fn(() => of(true));
    const done = vi.fn();
    new IdlePreloading().preload({}, load).subscribe(done);
    expect(load).not.toHaveBeenCalled();
    vi.advanceTimersByTime(PRELOAD_DELAY_MS);
    expect(load).toHaveBeenCalledTimes(1);
    expect(done).toHaveBeenCalledWith(true);
  });

  it('con "ahorro de datos" no baja nada por adelantado', () => {
    vi.useFakeTimers();
    Object.defineProperty(navigator, 'connection', {
      value: { saveData: true },
      configurable: true,
    });
    const load = vi.fn(() => of(true));
    const complete = vi.fn();
    new IdlePreloading().preload({}, load).subscribe({ complete });
    vi.advanceTimersByTime(PRELOAD_DELAY_MS * 2);
    expect(load).not.toHaveBeenCalled();
    expect(complete).toHaveBeenCalled();
  });
});
