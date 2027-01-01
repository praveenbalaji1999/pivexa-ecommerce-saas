import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, ProductStatus, StockMovementType } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import { buildPaginatedResult } from '../../common/dto/pagination.dto';
import { slugify } from '../../common/utils/crypto.util';
import {
  AttachProductImageDto,
  CreateProductDto,
  CreateProductVariantDto,
  ListProductsQueryDto,
  UpdateProductDto,
} from './dto/catalog.dto';

@Injectable()
export class CatalogService {
  constructor(private readonly prisma: PrismaService) {}

  async listProducts(tenantId: string, query: ListProductsQueryDto, storefrontOnly = false) {
    const where: Prisma.ProductWhereInput = {
      tenantId,
      deletedAt: null,
      ...(storefrontOnly
        ? { status: ProductStatus.ACTIVE }
        : query.status
          ? { status: query.status }
          : {}),
      ...(query.categoryId ? { categoryId: query.categoryId } : {}),
      ...(query.featured !== undefined ? { isFeatured: query.featured } : {}),
      ...(query.minPrice !== undefined || query.maxPrice !== undefined
        ? {
            sellingPrice: {
              ...(query.minPrice !== undefined ? { gte: query.minPrice } : {}),
              ...(query.maxPrice !== undefined ? { lte: query.maxPrice } : {}),
            },
          }
        : {}),
      ...(query.search
        ? {
            OR: [
              { name: { contains: query.search, mode: 'insensitive' } },
              { sku: { contains: query.search, mode: 'insensitive' } },
              { description: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const orderBy: Prisma.ProductOrderByWithRelationInput =
      query.sortBy === 'price'
        ? { sellingPrice: query.sortOrder }
        : query.sortBy === 'name'
          ? { name: query.sortOrder }
          : { createdAt: query.sortOrder };

    const [items, total] = await Promise.all([
      this.prisma.product.findMany({
        where,
        include: {
          category: { select: { id: true, name: true, slug: true } },
          images: {
            include: { fileAsset: { select: { id: true, storageKey: true, mimeType: true } } },
            orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }],
          },
          variants: { where: { isActive: true } },
          inventoryBalances: true,
        },
        orderBy,
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      this.prisma.product.count({ where }),
    ]);

    return buildPaginatedResult(
      items.map((item) => this.attachStockInfo(item)),
      total,
      query.page,
      query.limit,
    );
  }

  async getProductById(tenantId: string, id: string) {
    const product = await this.prisma.product.findFirst({
      where: { id, tenantId, deletedAt: null },
      include: {
        category: true,
        images: {
          include: { fileAsset: true },
          orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }],
        },
        variants: true,
        inventoryBalances: true,
        qrCodes: true,
      },
    });
    if (!product) {
      throw new NotFoundException({ code: 'PRODUCT_NOT_FOUND', message: 'Product not found.' });
    }
    return product;
  }

  async getStorefrontProductBySlug(tenantId: string, slug: string) {
    const product = await this.prisma.product.findFirst({
      where: { tenantId, slug, status: ProductStatus.ACTIVE, deletedAt: null },
      include: {
        category: { select: { id: true, name: true, slug: true } },
        images: {
          include: { fileAsset: { select: { id: true, storageKey: true } } },
          orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }],
        },
        variants: { where: { isActive: true } },
        inventoryBalances: {
          select: { id: true, variantId: true, onHandQty: true, reservedQty: true, lowStockThreshold: true },
        },
        reviews: {
          where: { status: 'APPROVED' },
          include: { customer: { select: { fullName: true } } },
          orderBy: { createdAt: 'desc' },
          take: 20,
        },
      },
    });
    if (!product) {
      throw new NotFoundException({ code: 'PRODUCT_NOT_FOUND', message: 'Product not found.' });
    }
    return this.attachStockInfo(product);
  }

  private attachStockInfo<
    T extends {
      variants?: Array<{ id: string }>;
      inventoryBalances?: Array<{
        variantId: string | null;
        onHandQty: number;
        reservedQty: number;
        lowStockThreshold?: number;
      }>;
    },
  >(product: T) {
    const balances = product.inventoryBalances ?? [];
    const byVariant = new Map(
      balances
        .filter((b) => b.variantId)
        .map((b) => [b.variantId as string, Math.max(0, b.onHandQty - b.reservedQty)]),
    );
    const baseBalance = balances.find((b) => !b.variantId);
    const baseAvail = baseBalance ? Math.max(0, baseBalance.onHandQty - baseBalance.reservedQty) : 0;

    const decoratedVariants = (product.variants ?? []).map((v) => {
      const avail = byVariant.has(v.id) ? (byVariant.get(v.id) ?? 0) : baseAvail;
      return {
        ...v,
        availableStock: avail,
        isOutOfStock: avail <= 0,
      };
    });

    const availableStock =
      decoratedVariants.length > 0
        ? decoratedVariants.reduce((sum, v) => sum + v.availableStock, 0)
        : baseAvail;
    const threshold = baseBalance?.lowStockThreshold ?? 5;

    return {
      ...product,
      ...(product.variants ? { variants: decoratedVariants } : {}),
      availableStock,
      isOutOfStock: availableStock <= 0,
      isLowStock: availableStock > 0 && availableStock <= threshold,
    };
  }

  async createProduct(tenantId: string, actorId: string, dto: CreateProductDto) {
    const sku = dto.sku.trim().toUpperCase();
    const existingSku = await this.prisma.product.findUnique({
      where: { tenantId_sku: { tenantId, sku } },
    });
    if (existingSku) {
      throw new ConflictException({
        code: 'SKU_ALREADY_EXISTS',
        message: `SKU "${sku}" is already used in this store.`,
      });
    }

    if (dto.categoryId) {
      const cat = await this.prisma.category.findFirst({
        where: { id: dto.categoryId, tenantId, deletedAt: null },
      });
      if (!cat) {
        throw new NotFoundException({
          code: 'CATEGORY_NOT_FOUND',
          message: 'Category does not belong to this store.',
        });
      }
    }

    const baseSlug = slugify(dto.slug || dto.name);
    const dupSlug = await this.prisma.product.findUnique({
      where: { tenantId_slug: { tenantId, slug: baseSlug } },
    });
    const slug = dupSlug ? `${baseSlug}-${Date.now().toString().slice(-4)}` : baseSlug;

    return this.prisma.$transaction(async (tx) => {
      const product = await tx.product.create({
        data: {
          tenantId,
          categoryId: dto.categoryId ?? null,
          name: dto.name.trim(),
          slug,
          sku,
          barcode: dto.barcode?.trim(),
          description: dto.description?.trim(),
          purchasePrice: dto.purchasePrice ?? 0,
          sellingPrice: dto.sellingPrice,
          discountPrice: dto.discountPrice ?? null,
          taxRate: dto.taxRate ?? 0,
          status: dto.status ?? ProductStatus.ACTIVE,
          isFeatured: dto.isFeatured ?? false,
        },
      });

      const balance = await tx.inventoryBalance.create({
        data: {
          tenantId,
          productId: product.id,
          variantId: null,
          onHandQty: dto.initialStock ?? 0,
          reservedQty: 0,
          lowStockThreshold: dto.lowStockThreshold ?? 5,
        },
      });

      if ((dto.initialStock ?? 0) > 0) {
        await tx.stockMovement.create({
          data: {
            tenantId,
            inventoryBalanceId: balance.id,
            type: StockMovementType.STOCK_IN,
            quantityDelta: dto.initialStock,
            note: 'Initial product opening stock',
            performedById: actorId,
          },
        });
      }

      return tx.product.findUnique({
        where: { id: product.id },
        include: { category: true, inventoryBalances: true, variants: true },
      });
    });
  }

  async updateProduct(tenantId: string, id: string, dto: UpdateProductDto) {
    const existing = await this.prisma.product.findFirst({
      where: { id, tenantId, deletedAt: null },
    });
    if (!existing) {
      throw new NotFoundException({ code: 'PRODUCT_NOT_FOUND', message: 'Product not found.' });
    }

    return this.prisma.product.update({
      where: { id: existing.id },
      data: {
        ...(dto.categoryId !== undefined ? { categoryId: dto.categoryId } : {}),
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.barcode !== undefined ? { barcode: dto.barcode.trim() } : {}),
        ...(dto.description !== undefined ? { description: dto.description.trim() } : {}),
        ...(dto.purchasePrice !== undefined ? { purchasePrice: dto.purchasePrice } : {}),
        ...(dto.sellingPrice !== undefined ? { sellingPrice: dto.sellingPrice } : {}),
        ...(dto.discountPrice !== undefined ? { discountPrice: dto.discountPrice } : {}),
        ...(dto.taxRate !== undefined ? { taxRate: dto.taxRate } : {}),
        ...(dto.status !== undefined ? { status: dto.status } : {}),
        ...(dto.isFeatured !== undefined ? { isFeatured: dto.isFeatured } : {}),
      },
      include: { category: true, inventoryBalances: true, variants: true },
    });
  }

  async archiveProduct(tenantId: string, id: string) {
    const existing = await this.prisma.product.findFirst({
      where: { id, tenantId, deletedAt: null },
    });
    if (!existing) {
      throw new NotFoundException({ code: 'PRODUCT_NOT_FOUND', message: 'Product not found.' });
    }

    await this.prisma.product.update({
      where: { id: existing.id },
      data: { status: ProductStatus.ARCHIVED, deletedAt: new Date() },
    });
    return { archived: true };
  }

  async addVariant(
    tenantId: string,
    productId: string,
    actorId: string,
    dto: CreateProductVariantDto,
  ) {
    const product = await this.prisma.product.findFirst({
      where: { id: productId, tenantId, deletedAt: null },
    });
    if (!product) {
      throw new NotFoundException({ code: 'PRODUCT_NOT_FOUND', message: 'Product not found.' });
    }

    const sku = dto.sku.trim().toUpperCase();
    const dup = await this.prisma.productVariant.findUnique({
      where: { tenantId_sku: { tenantId, sku } },
    });
    if (dup) {
      throw new ConflictException({
        code: 'VARIANT_SKU_EXISTS',
        message: `Variant SKU "${sku}" already exists in this store.`,
      });
    }

    return this.prisma.$transaction(async (tx) => {
      const variant = await tx.productVariant.create({
        data: {
          tenantId,
          productId: product.id,
          sku,
          barcode: dto.barcode?.trim(),
          size: dto.size?.trim(),
          colour: dto.colour?.trim(),
          material: dto.material?.trim(),
          purchasePrice: dto.purchasePrice ?? 0,
          sellingPrice: dto.sellingPrice,
          discountPrice: dto.discountPrice ?? null,
        },
      });

      const balance = await tx.inventoryBalance.create({
        data: {
          tenantId,
          productId: product.id,
          variantId: variant.id,
          onHandQty: dto.initialStock ?? 0,
          reservedQty: 0,
          lowStockThreshold: dto.lowStockThreshold ?? 5,
        },
      });

      if ((dto.initialStock ?? 0) > 0) {
        await tx.stockMovement.create({
          data: {
            tenantId,
            inventoryBalanceId: balance.id,
            type: StockMovementType.STOCK_IN,
            quantityDelta: dto.initialStock,
            note: `Opening stock for variant ${sku}`,
            performedById: actorId,
          },
        });
      }

      return variant;
    });
  }

  async attachImage(tenantId: string, productId: string, dto: AttachProductImageDto) {
    const [product, asset] = await Promise.all([
      this.prisma.product.findFirst({ where: { id: productId, tenantId, deletedAt: null } }),
      this.prisma.fileAsset.findFirst({ where: { id: dto.fileAssetId, tenantId } }),
    ]);
    if (!product) {
      throw new NotFoundException({ code: 'PRODUCT_NOT_FOUND', message: 'Product not found.' });
    }
    if (!asset) {
      throw new NotFoundException({
        code: 'FILE_ASSET_NOT_FOUND',
        message: 'File asset does not belong to this tenant.',
      });
    }

    return this.prisma.$transaction(async (tx) => {
      if (dto.isPrimary) {
        await tx.productImage.updateMany({
          where: { tenantId, productId: product.id, isPrimary: true },
          data: { isPrimary: false },
        });
      }
      return tx.productImage.create({
        data: {
          tenantId,
          productId: product.id,
          fileAssetId: asset.id,
          altText: dto.altText?.trim(),
          isPrimary: dto.isPrimary ?? false,
        },
      });
    });
  }
}
