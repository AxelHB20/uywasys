import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { RETRY_DELAYS_MS, retryInterceptor } from './retry.interceptor';

describe('retryInterceptor (servidor reiniciándose al publicar)', () => {
  let http: HttpClient;
  let backend: HttpTestingController;

  beforeEach(() => {
    vi.useFakeTimers();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([retryInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpClient);
    backend = TestBed.inject(HttpTestingController);
  });
  afterEach(() => {
    backend.verify();
    vi.useRealTimers();
  });

  it('una consulta que lee se reintenta sola y el usuario no ve el corte', () => {
    const next = vi.fn();
    http.get('/api/queue').subscribe(next);
    backend.expectOne('/api/queue').flush(null, { status: 502, statusText: 'Bad Gateway' });
    vi.advanceTimersByTime(RETRY_DELAYS_MS[0]);
    backend.expectOne('/api/queue').flush(null, { status: 503, statusText: 'Unavailable' });
    vi.advanceTimersByTime(RETRY_DELAYS_MS[1]);
    backend.expectOne('/api/queue').flush({ items: [] });
    expect(next).toHaveBeenCalledWith({ items: [] });
  });

  it('si sigue caído, al final muestra el error', () => {
    const error = vi.fn();
    http.get('/api/queue').subscribe({ error });
    backend.expectOne('/api/queue').flush(null, { status: 0, statusText: 'Unknown' });
    for (const wait of RETRY_DELAYS_MS) {
      vi.advanceTimersByTime(wait);
      backend.expectOne('/api/queue').flush(null, { status: 0, statusText: 'Unknown' });
    }
    expect(error).toHaveBeenCalled();
  });

  it('un error del sistema (404, 409, 500) no se reintenta', () => {
    for (const status of [404, 409, 500]) {
      const error = vi.fn();
      http.get('/api/x').subscribe({ error });
      backend.expectOne('/api/x').flush({ message: 'x' }, { status, statusText: 'x' });
      vi.advanceTimersByTime(30_000);
      backend.expectNone('/api/x');
      expect(error).toHaveBeenCalled();
    }
  });

  it('lo que guarda o cobra no se reintenta solo (no arriesga un cobro doble)', () => {
    const error = vi.fn();
    http.post('/api/cash/collect', {}).subscribe({ error });
    backend.expectOne('/api/cash/collect').flush(null, { status: 502, statusText: 'Bad Gateway' });
    vi.advanceTimersByTime(30_000);
    backend.expectNone('/api/cash/collect');
    expect(error).toHaveBeenCalled();
  });
});
