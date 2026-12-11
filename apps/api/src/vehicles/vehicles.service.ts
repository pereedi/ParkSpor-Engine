import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AuthenticatedUser } from '../auth/decorators/current-user.decorator';
import { DatabaseService } from '../database/database.service';
import { UserRole, VehicleRow } from '../database/database.types';
import { CreateVehicleDto, UpdateVehicleDto } from './dto/vehicles.dto';

@Injectable()
export class VehiclesService {
  constructor(private readonly databaseService: DatabaseService) {}

  async listVehicles(userId: string) {
    const res = await this.databaseService.query<VehicleRow>(
      `SELECT id, user_id, nickname, plate_number, vehicle_type, is_default, created_at, updated_at
       FROM public.vehicles
       WHERE user_id = $1
       ORDER BY is_default DESC, created_at DESC`,
      [userId],
    );
    return res.rows.map((r) => this.mapRow(r));
  }

  async createVehicle(userId: string, dto: CreateVehicleDto) {
    return this.databaseService.withTransaction(async (client) => {
      const countRes = await client.query<{ count: number }>(
        `SELECT COUNT(*)::int AS count FROM public.vehicles WHERE user_id = $1`,
        [userId],
      );
      const shouldBeDefault =
        dto.isDefault === true || Number(countRes.rows[0]?.count ?? 0) === 0;

      if (shouldBeDefault) {
        await client.query(
          `UPDATE public.vehicles SET is_default = false, updated_at = now() WHERE user_id = $1`,
          [userId],
        );
      }

      const inserted = await client.query<VehicleRow>(
        `INSERT INTO public.vehicles (user_id, nickname, plate_number, vehicle_type, is_default)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING id, user_id, nickname, plate_number, vehicle_type, is_default, created_at, updated_at`,
        [
          userId,
          dto.nickname.trim(),
          dto.plateNumber.trim().toUpperCase(),
          dto.vehicleType,
          shouldBeDefault,
        ],
      );

      return this.mapRow(inserted.rows[0]);
    });
  }

  async updateVehicle(
    id: string,
    user: AuthenticatedUser,
    dto: UpdateVehicleDto,
  ) {
    return this.databaseService.withTransaction(async (client) => {
      const existing = await client.query<VehicleRow>(
        `SELECT * FROM public.vehicles WHERE id = $1 FOR UPDATE`,
        [id],
      );
      if (existing.rows.length === 0) {
        throw new NotFoundException(`Vehicle '${id}' not found`);
      }
      const row = existing.rows[0];
      if (user.role !== UserRole.Admin && row.user_id !== user.id) {
        throw new ForbiddenException('You can only update your own vehicles.');
      }

      if (dto.isDefault === true) {
        await client.query(
          `UPDATE public.vehicles SET is_default = false, updated_at = now() WHERE user_id = $1 AND id <> $2`,
          [row.user_id, id],
        );
      }

      const updated = await client.query<VehicleRow>(
        `UPDATE public.vehicles
         SET nickname = COALESCE($2, nickname),
             plate_number = COALESCE($3, plate_number),
             vehicle_type = COALESCE($4, vehicle_type),
             is_default = COALESCE($5, is_default),
             updated_at = now()
         WHERE id = $1
         RETURNING id, user_id, nickname, plate_number, vehicle_type, is_default, created_at, updated_at`,
        [
          id,
          dto.nickname ?? null,
          dto.plateNumber ?? null,
          dto.vehicleType ?? null,
          dto.isDefault ?? null,
        ],
      );

      return this.mapRow(updated.rows[0]);
    });
  }

  async deleteVehicle(id: string, user: AuthenticatedUser) {
    const existing = await this.databaseService.query<VehicleRow>(
      `SELECT id, user_id FROM public.vehicles WHERE id = $1 LIMIT 1`,
      [id],
    );
    if (existing.rows.length === 0) {
      throw new NotFoundException(`Vehicle '${id}' not found`);
    }
    if (user.role !== UserRole.Admin && existing.rows[0].user_id !== user.id) {
      throw new ForbiddenException('You can only delete your own vehicles.');
    }

    await this.databaseService.query(
      `DELETE FROM public.vehicles WHERE id = $1`,
      [id],
    );
    return { deleted: true, id };
  }

  private mapRow(row: VehicleRow) {
    return {
      id: row.id,
      userId: row.user_id,
      nickname: row.nickname,
      plateNumber: row.plate_number,
      vehicleType: row.vehicle_type,
      isDefault: Boolean(row.is_default),
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }
}
