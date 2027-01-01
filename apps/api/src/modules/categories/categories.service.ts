import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { slugify } from '../../common/utils/crypto.util';
import { CreateCategoryDto, UpdateCategoryDto } from './dto/categories.dto';

@Injectable()
export class CategoriesService {
  constructor(private readonly prisma: PrismaService) {}

  async list(tenantId: string, onlyActive = false) {
    return this.prisma.category.findMany({
      where: {
        tenantId,
        deletedAt: null,
        ...(onlyActive ? { isActive: true } : {}),
      },
      include: {
        _count: { select: { products: { where: { deletedAt: null } } } },
      },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    });
  }

  async create(tenantId: string, dto: CreateCategoryDto) {
    const slug = slugify(dto.slug || dto.name);
    const dup = await this.prisma.category.findUnique({
      where: { tenantId_slug: { tenantId, slug } },
    });
    if (dup && !dup.deletedAt) {
      throw new ConflictException({
        code: 'CATEGORY_SLUG_EXISTS',
        message: `Category slug "${slug}" already exists in this store.`,
      });
    }

    if (dto.parentId) {
      const parent = await this.prisma.category.findFirst({
        where: { id: dto.parentId, tenantId, deletedAt: null },
      });
      if (!parent) {
        throw new NotFoundException({
          code: 'PARENT_CATEGORY_NOT_FOUND',
          message: 'Parent category not found in this tenant.',
        });
      }
    }

    return this.prisma.category.create({
      data: {
        tenantId,
        parentId: dto.parentId ?? null,
        name: dto.name.trim(),
        slug: dup ? `${slug}-${Date.now().toString().slice(-4)}` : slug,
        description: dto.description?.trim(),
        imageAssetId: dto.imageAssetId ?? null,
        isActive: dto.isActive ?? true,
        sortOrder: dto.sortOrder ?? 0,
      },
    });
  }

  async update(tenantId: string, id: string, dto: UpdateCategoryDto) {
    const existing = await this.prisma.category.findFirst({
      where: { id, tenantId, deletedAt: null },
    });
    if (!existing) {
      throw new NotFoundException({
        code: 'CATEGORY_NOT_FOUND',
        message: 'Category not found in this tenant.',
      });
    }

    return this.prisma.category.update({
      where: { id: existing.id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.parentId !== undefined ? { parentId: dto.parentId } : {}),
        ...(dto.description !== undefined ? { description: dto.description.trim() } : {}),
        ...(dto.imageAssetId !== undefined ? { imageAssetId: dto.imageAssetId } : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
        ...(dto.sortOrder !== undefined ? { sortOrder: dto.sortOrder } : {}),
      },
    });
  }

  async remove(tenantId: string, id: string) {
    const existing = await this.prisma.category.findFirst({
      where: { id, tenantId, deletedAt: null },
    });
    if (!existing) {
      throw new NotFoundException({
        code: 'CATEGORY_NOT_FOUND',
        message: 'Category not found in this tenant.',
      });
    }

    await this.prisma.category.update({
      where: { id: existing.id },
      data: { isActive: false, deletedAt: new Date() },
    });
    return { deleted: true };
  }
}
