import { activeQuerySchema } from '../../services/catalog-actives.js'
import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { getProducts } from '../../services/catalog.service.js'
import { ApiError } from '../../lib/errors.js'

const querySchema = z.object({
  active: activeQuerySchema,
  category: z.string().regex(/^[a-z0-9-]{1,64}$/).optional(),
  brand: z
    .union([z.string(), z.array(z.string())])
    .optional()
    .transform((v) => (Array.isArray(v) ? v : v ? [v] : undefined)),
  line: z
    .union([z.string(), z.array(z.string())])
    .optional()
    .transform((v) => (Array.isArray(v) ? v : v ? [v] : undefined)),
  need: z
    .union([z.string(), z.array(z.string())])
    .optional()
    .transform((v) => (Array.isArray(v) ? v : v ? [v] : undefined)),
  skin: z
    .union([z.string(), z.array(z.string())])
    .optional()
    .transform((v) => (Array.isArray(v) ? v : v ? [v] : undefined)),
  minPrice: z.coerce.number().int().min(0).max(100_000_000).optional(),
  maxPrice: z.coerce.number().int().min(0).max(100_000_000).optional(),
  q: z.string().trim().min(2).max(64).optional(),
  sort: z.enum(['price_asc', 'price_desc', 'newest', 'popular']).optional().default('newest'),
  pro: z.enum(['1']).optional(),
  limit: z.coerce.number().int().min(1).max(60).optional().default(24),
  offset: z.coerce.number().int().min(0).max(5000).optional().default(0),
})

export default async function listRoute(app: FastifyInstance) {
  app.get(
    '/',
    {
      schema: {
        response: {
          200: { $ref: 'ps.productList#' },
          400: { $ref: 'ps.error#' },
          429: { $ref: 'ps.error#' },
          500: { $ref: 'ps.error#' },
        },
      },
      preHandler: app.authenticateOptional,
    },
    async (request, reply) => {
      const parsed = querySchema.safeParse(request.query)
      if (!parsed.success) {
        const field = parsed.error.issues[0]?.path[0]
        throw new ApiError(400, 'VALIDATION_ERROR', 'Ошибка валидации', { field })
      }

      const q = parsed.data

      // Validate price range
      if (q.minPrice !== undefined && q.maxPrice !== undefined && q.minPrice > q.maxPrice) {
        throw new ApiError(400, 'VALIDATION_ERROR', 'Ошибка валидации', { field: 'maxPrice' })
      }

      // Validate concern values
      if (q.need) {
        const validNeeds = [
          'hydration',
          'firming',
          'regeneration',
          'radiance',
          'pigmentation',
          'sebum_control',
          'cleansing',
          'hygiene',
          'sensitivity',
          'barrier',
          'daily_care',
          'express_care',
          'intensive_care',
          'nourishing',
          'anti_age',
          'acne',
          'redness',
          'sun_protection',
          'eye_area',
          'post_procedure',
          'oxidative_stress',
        ]
        for (const need of q.need) {
          if (!validNeeds.includes(need)) {
            throw new ApiError(400, 'VALIDATION_ERROR', 'Неизвестное значение need', {
              field: 'need',
            })
          }
        }
      }

      // Validate skin type values
      if (q.skin) {
        const validSkins = ['normal', 'dry', 'oily', 'combination', 'sensitive', 'mature']
        for (const skin of q.skin) {
          if (!validSkins.includes(skin)) {
            throw new ApiError(400, 'VALIDATION_ERROR', 'Неизвестное значение skin', {
              field: 'skin',
            })
          }
        }
      }

      // Validate sort value (already done by zod, but for clarity)
      if (
        q.sort &&
        !['price_asc', 'price_desc', 'newest', 'popular'].includes(q.sort)
      ) {
        throw new ApiError(400, 'VALIDATION_ERROR', 'Неизвестное значение sort', {
          field: 'sort',
        })
      }

      // Set cache header
      // Состав и цены зависят от того, кто смотрит — в общий кэш нельзя.
      reply.header('Cache-Control', 'private, max-age=60')

      const viewer = request.user ? { role: request.user.role, proStatus: request.user.proStatus } : null

      const result = await getProducts(app.prisma, {
        q: q.q,
        category: q.category,
        brand: q.brand,
        line: q.line,
        need: q.need,
        skin: q.skin,
        active: q.active,
        minPrice: q.minPrice,
        maxPrice: q.maxPrice,
        sort: q.sort,
        pro: q.pro === '1',
        limit: q.limit,
        offset: q.offset,
      }, viewer)

      return result
    }
  )
}
