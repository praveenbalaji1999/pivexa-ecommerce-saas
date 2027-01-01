import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { PivexaModalHostComponent } from './shared/components/pivexa-modal-host.component';

@Component({
  selector: 'pvx-ma-root',
  standalone: true,
  imports: [RouterOutlet, PivexaModalHostComponent],
  template: '<router-outlet /><pvx-ma-modal-host />',
})
export class AppComponent {}
