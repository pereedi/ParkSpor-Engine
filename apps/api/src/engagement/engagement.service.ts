import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AuthenticatedUser } from '../auth/decorators/current-user.decorator';
import { DatabaseService } from '../database/database.service';
import {
  LotStatus,
  ReviewRow,
  SavedPlaceRow,
  UserRole,
} from '../database/database.types';
import {
  CreateReviewDto,
  CreateSavedPlaceDto,
  ListReviewsQueryDto,
  UpdateReviewDto,
  UpdateSavedPlaceDto,
} from './dto/engagement.dto';

@Injectable()
export class ReviewsService {
  constructor(private readonly databaseService: DatabaseService) {}

  async listLotReviews(lotId: string, query: ListReviewsQueryDto) {
    const lotRes = await this.databaseService.query<{
      id: string;
      status: LotStatus;
    }>(
      `SELECT id, status FROM public.parking_lots WHERE id = $1 LIMIT 1`,
      [lotId],
    );
    if (lotRes.rows.length === 0 || lotRes.rows[0].status !== LotStatus.Active) {
      throw new NotFoundException(`Active parking lot '${lotId}' not found`);
    }

    const summaryRes = await this.databaseService.query<{
      avg_rating: string | null;
      review_count: number;
    }>(
      `SELECT
         ROUND(AVG(rating)::numeric, 2)::text AS avg_rating,
         COUNT(*)::int AS review_count
       FROM public.reviews
       WHERE lot_id = $1`,
      [lotId],
    );

    const reviewsRes = await this.databaseService.query<
      ReviewRow & { author_name: string | null }
    >(
      `SELECT
         r.id,
         r.lot_id,
         r.user_id,
         r.rating,
         r.comment,
         r.created_at,
         r.updated_at,
         p.display_name AS author_name
       FROM public.reviews r
       LEFT JOIN public.profiles p ON p.id = r.user_id
       WHERE r.lot_id = $1
       ORDER BY r.created_at DESC
       LIMIT $2 OFFSET $3`,
      [lotId, query.limit, query.offset],
    );

    return {
      lotId,
      ratingSummary: {
        averageRating: summaryRes.rows[0]?.avg_rating
          ? Number(summaryRes.rows[0].avg_rating)
          : null,
        reviewCount: Number(summaryRes.rows[0]?.review_count ?? 0),
      },
      items: reviewsRes.rows.map((r) => ({
        id: r.id,
        lotId: r.lot_id,
        userId: r.user_id,
        authorName: r.author_name,
        rating: Number(r.rating),
        comment: r.comment,
        createdAt: r.created_at,
        updatedAt: r.updated_at,
      })),
    };
  }

  async createReview(
    lotId: string,
    user: AuthenticatedUser,
    dto: CreateReviewDto,
  ) {
    const lotRes = await this.databaseService.query<{
      id: string;
      status: LotStatus;
    }>(
      `SELECT id, status FROM public.parking_lots WHERE id = $1 LIMIT 1`,
      [lotId],
    );
    if (lotRes.rows.length === 0 || lotRes.rows[0].status !== LotStatus.Active) {
      throw new NotFoundException(`Active parking lot '${lotId}' not found`);
    }

    const existing = await this.databaseService.query<{ id: string }>(
      `SELECT id FROM public.reviews WHERE lot_id = $1 AND user_id = $2 LIMIT 1`,
      [lotId, user.id],
    );

    if (existing.rows.length > 0) {
      throw new ConflictException(
        'You have already reviewed this parking lot. Use PATCH /reviews/:id to update your review.',
      );
    }

    try {
      const inserted = await this.databaseService.query<ReviewRow>(
        `INSERT INTO public.reviews (lot_id, user_id, rating, comment)
         VALUES ($1, $2, $3, $4)
         RETURNING id, lot_id, user_id, rating, comment, created_at, updated_at`,
        [lotId, user.id, dto.rating, dto.comment?.trim() ?? null],
      );

      const r = inserted.rows[0];
      return {
        id: r.id,
        lotId: r.lot_id,
        userId: r.user_id,
        rating: Number(r.rating),
        comment: r.comment,
        createdAt: r.created_at,
        updatedAt: r.updated_at,
      };
    } catch (err) {
      if ((err as { code?: string })?.code === '23505') {
        throw new ConflictException(
          'You have already reviewed this parking lot.',
        );
      }
      throw err;
    }
  }

  async updateReview(
    reviewId: string,
    user: AuthenticatedUser,
    dto: UpdateReviewDto,
  ) {
    if (dto.rating === undefined && dto.comment === undefined) {
      throw new BadRequestException(
        'Provide at least `rating` or `comment` to update.',
      );
    }

    const current = await this.databaseService.query<ReviewRow>(
      `SELECT * FROM public.reviews WHERE id = $1 LIMIT 1`,
      [reviewId],
    );

    if (current.rows.length === 0) {
      throw new NotFoundException(`Review '${reviewId}' not found`);
    }

    if (
      user.role !== UserRole.Admin &&
      current.rows[0].user_id !== user.id
    ) {
      throw new ForbiddenException('You can only edit your own reviews.');
    }

    const updated = await this.databaseService.query<ReviewRow>(
      `UPDATE public.reviews
       SET rating = COALESCE($2, rating),
           comment = CASE WHEN $3::boolean THEN $4 ELSE comment END,
           updated_at = now()
       WHERE id = $1
       RETURNING id, lot_id, user_id, rating, comment, created_at, updated_at`,
      [
        reviewId,
        dto.rating ?? null,
        dto.comment !== undefined,
        dto.comment?.trim() ?? null,
      ],
    );

    const r = updated.rows[0];
    return {
      id: r.id,
      lotId: r.lot_id,
      userId: r.user_id,
      rating: Number(r.rating),
      comment: r.comment,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    };
  }

  async deleteReview(reviewId: string, user: AuthenticatedUser) {
    const current = await this.databaseService.query<ReviewRow>(
      `SELECT * FROM public.reviews WHERE id = $1 LIMIT 1`,
      [reviewId],
    );

    if (current.rows.length === 0) {
      throw new NotFoundException(`Review '${reviewId}' not found`);
    }

    if (
      user.role !== UserRole.Admin &&
      current.rows[0].user_id !== user.id
    ) {
      throw new ForbiddenException('You can only delete your own reviews.');
    }

    await this.databaseService.query(
      `DELETE FROM public.reviews WHERE id = $1`,
      [reviewId],
    );

    return { deleted: true, id: reviewId };
  }
}

@Injectable()
export class SavedPlacesService {
  constructor(private readonly databaseService: DatabaseService) {}

  async listSavedPlaces(userId: string) {
    const res = await this.databaseService.query<SavedPlaceRow>(
      `SELECT
         id,
         user_id,
         label,
         ST_X(location::geometry) AS lng,
         ST_Y(location::geometry) AS lat,
         created_at
       FROM public.saved_places
       WHERE user_id = $1
       ORDER BY created_at DESC`,
      [userId],
    );

    return res.rows.map((r) => this.mapRow(r));
  }

  async getSavedPlaceById(id: string, user: AuthenticatedUser) {
    const res = await this.databaseService.query<SavedPlaceRow>(
      `SELECT
         id,
         user_id,
         label,
         ST_X(location::geometry) AS lng,
         ST_Y(location::geometry) AS lat,
         created_at
       FROM public.saved_places
       WHERE id = $1
       LIMIT 1`,
      [id],
    );

    if (res.rows.length === 0) {
      throw new NotFoundException(`Saved place '${id}' not found`);
    }

    if (user.role !== UserRole.Admin && res.rows[0].user_id !== user.id) {
      throw new ForbiddenException('You can only access your own saved places.');
    }

    return this.mapRow(res.rows[0]);
  }

  async createSavedPlace(userId: string, dto: CreateSavedPlaceDto) {
    const res = await this.databaseService.query<SavedPlaceRow>(
      `INSERT INTO public.saved_places (user_id, label, location)
       VALUES (
         $1,
         $2,
         ST_SetSRID(ST_MakePoint($3, $4), 4326)::geography
       )
       RETURNING
         id,
         user_id,
         label,
         ST_X(location::geometry) AS lng,
         ST_Y(location::geometry) AS lat,
         created_at`,
      [userId, dto.label.trim(), dto.lng, dto.lat], // PostGIS (longitude, latitude)
    );

    return this.mapRow(res.rows[0]);
  }

  async updateSavedPlace(
    id: string,
    user: AuthenticatedUser,
    dto: UpdateSavedPlaceDto,
  ) {
    if (
      (dto.lat !== undefined && dto.lng === undefined) ||
      (dto.lng !== undefined && dto.lat === undefined)
    ) {
      throw new BadRequestException(
        'Provide both `lat` and `lng` together when updating saved place coordinates.',
      );
    }

    if (dto.label === undefined && dto.lat === undefined) {
      throw new BadRequestException(
        'Provide `label` and/or `lat` + `lng` to update.',
      );
    }

    await this.getSavedPlaceById(id, user);

    const res = await this.databaseService.query<SavedPlaceRow>(
      `UPDATE public.saved_places
       SET label = COALESCE($2, label),
           location = CASE
             WHEN $3::double precision IS NOT NULL AND $4::double precision IS NOT NULL
             THEN ST_SetSRID(ST_MakePoint($3, $4), 4326)::geography
             ELSE location
           END
       WHERE id = $1
       RETURNING
         id,
         user_id,
         label,
         ST_X(location::geometry) AS lng,
         ST_Y(location::geometry) AS lat,
         created_at`,
      [id, dto.label?.trim() ?? null, dto.lng ?? null, dto.lat ?? null],
    );

    return this.mapRow(res.rows[0]);
  }

  async deleteSavedPlace(id: string, user: AuthenticatedUser) {
    await this.getSavedPlaceById(id, user);
    await this.databaseService.query(
      `DELETE FROM public.saved_places WHERE id = $1`,
      [id],
    );
    return { deleted: true, id };
  }

  private mapRow(row: SavedPlaceRow) {
    return {
      id: row.id,
      userId: row.user_id,
      label: row.label,
      location: {
        lat: Number(row.lat),
        lng: Number(row.lng),
      },
      createdAt: row.created_at,
    };
  }
}
