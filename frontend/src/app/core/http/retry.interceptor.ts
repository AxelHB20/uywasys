import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { retry, throwError, timer } from 'rxjs';

/** Esperas entre reintentos: cubren el reinicio del servidor al publicar (~20–60 s en total) */
export const RETRY_DELAYS_MS = [2_000, 5_000, 10_000];

/** Sin conexión o servidor reiniciándose (publicación), no un error del sistema */
export const TRANSIENT = new Set([0, 502, 503, 504]);

/**
 * Las consultas que solo leen (GET) se reintentan solas si el servidor se está reiniciando o se
 * cortó la conexión un momento: el usuario no ve nada. Lo que guarda o cobra no se reintenta solo,
 * para no arriesgar un cobro doble: ahí el mensaje dice que espere y vuelva a intentar.
 */
export const retryInterceptor: HttpInterceptorFn = (req, next) => {
  if (req.method !== 'GET') return next(req);
  return next(req).pipe(
    retry({
      count: RETRY_DELAYS_MS.length,
      delay: (error: unknown, attempt) =>
        error instanceof HttpErrorResponse && TRANSIENT.has(error.status)
          ? timer(RETRY_DELAYS_MS[attempt - 1])
          : throwError(() => error),
    }),
  );
};
