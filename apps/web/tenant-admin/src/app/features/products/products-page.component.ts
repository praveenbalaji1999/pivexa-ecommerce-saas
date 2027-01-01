import { CurrencyPipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { environment } from '../../../environments/environment';
import { TenantAdminApiService } from '../../core/services/tenant-admin-api.service';
import { StatusPillComponent } from '../../shared/components/status-pill.component';

@Component({
  selector: 'pvx-ta-products',
  standalone: true,
  imports: [CurrencyPipe, ReactiveFormsModule, MatCardModule, MatButtonModule, MatFormFieldModule, MatInputModule, MatSelectModule, StatusPillComponent],
  template: `
    <div class="head">
      <div>
        <span class="eyebrow">CATALOG MANAGEMENT</span>
        <h1>Products, Photos, Variants &amp; Categories</h1>
        <p>Upload product photos, configure discounts &amp; size/colour variants, and manage store departments.</p>
      </div>
    </div>

    @if (feedback()) { <div class="banner ok">{{ feedback() }}</div> }
    @if (error()) { <div class="banner err">{{ error() }}</div> }

    <div class="split">
      <mat-card class="panel">
        <h2>Categories</h2>
        <form [formGroup]="catForm" (ngSubmit)="createCategory()" class="inline-form">
          <mat-form-field appearance="outline" class="grow"><mat-label>Category Name</mat-label><input matInput formControlName="name" /></mat-form-field>
          <button mat-flat-button color="primary" type="submit" [disabled]="catForm.invalid">Add</button>
        </form>
        <div class="chips">
          @for (c of categories(); track c.id) {
            <span class="chip">{{ c.name }} ({{ c._count?.products ?? 0 }})</span>
          }
        </div>
      </mat-card>

      <mat-card class="panel">
        <h2>Add New Product</h2>
        <form [formGroup]="prodForm" (ngSubmit)="createProduct()" class="grid-form">
          <mat-form-field appearance="outline"><mat-label>Product Name</mat-label><input matInput formControlName="name" /></mat-form-field>
          <mat-form-field appearance="outline"><mat-label>SKU</mat-label><input matInput formControlName="sku" /></mat-form-field>
          <mat-form-field appearance="outline">
            <mat-label>Category</mat-label>
            <mat-select formControlName="categoryId">
              <mat-option value="">Uncategorized</mat-option>
              @for (c of categories(); track c.id) { <mat-option [value]="c.id">{{ c.name }}</mat-option> }
            </mat-select>
          </mat-form-field>
          <mat-form-field appearance="outline"><mat-label>MRP / Selling Price</mat-label><input matInput type="number" formControlName="sellingPrice" /></mat-form-field>
          <mat-form-field appearance="outline"><mat-label>Discount Price (Optional)</mat-label><input matInput type="number" formControlName="discountPrice" /></mat-form-field>
          <mat-form-field appearance="outline"><mat-label>Tax Rate (%)</mat-label><input matInput type="number" formControlName="taxRate" /></mat-form-field>
          <mat-form-field appearance="outline"><mat-label>Opening Stock</mat-label><input matInput type="number" formControlName="initialStock" /></mat-form-field>
          <div class="file-box">
            <label class="file-lbl">Product Photo (JPG / PNG / WEBP)</label>
            <input type="file" accept="image/jpeg,image/png,image/webp" (change)="onNewProductFile($event)" />
          </div>
          <mat-form-field appearance="outline" class="full"><mat-label>Description</mat-label><input matInput formControlName="description" placeholder="Fabric, fit, care instructions..." /></mat-form-field>
          <div class="full">
            <button mat-flat-button color="primary" type="submit" [disabled]="prodForm.invalid || busy()">
              {{ busy() ? 'Saving...' : 'Create Product' }}
            </button>
          </div>
        </form>
      </mat-card>
    </div>

    @if (editingProduct(); as ep) {
      <mat-card class="panel edit-card">
        <div class="edit-head">
          <h2>Edit Product — {{ ep.name }} (<code>{{ ep.sku }}</code>)</h2>
          <button mat-stroked-button type="button" (click)="editingProduct.set(null)">Close</button>
        </div>
        <form [formGroup]="editForm" (ngSubmit)="saveEdit()" class="grid-form">
          <mat-form-field appearance="outline"><mat-label>Product Name</mat-label><input matInput formControlName="name" /></mat-form-field>
          <mat-form-field appearance="outline"><mat-label>Selling Price</mat-label><input matInput type="number" formControlName="sellingPrice" /></mat-form-field>
          <mat-form-field appearance="outline"><mat-label>Discount Price</mat-label><input matInput type="number" formControlName="discountPrice" /></mat-form-field>
          <mat-form-field appearance="outline"><mat-label>Tax Rate (%)</mat-label><input matInput type="number" formControlName="taxRate" /></mat-form-field>
          <mat-form-field appearance="outline">
            <mat-label>Status</mat-label>
            <mat-select formControlName="status">
              <mat-option value="ACTIVE">ACTIVE</mat-option>
              <mat-option value="DRAFT">DRAFT</mat-option>
            </mat-select>
          </mat-form-field>
          <mat-form-field appearance="outline" class="full"><mat-label>Description</mat-label><input matInput formControlName="description" /></mat-form-field>
          <div class="full"><button mat-flat-button color="primary" type="submit" [disabled]="editForm.invalid || busy()">Save Changes</button></div>
        </form>
      </mat-card>
    }

    @if (variantProduct(); as vp) {
      <mat-card class="panel edit-card">
        <div class="edit-head">
          <h2>Add Size / Colour Variant — {{ vp.name }}</h2>
          <button mat-stroked-button type="button" (click)="variantProduct.set(null)">Close</button>
        </div>
        <form [formGroup]="variantForm" (ngSubmit)="saveVariant()" class="grid-form">
          <mat-form-field appearance="outline"><mat-label>Variant SKU</mat-label><input matInput formControlName="sku" placeholder="e.g. SAREE-RED-M" /></mat-form-field>
          <mat-form-field appearance="outline"><mat-label>Size</mat-label><input matInput formControlName="size" placeholder="S / M / L / XL / Free" /></mat-form-field>
          <mat-form-field appearance="outline"><mat-label>Colour</mat-label><input matInput formControlName="colour" placeholder="Crimson / Indigo" /></mat-form-field>
          <mat-form-field appearance="outline"><mat-label>Material</mat-label><input matInput formControlName="material" placeholder="Cotton / Silk" /></mat-form-field>
          <mat-form-field appearance="outline"><mat-label>Selling Price</mat-label><input matInput type="number" formControlName="sellingPrice" /></mat-form-field>
          <mat-form-field appearance="outline"><mat-label>Opening Stock</mat-label><input matInput type="number" formControlName="initialStock" /></mat-form-field>
          <div class="full"><button mat-flat-button color="primary" type="submit" [disabled]="variantForm.invalid || busy()">Add Variant</button></div>
        </form>
      </mat-card>
    }

    <mat-card class="panel">
      <h2>Store Catalog ({{ products().length }})</h2>
      @if (products().length === 0) {
        <p class="empty">No products added yet.</p>
      } @else {
        <table class="tbl">
          <thead>
            <tr>
              <th>Product</th>
              <th>SKU</th>
              <th>Category</th>
              <th>Price</th>
              <th>Variants</th>
              <th>Stock</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            @for (p of products(); track p.id) {
              <tr>
                <td>
                  <div class="prod-cell">
                    @if (thumbUrl(p); as src) {
                      <img [src]="src" [alt]="p.name" class="thumb" />
                    } @else {
                      <span class="thumb-placeholder">No Img</span>
                    }
                    <div>
                      <strong>{{ p.name }}</strong>
                      @if (p.description) { <div class="sub">{{ p.description }}</div> }
                    </div>
                  </div>
                </td>
                <td><code>{{ p.sku }}</code></td>
                <td>{{ p.category?.name || '-' }}</td>
                <td>
                  <strong>{{ (p.discountPrice ?? p.sellingPrice) | currency: 'INR' : 'symbol' : '1.0-0' }}</strong>
                  @if (p.discountPrice && p.discountPrice < p.sellingPrice) {
                    <div class="mrp">{{ p.sellingPrice | currency: 'INR' : 'symbol' : '1.0-0' }}</div>
                  }
                </td>
                <td>{{ p.variants?.length || 0 }}</td>
                <td><strong>{{ p.availableStock ?? p.inventoryBalances?.[0]?.onHandQty ?? 0 }}</strong></td>
                <td><pvx-ta-status-pill [label]="p.status" [variant]="p.status === 'ACTIVE' ? 'ok' : 'neutral'" /></td>
                <td>
                  <div class="row-actions">
                    <label class="upload-pill">
                      Photo
                      <input type="file" accept="image/jpeg,image/png,image/webp" hidden (change)="uploadPhotoForProduct(p, $event)" />
                    </label>
                    <button type="button" class="act-btn" (click)="openEdit(p)">Edit</button>
                    <button type="button" class="act-btn" (click)="openVariant(p)">+ Variant</button>
                    <button type="button" class="act-btn danger" (click)="archive(p.id)">Archive</button>
                  </div>
                </td>
              </tr>
            }
          </tbody>
        </table>
      }
    </mat-card>
  `,
  styles: [
    `
      .head { margin-bottom: 18px; }
      .eyebrow { font-size: 11px; font-weight: 700; letter-spacing: 0.14em; color: #059669; }
      .head h1 { margin: 4px 0; font-size: 25px; font-weight: 800; }
      .head p { margin: 0; color: #64748b; font-size: 14px; }
      .banner { padding: 11px 14px; border-radius: 10px; margin-bottom: 14px; font-size: 13px; font-weight: 600; }
      .banner.ok { background: #ecfdf5; color: #065f46; border: 1px solid #a7f3d0; }
      .banner.err { background: #fef2f2; color: #991b1b; border: 1px solid #fecaca; }
      .split { display: grid; grid-template-columns: 0.8fr 1.6fr; gap: 16px; margin-bottom: 16px; align-items: start; }
      .panel { padding: 20px; margin-bottom: 16px; }
      .panel h2 { margin: 0 0 12px; font-size: 16px; font-weight: 700; }
      .edit-card { border: 2px solid #0f172a !important; }
      .edit-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; }
      .inline-form { display: flex; gap: 10px; align-items: center; }
      .grow { flex: 1; }
      .grid-form { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 8px; }
      .full { grid-column: 1 / -1; }
      .file-box { display: flex; flex-direction: column; justify-content: center; gap: 4px; padding: 6px 10px; border: 1px dashed #cbd5e1; border-radius: 10px; font-size: 12px; }
      .file-lbl { font-weight: 700; color: #475569; }
      .chips { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
      .chip { background: #f1f5f9; padding: 4px 10px; border-radius: 999px; font-size: 12px; font-weight: 600; }
      .prod-cell { display: flex; align-items: center; gap: 10px; }
      .thumb { width: 44px; height: 52px; object-fit: cover; border-radius: 8px; border: 1px solid #e2e8f0; flex-shrink: 0; }
      .thumb-placeholder { width: 44px; height: 52px; border-radius: 8px; background: #f1f5f9; color: #94a3b8; font-size: 10px; font-weight: 700; display: grid; place-items: center; flex-shrink: 0; }
      .sub { font-size: 11.5px; color: #64748b; max-width: 240px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .mrp { font-size: 11.5px; color: #94a3b8; text-decoration: line-through; }
      .row-actions { display: flex; gap: 6px; flex-wrap: wrap; }
      .upload-pill, .act-btn { border: 1px solid #cbd5e1; background: #fff; color: #0f172a; border-radius: 8px; padding: 5px 9px; font-size: 11.5px; font-weight: 700; cursor: pointer; font-family: inherit; }
      .upload-pill { border-color: #059669; color: #047857; background: #ecfdf5; }
      .act-btn.danger { color: #b91c1c; border-color: #fecaca; }
      .empty { color: #64748b; font-size: 13px; }
      @media (max-width: 900px) { .split { grid-template-columns: 1fr; } }
    `,
  ],
})
export class ProductsPageComponent implements OnInit {
  private readonly api = inject(TenantAdminApiService);
  private readonly fb = inject(FormBuilder);

  readonly categories = signal<any[]>([]);
  readonly products = signal<any[]>([]);
  readonly editingProduct = signal<any | null>(null);
  readonly variantProduct = signal<any | null>(null);
  readonly busy = signal(false);
  readonly feedback = signal<string | null>(null);
  readonly error = signal<string | null>(null);
  private pendingNewFile: File | null = null;

  readonly catForm = this.fb.nonNullable.group({ name: ['', [Validators.required, Validators.minLength(2)]] });
  readonly prodForm = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.minLength(2)]],
    sku: ['', [Validators.required, Validators.minLength(2)]],
    categoryId: [''],
    sellingPrice: [999, [Validators.required, Validators.min(0)]],
    discountPrice: [null as number | null],
    taxRate: [5, [Validators.min(0)]],
    initialStock: [10, [Validators.min(0)]],
    description: [''],
  });
  readonly editForm = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.minLength(2)]],
    sellingPrice: [0, [Validators.required, Validators.min(0)]],
    discountPrice: [null as number | null],
    taxRate: [0, [Validators.min(0)]],
    status: ['ACTIVE'],
    description: [''],
  });
  readonly variantForm = this.fb.nonNullable.group({
    sku: ['', [Validators.required, Validators.minLength(2)]],
    size: ['M'],
    colour: [''],
    material: [''],
    sellingPrice: [999, [Validators.required, Validators.min(0)]],
    initialStock: [10, [Validators.min(0)]],
  });

  ngOnInit(): void {
    this.load();
  }

  thumbUrl(p: any): string | null {
    const key = p?.images?.[0]?.fileAsset?.storageKey;
    if (!key) return null;
    const origin = environment.apiBaseUrl.replace(/\/api\/v1\/?$/, '');
    return `${origin}/uploads/${key}`;
  }

  load(): void {
    this.api.listCategories().subscribe({ next: (c) => this.categories.set(c), error: () => {} });
    this.api.listProducts().subscribe({
      next: (r) => this.products.set(r.items),
      error: (err) => this.error.set(err?.error?.error?.message || 'Failed to load products.'),
    });
  }

  onNewProductFile(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.pendingNewFile = input.files?.[0] || null;
  }

  createCategory(): void {
    if (this.catForm.invalid) return;
    this.api.createCategory(this.catForm.getRawValue()).subscribe({
      next: () => {
        this.catForm.reset();
        this.feedback.set('Category created.');
        this.load();
      },
      error: (err) => this.error.set(err?.error?.error?.message || 'Failed to create category.'),
    });
  }

  createProduct(): void {
    if (this.prodForm.invalid) return;
    this.busy.set(true);
    this.error.set(null);
    const raw = this.prodForm.getRawValue();
    const payload: Record<string, unknown> = {
      name: raw.name,
      sku: raw.sku,
      categoryId: raw.categoryId || null,
      sellingPrice: Number(raw.sellingPrice),
      taxRate: Number(raw.taxRate || 0),
      initialStock: Number(raw.initialStock || 0),
      ...(raw.discountPrice ? { discountPrice: Number(raw.discountPrice) } : {}),
      ...(raw.description?.trim() ? { description: raw.description.trim() } : {}),
    };

    this.api.createProduct(payload).subscribe({
      next: (created) => {
        const file = this.pendingNewFile;
        this.pendingNewFile = null;
        this.prodForm.reset({ sellingPrice: 999, discountPrice: null, taxRate: 5, initialStock: 10, description: '' });
        if (file && created?.id) {
          void this.uploadAndAttach(created.id, created.name, file);
        } else {
          this.busy.set(false);
          this.feedback.set(`Product "${created.name}" created.`);
          this.load();
        }
      },
      error: (err) => {
        this.busy.set(false);
        this.error.set(err?.error?.error?.message || 'Failed to create product.');
      },
    });
  }

  openEdit(p: any): void {
    this.variantProduct.set(null);
    this.editingProduct.set(p);
    this.editForm.setValue({
      name: p.name || '',
      sellingPrice: Number(p.sellingPrice || 0),
      discountPrice: p.discountPrice != null ? Number(p.discountPrice) : null,
      taxRate: Number(p.taxRate || 0),
      status: p.status || 'ACTIVE',
      description: p.description || '',
    });
  }

  saveEdit(): void {
    const ep = this.editingProduct();
    if (!ep || this.editForm.invalid) return;
    this.busy.set(true);
    const raw = this.editForm.getRawValue();
    this.api
      .updateProduct(ep.id, {
        name: raw.name,
        sellingPrice: Number(raw.sellingPrice),
        discountPrice: raw.discountPrice ? Number(raw.discountPrice) : null,
        taxRate: Number(raw.taxRate || 0),
        status: raw.status,
        description: raw.description,
      })
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.editingProduct.set(null);
          this.feedback.set('Product updated.');
          this.load();
        },
        error: (err) => {
          this.busy.set(false);
          this.error.set(err?.error?.error?.message || 'Failed to update product.');
        },
      });
  }

  openVariant(p: any): void {
    this.editingProduct.set(null);
    this.variantProduct.set(p);
    this.variantForm.setValue({
      sku: `${p.sku}-M`,
      size: 'M',
      colour: '',
      material: '',
      sellingPrice: Number(p.discountPrice ?? p.sellingPrice ?? 999),
      initialStock: 10,
    });
  }

  saveVariant(): void {
    const vp = this.variantProduct();
    if (!vp || this.variantForm.invalid) return;
    this.busy.set(true);
    const raw = this.variantForm.getRawValue();
    this.api
      .addProductVariant(vp.id, {
        sku: raw.sku,
        size: raw.size || undefined,
        colour: raw.colour || undefined,
        material: raw.material || undefined,
        sellingPrice: Number(raw.sellingPrice),
        initialStock: Number(raw.initialStock || 0),
      })
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.variantProduct.set(null);
          this.feedback.set(`Variant added to "${vp.name}".`);
          this.load();
        },
        error: (err) => {
          this.busy.set(false);
          this.error.set(err?.error?.error?.message || 'Failed to add variant.');
        },
      });
  }

  uploadPhotoForProduct(p: any, event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    void this.uploadAndAttach(p.id, p.name, file);
  }

  private async uploadAndAttach(productId: string, productName: string, file: File): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    try {
      const base64 = await this.readBase64(file);
      this.api
        .uploadFile({
          originalName: file.name,
          mimeType: file.type || 'image/jpeg',
          base64Content: base64,
          purpose: 'product',
        })
        .subscribe({
          next: (asset) => {
            this.api
              .attachProductImage(productId, {
                fileAssetId: asset.id,
                altText: productName,
                isPrimary: true,
              })
              .subscribe({
                next: () => {
                  this.busy.set(false);
                  this.feedback.set(`Photo uploaded and set as primary image for "${productName}"!`);
                  this.load();
                },
                error: (err) => {
                  this.busy.set(false);
                  this.error.set(err?.error?.error?.message || 'Failed to attach image.');
                },
              });
          },
          error: (err) => {
            this.busy.set(false);
            this.error.set(err?.error?.error?.message || 'Photo upload failed (JPG/PNG/WEBP max 10MB).');
          },
        });
    } catch {
      this.busy.set(false);
      this.error.set('Could not read image file.');
    }
  }

  private readBase64(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const res = String(reader.result || '');
        const idx = res.indexOf(',');
        resolve(idx >= 0 ? res.slice(idx + 1) : res);
      };
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(file);
    });
  }

  archive(id: string): void {
    this.api.archiveProduct(id).subscribe({
      next: () => {
        this.feedback.set('Product archived.');
        this.load();
      },
      error: (err) => this.error.set(err?.error?.error?.message || 'Failed to archive product.'),
    });
  }
}
