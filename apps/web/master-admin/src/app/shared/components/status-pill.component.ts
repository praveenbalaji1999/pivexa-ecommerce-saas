import { Component, Input } from '@angular/core';

@Component({
  selector: 'pvx-ma-status-pill',
  standalone: true,
  template: `
    <span class="pill" [class.ok]="variant === 'ok'" [class.warn]="variant === 'warn'" [class.error]="variant === 'error'">
      {{ label }}
    </span>
  `,
  styles: [
    `
      .pill {
        display: inline-block;
        padding: 4px 10px;
        border-radius: 999px;
        font-size: 12px;
        font-weight: 600;
        background: #e2e8f0;
        color: #334155;
      }
      .pill.ok {
        background: #dcfce7;
        color: #166534;
      }
      .pill.warn {
        background: #fef9c3;
        color: #854d0e;
      }
      .pill.error {
        background: #fee2e2;
        color: #991b1b;
      }
    `,
  ],
})
export class StatusPillComponent {
  @Input({ required: true }) label = '';
  @Input() variant: 'neutral' | 'ok' | 'warn' | 'error' = 'neutral';
}
