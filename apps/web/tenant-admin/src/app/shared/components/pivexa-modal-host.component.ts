import { Component, HostListener, effect, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ModalFieldConfig, PivexaModalService } from './pivexa-modal.service';

@Component({
  selector: 'pvx-ta-modal-host',
  standalone: true,
  imports: [FormsModule],
  template: `
    @if (modal.active(); as state) {
      <div class="pvx-backdrop" (click)="cancel()">
        <div
          class="pvx-modal"
          role="dialog"
          aria-modal="true"
          (click)="$event.stopPropagation()"
        >
          <div class="pvx-modal-head" [class]="'tone-' + (state.config.tone || 'info')">
            <div class="pvx-head-left">
              <div class="pvx-icon-badge" [class]="'tone-' + (state.config.tone || 'info')">
                @if (state.config.tone === 'danger') { ! }
                @else if (state.config.tone === 'warning') { ⚠ }
                @else if (state.config.tone === 'success') { ✓ }
                @else { ✦ }
              </div>
              <div>
                @if (state.config.eyebrow) {
                  <span class="pvx-eyebrow">{{ state.config.eyebrow }}</span>
                }
                <h2>{{ state.config.title }}</h2>
              </div>
            </div>
            <button type="button" class="pvx-close" (click)="cancel()" aria-label="Close">✕</button>
          </div>

          <div class="pvx-modal-body">
            @if (state.config.subtitle) {
              <p class="pvx-sub">{{ state.config.subtitle }}</p>
            }

            @if (state.config.fields?.length) {
              <div class="pvx-fields">
                @for (f of state.config.fields!; track f.key) {
                  <div class="pvx-field">
                    <div class="pvx-label-row">
                      <label [for]="'pvx-tf-' + f.key">
                        {{ f.label }}
                        @if (f.required) { <span class="req">*</span> }
                      </label>
                      @if (f.minLength) {
                        <span class="pvx-count" [class.ok]="trimmedLen(f.key) >= f.minLength">
                          {{ trimmedLen(f.key) }} / {{ f.minLength }} min chars
                        </span>
                      }
                    </div>

                    @if (f.type === 'textarea') {
                      <textarea
                        [id]="'pvx-tf-' + f.key"
                        rows="3"
                        class="pvx-input"
                        [placeholder]="f.placeholder || ''"
                        [(ngModel)]="values[f.key]"
                      ></textarea>
                    } @else if (f.type === 'select' && f.options?.length) {
                      <select [id]="'pvx-tf-' + f.key" class="pvx-input" [(ngModel)]="values[f.key]">
                        @for (opt of f.options!; track opt) {
                          <option [value]="opt">{{ opt }}</option>
                        }
                      </select>
                    } @else {
                      <input
                        [id]="'pvx-tf-' + f.key"
                        [type]="f.type || 'text'"
                        class="pvx-input"
                        [placeholder]="f.placeholder || ''"
                        [attr.min]="f.min ?? null"
                        [attr.max]="f.max ?? null"
                        [(ngModel)]="values[f.key]"
                        (keyup.enter)="submit()"
                      />
                    }

                    @if (fieldError(f); as err) {
                      <span class="pvx-err">{{ err }}</span>
                    } @else if (f.helperText) {
                      <span class="pvx-helper">{{ f.helperText }}</span>
                    }
                  </div>
                }
              </div>
            }
          </div>

          <div class="pvx-modal-foot">
            <button type="button" class="pvx-btn-cancel" (click)="cancel()">
              {{ state.config.cancelText || 'Cancel' }}
            </button>
            <button
              type="button"
              class="pvx-btn-confirm"
              [class]="'tone-' + (state.config.tone || 'info')"
              [disabled]="!isValid()"
              (click)="submit()"
            >
              {{ state.config.confirmText || 'Confirm' }}
            </button>
          </div>
        </div>
      </div>
    }
  `,
  styles: [
    `
      .pvx-backdrop {
        position: fixed;
        inset: 0;
        z-index: 2000;
        background: rgba(15, 23, 42, 0.58);
        backdrop-filter: blur(6px);
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 20px;
        animation: pvxFade 0.16s ease-out;
      }
      .pvx-modal {
        width: 100%;
        max-width: 480px;
        background: #ffffff;
        border-radius: 20px;
        border: 1px solid #e2e8f0;
        box-shadow: 0 28px 70px rgba(15, 23, 42, 0.32);
        overflow: hidden;
        animation: pvxPop 0.18s cubic-bezier(0.16, 1, 0.3, 1);
      }
      .pvx-modal-head {
        display: flex;
        justify-content: space-between;
        align-items: flex-start;
        gap: 12px;
        padding: 20px 22px 16px;
        border-bottom: 1px solid #f1f5f9;
        background: #fafbfc;
      }
      .pvx-head-left { display: flex; align-items: center; gap: 13px; }
      .pvx-icon-badge {
        width: 40px;
        height: 40px;
        border-radius: 12px;
        display: grid;
        place-items: center;
        font-size: 17px;
        font-weight: 900;
        flex-shrink: 0;
      }
      .pvx-icon-badge.tone-info { background: #eef2ff; color: #4338ca; }
      .pvx-icon-badge.tone-warning { background: #fef3c7; color: #b45309; }
      .pvx-icon-badge.tone-danger { background: #fee2e2; color: #dc2626; }
      .pvx-icon-badge.tone-success { background: #dcfce7; color: #15803d; }
      .pvx-eyebrow {
        display: block;
        font-size: 10px;
        font-weight: 800;
        letter-spacing: 0.14em;
        color: #64748b;
        text-transform: uppercase;
        margin-bottom: 2px;
      }
      .pvx-modal-head h2 { margin: 0; font-size: 18px; font-weight: 800; color: #0f172a; line-height: 1.25; }
      .pvx-close {
        border: none;
        background: #f1f5f9;
        color: #475569;
        width: 30px;
        height: 30px;
        border-radius: 8px;
        cursor: pointer;
        font-size: 13px;
        font-weight: 700;
      }
      .pvx-close:hover { background: #e2e8f0; color: #0f172a; }
      .pvx-modal-body { padding: 18px 22px 20px; }
      .pvx-sub { margin: 0 0 16px; font-size: 13.5px; line-height: 1.55; color: #475569; }
      .pvx-fields { display: flex; flex-direction: column; gap: 14px; }
      .pvx-field { display: flex; flex-direction: column; gap: 6px; }
      .pvx-label-row { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
      .pvx-label-row label { font-size: 12.5px; font-weight: 700; color: #1e293b; }
      .req { color: #dc2626; }
      .pvx-count { font-size: 11px; font-weight: 700; color: #94a3b8; }
      .pvx-count.ok { color: #059669; }
      .pvx-input {
        width: 100%;
        box-sizing: border-box;
        border: 1.5px solid #cbd5e1;
        border-radius: 11px;
        padding: 10px 13px;
        font-size: 14px;
        font-family: inherit;
        color: #0f172a;
        background: #ffffff;
        outline: none;
        transition: border-color 0.15s ease, box-shadow 0.15s ease;
      }
      .pvx-input:focus {
        border-color: #0f172a;
        box-shadow: 0 0 0 3px rgba(15, 23, 42, 0.1);
      }
      .pvx-helper { font-size: 11.5px; color: #64748b; }
      .pvx-err { font-size: 11.5px; font-weight: 600; color: #dc2626; }
      .pvx-modal-foot {
        display: flex;
        justify-content: flex-end;
        gap: 10px;
        padding: 14px 22px 18px;
        background: #f8fafc;
        border-top: 1px solid #f1f5f9;
      }
      .pvx-btn-cancel {
        border: 1px solid #cbd5e1;
        background: #ffffff;
        color: #334155;
        border-radius: 10px;
        padding: 9px 16px;
        font-size: 13.5px;
        font-weight: 700;
        cursor: pointer;
        font-family: inherit;
      }
      .pvx-btn-cancel:hover { background: #f1f5f9; }
      .pvx-btn-confirm {
        border: none;
        border-radius: 10px;
        padding: 9px 20px;
        font-size: 13.5px;
        font-weight: 700;
        color: #ffffff;
        cursor: pointer;
        font-family: inherit;
      }
      .pvx-btn-confirm.tone-info { background: #0f172a; }
      .pvx-btn-confirm.tone-warning { background: #d97706; }
      .pvx-btn-confirm.tone-danger { background: #dc2626; }
      .pvx-btn-confirm.tone-success { background: #059669; }
      .pvx-btn-confirm:disabled { opacity: 0.45; cursor: not-allowed; }
      @keyframes pvxFade { from { opacity: 0; } to { opacity: 1; } }
      @keyframes pvxPop { from { opacity: 0; transform: scale(0.95) translateY(6px); } to { opacity: 1; transform: scale(1) translateY(0); } }
    `,
  ],
})
export class PivexaModalHostComponent {
  readonly modal = inject(PivexaModalService);
  values: Record<string, string> = {};
  touched = false;

  constructor() {
    effect(() => {
      const state = this.modal.active();
      this.touched = false;
      const next: Record<string, string> = {};
      if (state?.config.fields) {
        for (const f of state.config.fields) {
          next[f.key] = f.defaultValue !== undefined ? String(f.defaultValue) : '';
        }
      }
      this.values = next;
    });
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.modal.active()) this.cancel();
  }

  trimmedLen(key: string): number {
    return (this.values[key] ?? '').trim().length;
  }

  fieldError(f: ModalFieldConfig): string | null {
    const raw = (this.values[f.key] ?? '').trim();
    if (!this.touched && raw.length === 0) return null;
    if (f.required && !raw) return `${f.label} is required.`;
    if (f.minLength && raw.length < f.minLength) {
      return `Please enter at least ${f.minLength} characters.`;
    }
    if (f.type === 'number' && raw !== '') {
      const num = Number(raw);
      if (!Number.isFinite(num)) return 'Enter a valid number.';
      if (f.min !== undefined && num < f.min) return `Minimum value is ${f.min}.`;
      if (f.max !== undefined && num > f.max) return `Maximum value is ${f.max}.`;
    }
    return null;
  }

  isValid(): boolean {
    const fields = this.modal.active()?.config.fields || [];
    for (const f of fields) {
      const raw = (this.values[f.key] ?? '').trim();
      if (f.required && !raw) return false;
      if (f.minLength && raw.length < f.minLength) return false;
      if (f.type === 'number' && raw !== '') {
        const num = Number(raw);
        if (!Number.isFinite(num)) return false;
        if (f.min !== undefined && num < f.min) return false;
        if (f.max !== undefined && num > f.max) return false;
      }
    }
    return true;
  }

  submit(): void {
    this.touched = true;
    if (!this.isValid()) return;
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(this.values)) {
      out[k] = (v ?? '').trim();
    }
    this.modal.close(out);
  }

  cancel(): void {
    this.modal.close(null);
  }
}
