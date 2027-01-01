import { CurrencyPipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { TenantAdminApiService } from '../../core/services/tenant-admin-api.service';
import { PaginationBarComponent } from '../../shared/components/pagination-bar.component';
import { PivexaModalService } from '../../shared/components/pivexa-modal.service';
import { StatusPillComponent } from '../../shared/components/status-pill.component';
import { PRESET_COLOURS, colourHex, prepareImageForUpload, resolveProductThumb } from '../../shared/utils/media.util';

@Component({
  selector: 'pvx-ta-products',
  standalone: true,
  imports: [
    CurrencyPipe,
    FormsModule,
    ReactiveFormsModule,
    RouterLink,
    MatCardModule,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    StatusPillComponent,
    PaginationBarComponent,
  ],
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
            <span class="chip">
              <span>{{ c.name }} ({{ c._count?.products ?? 0 }})</span>
              <button type="button" class="chip-act" title="Rename category" (click)="editCategory(c)">✎</button>
              <button type="button" class="chip-act del" title="Delete category" (click)="deleteCategory(c)">✕</button>
            </span>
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
          <mat-form-field appearance="outline"><mat-label>Wholesale / Cost Price</mat-label><input matInput type="number" formControlName="purchasePrice" /></mat-form-field>
          <mat-form-field appearance="outline"><mat-label>MRP / Selling Price</mat-label><input matInput type="number" formControlName="sellingPrice" /></mat-form-field>
          <mat-form-field appearance="outline"><mat-label>Discount Price (Optional)</mat-label><input matInput type="number" formControlName="discountPrice" /></mat-form-field>
          <mat-form-field appearance="outline"><mat-label>Tax Rate (%)</mat-label><input matInput type="number" formControlName="taxRate" /></mat-form-field>
          <mat-form-field appearance="outline"><mat-label>Opening Stock</mat-label><input matInput type="number" formControlName="initialStock" /></mat-form-field>
          <div class="file-box">
            <label class="file-lbl">Product Photo (JPG / PNG / WEBP / AVIF)</label>
            <input type="file" accept="image/*" (change)="onNewProductFile($event)" />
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
          <mat-form-field appearance="outline"><mat-label>Wholesale / Cost Price</mat-label><input matInput type="number" formControlName="purchasePrice" /></mat-form-field>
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
          <div class="full swatch-picker">
            <span class="file-lbl">Quick Pick Size:</span>
            <div class="swatch-row">
              @for (sz of presetSizes; track sz) {
                <button
                  type="button"
                  class="swatch-choice"
                  [class.active]="variantForm.controls.size.value === sz"
                  (click)="pickVariantSize(sz)"
                >
                  {{ sz }}
                </button>
              }
            </div>
          </div>
          <div class="full swatch-picker">
            <span class="file-lbl">Quick Pick Colour:</span>
            <div class="swatch-row">
              @for (col of presetColours; track col) {
                <button
                  type="button"
                  class="swatch-choice"
                  [class.active]="variantForm.controls.colour.value === col"
                  (click)="pickVariantColour(col)"
                >
                  <span class="swatch-dot" [style.background]="swatch(col)"></span>
                  {{ col }}
                </button>
              }
            </div>
          </div>
          <mat-form-field appearance="outline"><mat-label>Variant SKU</mat-label><input matInput formControlName="sku" placeholder="e.g. SAREE-RED-M" /></mat-form-field>
          <mat-form-field appearance="outline"><mat-label>Size</mat-label><input matInput formControlName="size" placeholder="S / M / L / XL / Free" /></mat-form-field>
          <mat-form-field appearance="outline"><mat-label>Colour</mat-label><input matInput formControlName="colour" placeholder="Crimson / Indigo" /></mat-form-field>
          <mat-form-field appearance="outline"><mat-label>Material</mat-label><input matInput formControlName="material" placeholder="Cotton / Silk" /></mat-form-field>
          <mat-form-field appearance="outline"><mat-label>Wholesale / Cost Price</mat-label><input matInput type="number" formControlName="purchasePrice" /></mat-form-field>
          <mat-form-field appearance="outline"><mat-label>Selling Price</mat-label><input matInput type="number" formControlName="sellingPrice" /></mat-form-field>
          <mat-form-field appearance="outline"><mat-label>Opening Stock</mat-label><input matInput type="number" formControlName="initialStock" /></mat-form-field>
          <div class="full"><button mat-flat-button color="primary" type="submit" [disabled]="variantForm.invalid || busy()">Add Variant</button></div>
        </form>
      </mat-card>
    }

    <mat-card class="panel">
      <div class="catalog-head">
        <h2>Store Catalog ({{ totalProducts() }})</h2>
        <div class="catalog-search">
          <input
            type="search"
            class="search-inp"
            [(ngModel)]="searchTerm"
            (keyup.enter)="onSearch()"
            placeholder="Search by product name or SKU..."
          />
          <button type="button" class="act-btn" (click)="onSearch()">Search</button>
          @if (searchTerm) {
            <button type="button" class="act-btn" (click)="clearSearch()">Clear</button>
          }
        </div>
      </div>
      @if (products().length === 0) {
        <p class="empty">No products found.</p>
      } @else {
        <table class="tbl">
          <thead>
            <tr>
              <th>Product</th>
              <th>SKU</th>
              <th>Category</th>
              <th>Cost / Sell / Profit</th>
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
                    <span class="mrp"> {{ p.sellingPrice | currency: 'INR' : 'symbol' : '1.0-0' }}</span>
                  }
                  <div class="cost-line">
                    Cost: {{ (+p.purchasePrice || 0) | currency: 'INR' : 'symbol' : '1.0-0' }} ·
                    <span [class.profit-pos]="unitProfit(p) >= 0" [class.profit-neg]="unitProfit(p) < 0">
                      {{ unitProfit(p) >= 0 ? '+' : '' }}{{ unitProfit(p) | currency: 'INR' : 'symbol' : '1.0-0' }} ({{ unitMarginPct(p) }}%)
                    </span>
                  </div>
                </td>
                <td>
                  @if (p.variants?.length) {
                    <div class="var-pills">
                      @for (v of p.variants; track v.id) {
                        <span class="var-chip">
                          @if (v.colour) { <span class="swatch-dot" [style.background]="swatch(v.colour)"></span> }
                          {{ v.colour || '' }} {{ v.size || v.sku }}
                        </span>
                      }
                    </div>
                  } @else {
                    <span class="sub">Single</span>
                  }
                </td>
                <td><strong>{{ p.availableStock ?? p.inventoryBalances?.[0]?.onHandQty ?? 0 }}</strong></td>
                <td><pvx-ta-status-pill [label]="p.status" [variant]="p.status === 'ACTIVE' ? 'ok' : 'neutral'" /></td>
                <td>
                  <div class="row-actions">
                    <label class="upload-pill">
                      Photo
                      <input type="file" accept="image/*" hidden (change)="uploadPhotoForProduct(p, $event)" />
                    </label>
                    <button type="button" class="act-btn" (click)="openEdit(p)">Edit</button>
                    <button type="button" class="act-btn" (click)="openVariant(p)">+ Variant</button>
                    <a class="act-btn qr-pill" [routerLink]="['/growth']" [queryParams]="{ productId: p.id }">QR Tag</a>
                    <button type="button" class="act-btn danger" (click)="archive(p)">Delete</button>
                  </div>
                </td>
              </tr>
            }
          </tbody>
        </table>
        <pvx-ta-pagination
          label="products"
          [page]="page()"
          [limit]="limit()"
          [total]="totalProducts()"
          [totalPages]="totalPages()"
          (pageChange)="onPageChange($event)"
          (limitChange)="onLimitChange($event)"
        />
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
      .chip { display: inline-flex; align-items: center; gap: 6px; background: #f1f5f9; padding: 4px 10px; border-radius: 999px; font-size: 12px; font-weight: 600; }
      .chip-act { border: none; background: transparent; color: #475569; cursor: pointer; font-size: 12px; padding: 0 2px; line-height: 1; }
      .chip-act:hover { color: #0f172a; }
      .chip-act.del:hover { color: #dc2626; }
      .prod-cell { display: flex; align-items: center; gap: 10px; }
      .thumb { width: 44px; height: 52px; object-fit: cover; border-radius: 8px; border: 1px solid #e2e8f0; flex-shrink: 0; }
      .thumb-placeholder { width: 44px; height: 52px; border-radius: 8px; background: #f1f5f9; color: #94a3b8; font-size: 10px; font-weight: 700; display: grid; place-items: center; flex-shrink: 0; }
      .sub { font-size: 11.5px; color: #64748b; max-width: 240px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .mrp { font-size: 11.5px; color: #94a3b8; text-decoration: line-through; }
      .cost-line { font-size: 11px; color: #64748b; margin-top: 2px; }
      .profit-pos { color: #059669; font-weight: 700; }
      .profit-neg { color: #dc2626; font-weight: 700; }
      .row-actions { display: flex; gap: 6px; flex-wrap: wrap; }
      .upload-pill, .act-btn { border: 1px solid #cbd5e1; background: #fff; color: #0f172a; border-radius: 8px; padding: 5px 9px; font-size: 11.5px; font-weight: 700; cursor: pointer; font-family: inherit; text-decoration: none; display: inline-flex; align-items: center; }
      .upload-pill { border-color: #059669; color: #047857; background: #ecfdf5; }
      .act-btn.qr-pill { border-color: #2563eb; color: #1d4ed8; background: #eff6ff; }
      .act-btn.danger { color: #b91c1c; border-color: #fecaca; }
      .swatch-picker { display: flex; flex-direction: column; gap: 6px; margin-bottom: 6px; }
      .swatch-row { display: flex; flex-wrap: wrap; gap: 6px; }
      .swatch-choice { display: inline-flex; align-items: center; gap: 5px; border: 1px solid #cbd5e1; background: #fff; border-radius: 999px; padding: 4px 10px; font-size: 11.5px; font-weight: 600; cursor: pointer; font-family: inherit; }
      .swatch-choice.active { border-color: #0f172a; background: #0f172a; color: #fff; }
      .swatch-dot { width: 11px; height: 11px; border-radius: 50%; border: 1px solid rgba(15, 23, 42, 0.25); display: inline-block; flex-shrink: 0; }
      .var-pills { display: flex; flex-wrap: wrap; gap: 4px; max-width: 210px; }
      .var-chip { display: inline-flex; align-items: center; gap: 4px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 999px; padding: 2px 7px; font-size: 11px; font-weight: 600; }
      .catalog-head { display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; margin-bottom: 12px; }
      .catalog-head h2 { margin: 0; }
      .catalog-search { display: flex; gap: 8px; align-items: center; }
      .search-inp { border: 1px solid #cbd5e1; border-radius: 9px; padding: 7px 12px; font-size: 13px; min-width: 220px; font-family: inherit; }
      .empty { color: #64748b; font-size: 13px; }
      @media (max-width: 900px) { .split { grid-template-columns: 1fr; } }
    `,
  ],
})
export class ProductsPageComponent implements OnInit {
  private readonly api = inject(TenantAdminApiService);
  private readonly fb = inject(FormBuilder);
  private readonly modal = inject(PivexaModalService);

  readonly categories = signal<any[]>([]);
  readonly products = signal<any[]>([]);
  readonly page = signal(1);
  readonly limit = signal(12);
  readonly totalProducts = signal(0);
  readonly totalPages = signal(1);
  searchTerm = '';
  readonly editingProduct = signal<any | null>(null);
  readonly variantProduct = signal<any | null>(null);
  readonly busy = signal(false);
  readonly feedback = signal<string | null>(null);
  readonly error = signal<string | null>(null);
  readonly presetColours = PRESET_COLOURS;
  readonly presetSizes = ['XS', 'S', 'M', 'L', 'XL', 'XXL', 'Free Size'];
  private pendingNewFile: File | null = null;

  readonly catForm = this.fb.nonNullable.group({ name: ['', [Validators.required, Validators.minLength(2)]] });
  readonly prodForm = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.minLength(2)]],
    sku: ['', [Validators.required, Validators.minLength(2)]],
    categoryId: [''],
    purchasePrice: [400, [Validators.min(0)]],
    sellingPrice: [700, [Validators.required, Validators.min(0)]],
    discountPrice: [null as number | null],
    taxRate: [5, [Validators.min(0)]],
    initialStock: [10, [Validators.min(0)]],
    description: [''],
  });
  readonly editForm = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.minLength(2)]],
    purchasePrice: [0, [Validators.min(0)]],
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
    purchasePrice: [400, [Validators.min(0)]],
    sellingPrice: [700, [Validators.required, Validators.min(0)]],
    initialStock: [10, [Validators.min(0)]],
  });

  ngOnInit(): void {
    this.load();
  }

  unitProfit(p: any): number {
    return Number(p.discountPrice ?? p.sellingPrice ?? 0) - Number(p.purchasePrice ?? 0);
  }

  unitMarginPct(p: any): number {
    const sell = Number(p.discountPrice ?? p.sellingPrice ?? 0);
    if (sell <= 0) return 0;
    return Number(((this.unitProfit(p) / sell) * 100).toFixed(1));
  }

  thumbUrl(p: any): string | null {
    return resolveProductThumb(p);
  }
  swatch(colour?: string): string {
    return colourHex(colour);
  }
  pickVariantSize(size: string): void {
    const vp = this.variantProduct();
    const colour = this.variantForm.controls.colour.value || '';
    const skuParts = [vp?.sku, colour ? colour.slice(0, 3).toUpperCase() : '', size.replace(/\s+/g, '').toUpperCase()].filter(Boolean);
    this.variantForm.patchValue({ size, ...(vp ? { sku: skuParts.join('-') } : {}) });
  }
  pickVariantColour(colour: string): void {
    const vp = this.variantProduct();
    const size = this.variantForm.controls.size.value || 'M';
    this.variantForm.patchValue({
      colour,
      ...(vp ? { sku: `${vp.sku}-${colour.slice(0, 3).toUpperCase()}-${size.replace(/\s+/g, '').toUpperCase()}` } : {}),
    });
  }

  load(): void {
    this.api.listCategories().subscribe({ next: (c) => this.categories.set(c), error: () => {} });
    this.loadProducts();
  }

  loadProducts(): void {
    this.api.listProducts(this.searchTerm.trim(), this.page(), this.limit()).subscribe({
      next: (r) => {
        this.products.set(r.items);
        this.totalProducts.set(r.total);
        this.totalPages.set(r.totalPages);
      },
      error: (err) => this.error.set(err?.error?.error?.message || 'Failed to load products.'),
    });
  }

  onSearch(): void {
    this.page.set(1);
    this.loadProducts();
  }

  clearSearch(): void {
    this.searchTerm = '';
    this.page.set(1);
    this.loadProducts();
  }

  onPageChange(nextPage: number): void {
    this.page.set(nextPage);
    this.loadProducts();
  }

  onLimitChange(nextLimit: number): void {
    this.limit.set(nextLimit);
    this.page.set(1);
    this.loadProducts();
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

  async editCategory(c: any): Promise<void> {
    const res = await this.modal.open({
      eyebrow: 'CATEGORY MANAGEMENT',
      title: 'Rename Category',
      subtitle: 'Update the display name for this store category.',
      tone: 'info',
      confirmText: 'Save Category',
      fields: [
        {
          key: 'name',
          label: 'Category Name',
          type: 'text',
          required: true,
          minLength: 2,
          defaultValue: c.name,
        },
      ],
    });
    if (!res) return;
    this.api.updateCategory(c.id, { name: res['name'].trim() }).subscribe({
      next: () => {
        this.feedback.set(`Category renamed to "${res['name'].trim()}".`);
        this.load();
      },
      error: (err) => this.error.set(err?.error?.error?.message || 'Failed to update category.'),
    });
  }

  async deleteCategory(c: any): Promise<void> {
    const ok = await this.modal.confirm({
      eyebrow: 'DELETE CATEGORY',
      title: `Delete "${c.name}"?`,
      subtitle: 'This archives the category safely. Existing products and past orders remain intact.',
      tone: 'danger',
      confirmText: 'Delete Category',
    });
    if (!ok) return;
    this.api.deleteCategory(c.id).subscribe({
      next: () => {
        this.feedback.set(`Category "${c.name}" deleted.`);
        this.load();
      },
      error: (err) => this.error.set(err?.error?.error?.message || 'Failed to delete category.'),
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
      purchasePrice: Number(raw.purchasePrice || 0),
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
        this.prodForm.reset({ purchasePrice: 400, sellingPrice: 700, discountPrice: null, taxRate: 5, initialStock: 10, description: '' });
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
      purchasePrice: Number(p.purchasePrice || 0),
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
        purchasePrice: Number(raw.purchasePrice || 0),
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
      purchasePrice: Number(p.purchasePrice ?? 0),
      sellingPrice: Number(p.discountPrice ?? p.sellingPrice ?? 700),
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
        purchasePrice: Number(raw.purchasePrice || 0),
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
      const prepared = await prepareImageForUpload(file);
      this.api
        .uploadFile({
          originalName: prepared.originalName,
          mimeType: prepared.mimeType,
          base64Content: prepared.base64Content,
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
            this.error.set(err?.error?.error?.message || 'Photo upload failed (max 10MB).');
          },
        });
    } catch {
      this.busy.set(false);
      this.error.set('Could not decode image file. Try a standard JPG, PNG, WEBP, or AVIF photo.');
    }
  }

  async archive(p: any): Promise<void> {
    const ok = await this.modal.confirm({
      eyebrow: 'DELETE / ARCHIVE PRODUCT',
      title: `Delete "${p.name}"?`,
      subtitle:
        'This safely removes the product from your active catalog & storefront while preserving past GST invoices and profit reports.',
      tone: 'danger',
      confirmText: 'Delete Product',
    });
    if (!ok) return;
    this.api.archiveProduct(p.id).subscribe({
      next: () => {
        this.feedback.set(`Product "${p.name}" removed from active catalog.`);
        this.load();
      },
      error: (err) => this.error.set(err?.error?.error?.message || 'Failed to delete product.'),
    });
  }
}
