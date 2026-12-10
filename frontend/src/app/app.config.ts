import {
  ApplicationConfig,
  LOCALE_ID,
  inject,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners,
} from '@angular/core';
import { provideHttpClient, withFetch, withInterceptors } from '@angular/common/http';
import { provideRouter, withComponentInputBinding, withPreloading } from '@angular/router';
import { registerLocaleData } from '@angular/common';
import localeEsPe from '@angular/common/locales/es-PE';
import { routes } from './app.routes';
import { authInterceptor } from './core/auth/auth.interceptor';
import { NavigationHistoryService } from './core/navigation/navigation-history.service';
import { IdlePreloading } from './core/navigation/idle-preloading';
import { retryInterceptor } from './core/http/retry.interceptor';

registerLocaleData(localeEsPe);

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes, withComponentInputBinding(), withPreloading(IdlePreloading)),
    provideHttpClient(withFetch(), withInterceptors([authInterceptor, retryInterceptor])),
    { provide: LOCALE_ID, useValue: 'es-PE' },
    // Desde el primer paso, para que "Volver" sepa de dónde vino el usuario
    provideAppInitializer(() => void inject(NavigationHistoryService)),
  ],
};
