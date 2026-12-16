import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreateCategoryDto } from './dto/create-category.dto.js';
import { UpdateCategoryDto } from './dto/update-category.dto.js';

@Injectable()
export class CategoriesService {
  constructor(private readonly prisma: PrismaService) {}
  private async toArray<T>(query: unknown): Promise<T[]> {
    return await (query as Promise<T[]>);
  }
  private generateSlug(name: string): string {
    return name
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
  }

  async findAll() {
    return this.toArray(
      this.prisma.orm.public.Category.select(
        'id',
        'name',
        'slug',
        'description',
        'color',
        'isActive',
        'createdAt',
        'updatedAt',
      )
        .where((f) => f.deletedAt.isNull())
        .orderBy((f) => f.name.asc())
        .all(),
    );
  }

  async findOne(id: string) {
    const category = await this.prisma.orm.public.Category.select(
      'id',
      'name',
      'slug',
      'description',
      'color',
      'isActive',
      'createdAt',
      'updatedAt',
    )
      .where({ id })
      .where((f) => f.deletedAt.isNull())
      .first();

    if (!category) {
      throw new NotFoundException('La categoría solicitada no existe.');
    }

    return category;
  }

  async create(dto: CreateCategoryDto) {
    const name = dto.name.trim();
    const slug = this.generateSlug(name);

    if (!slug) {
      throw new ConflictException(
        'El nombre no permite generar un slug válido.',
      );
    }

    const existing = await this.prisma.orm.public.Category.select('id')
      .where({ name })
      .first();

    if (existing) {
      throw new ConflictException('Ya existe una categoría con ese nombre.');
    }

    const existingSlug = await this.prisma.orm.public.Category.select('id')
      .where({ slug })
      .first();

    if (existingSlug) {
      throw new ConflictException('Ya existe una categoría con ese slug.');
    }

    return this.prisma.orm.public.Category.create({
      name,
      slug,
      description: dto.description?.trim() || null,
      color: dto.color ?? '#3B82F6',
    });
  }

  async update(id: string, dto: UpdateCategoryDto) {
    await this.findOne(id);

    const name = dto.name?.trim();

    if (name !== undefined && !name) {
      throw new ConflictException(
        'El nombre de la categoría no puede estar vacío.',
      );
    }

    const slug = name !== undefined ? this.generateSlug(name) : undefined;

    if (slug !== undefined && !slug) {
      throw new ConflictException(
        'El nombre no permite generar un slug válido.',
      );
    }

    if (name !== undefined) {
      const existingName = await this.prisma.orm.public.Category.select('id')
        .where({ name })
        .where((f) => f.id.neq(id))
        .first();

      if (existingName) {
        throw new ConflictException('Ya existe una categoría con ese nombre.');
      }

      const existingSlug = await this.prisma.orm.public.Category.select('id')
        .where({ slug })
        .where((f) => f.id.neq(id))
        .first();

      if (existingSlug) {
        throw new ConflictException('Ya existe una categoría con ese slug.');
      }
    }

    return this.prisma.orm.public.Category.where({ id }).update({
      ...(name !== undefined ? { name, slug } : {}),
      ...(dto.description !== undefined
        ? { description: dto.description.trim() || null }
        : {}),
      ...(dto.color !== undefined ? { color: dto.color } : {}),
    });
  }

  async remove(id: string, userId: string) {
    await this.findOne(id);

    const tickets = await this.prisma.orm.public.Ticket.select('id')
      .where({ categoryId: id })
      .first();

    if (tickets) {
      throw new ConflictException(
        'No se puede eliminar una categoría que tiene tickets asociados.',
      );
    }

    return this.prisma.orm.public.Category.where({ id }).update({
      isActive: false,
      deletedAt: new Date(),
      deletedById: userId,
    });
  }
}
