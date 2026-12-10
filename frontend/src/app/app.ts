import { Component, DestroyRef, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { ToastHostComponent } from './shared/ui/toast/toast-host.component';
import { VersionUpdateService } from './core/navigation/version-update.service';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, ToastHostComponent],
  template: '<router-outlet /><app-toast-host />',
})
export class App {
  constructor() {
    // Al publicar, cada usuario pasa a la versión nueva en su próximo cambio de pantalla
    inject(VersionUpdateService).start(inject(DestroyRef));
  }
}
