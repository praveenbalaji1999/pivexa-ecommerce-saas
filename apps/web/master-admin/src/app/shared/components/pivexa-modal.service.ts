import { Injectable, signal } from '@angular/core';

export type ModalTone = 'info' | 'warning' | 'danger' | 'success';

export interface ModalFieldConfig {
  key: string;
  label: string;
  type?: 'text' | 'textarea' | 'number' | 'select';
  placeholder?: string;
  defaultValue?: string | number;
  required?: boolean;
  minLength?: number;
  min?: number;
  max?: number;
  options?: string[];
  helperText?: string;
}

export interface PivexaModalConfig {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  tone?: ModalTone;
  confirmText?: string;
  cancelText?: string;
  fields?: ModalFieldConfig[];
}

export interface ActivePivexaModal {
  config: PivexaModalConfig;
  resolve: (result: Record<string, string> | null) => void;
}

@Injectable({ providedIn: 'root' })
export class PivexaModalService {
  readonly active = signal<ActivePivexaModal | null>(null);

  open(config: PivexaModalConfig): Promise<Record<string, string> | null> {
    return new Promise((resolve) => {
      this.active.set({ config, resolve });
    });
  }

  async confirm(config: Omit<PivexaModalConfig, 'fields'>): Promise<boolean> {
    const res = await this.open({ ...config, fields: [] });
    return res !== null;
  }

  close(result: Record<string, string> | null): void {
    const current = this.active();
    this.active.set(null);
    current?.resolve(result);
  }
}
