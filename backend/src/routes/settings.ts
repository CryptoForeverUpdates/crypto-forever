/**
 * routes/settings.ts
 *
 * Website announcements & content/display settings backed by SQLite.
 *   - GET /api/settings         — Public read-only endpoint for frontend display config
 *   - PATCH /api/admin/settings — Admin-only update (requireAuth + requireAdmin)
 */
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { getDb, seedSiteSettingsIfEmpty } from '../db/schema.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { requireAdmin } from '../middleware/requireAdmin.js';

export interface SiteSettings {
  marketPageSize: 25 | 50 | 100;
  marketShowGainersLosers: boolean;
  marketShowSparklines: boolean;
  heroTitle: string;
  heroSubtitle: string;
  announcementText: string;
  updatedAt: string | null;
}

const DEFAULTS: SiteSettings = {
  marketPageSize: 25,
  marketShowGainersLosers: true,
  marketShowSparklines: true,
  heroTitle: 'Discover Crypto Intelligence with Agent ID',
  heroSubtitle:
    'Track public cryptocurrency markets, follow curated Events & News, and verify your on-chain BNB Chain Agent ID without fees or payments.',
  announcementText: '',
  updatedAt: null,
};

const UpdateSettingsSchema = z.object({
  marketPageSize: z.union([z.literal(25), z.literal(50), z.literal(100)]).optional(),
  marketShowGainersLosers: z.boolean().optional(),
  marketShowSparklines: z.boolean().optional(),
  heroTitle: z.string().trim().min(1).max(120).optional(),
  heroSubtitle: z.string().trim().min(1).max(280).optional(),
  announcementText: z.string().trim().max(240).optional(),
});

interface SettingRow {
  key: string;
  value: string;
  updated_at: string;
}

function readSettingsFromDb(): SiteSettings {
  const db = getDb();
  seedSiteSettingsIfEmpty(db);
  const rows = db
    .prepare('SELECT key, value, updated_at FROM site_settings')
    .all() as unknown as SettingRow[];

  const map = new Map<string, string>();
  let latestUpdated: string | null = null;
  for (const row of rows) {
    map.set(row.key, row.value);
    if (!latestUpdated || row.updated_at > latestUpdated) {
      latestUpdated = row.updated_at;
    }
  }

  const rawPageSize = Number(map.get('market_page_size'));
  const marketPageSize: 25 | 50 | 100 =
    rawPageSize === 25 || rawPageSize === 50 || rawPageSize === 100
      ? rawPageSize
      : DEFAULTS.marketPageSize;

  return {
    marketPageSize,
    marketShowGainersLosers: map.get('market_show_gainers_losers') !== 'false',
    marketShowSparklines: map.get('market_show_sparklines') !== 'false',
    heroTitle: map.get('hero_title') || DEFAULTS.heroTitle,
    heroSubtitle: map.get('hero_subtitle') || DEFAULTS.heroSubtitle,
    announcementText: map.get('announcement_text') ?? DEFAULTS.announcementText,
    updatedAt: latestUpdated,
  };
}

export async function settingsRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/settings', async (_request: FastifyRequest, reply: FastifyReply) => {
    const settings = readSettingsFromDb();
    return reply.send({ settings });
  });

  app.patch(
    '/api/admin/settings',
    { preHandler: [requireAuth, requireAdmin] },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const parsed = UpdateSettingsSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: 'Invalid settings payload.',
          details: parsed.error.flatten().fieldErrors,
        });
      }

      const data = parsed.data;
      const db = getDb();
      const now = new Date().toISOString();
      const upsert = db.prepare(`
        INSERT INTO site_settings (key, value, updated_at)
        VALUES (?, ?, ?)
        ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
      `);

      if (data.marketPageSize !== undefined) {
        upsert.run('market_page_size', String(data.marketPageSize), now);
      }
      if (data.marketShowGainersLosers !== undefined) {
        upsert.run('market_show_gainers_losers', String(data.marketShowGainersLosers), now);
      }
      if (data.marketShowSparklines !== undefined) {
        upsert.run('market_show_sparklines', String(data.marketShowSparklines), now);
      }
      if (data.heroTitle !== undefined) {
        upsert.run('hero_title', data.heroTitle.replace(/\0/g, ''), now);
      }
      if (data.heroSubtitle !== undefined) {
        upsert.run('hero_subtitle', data.heroSubtitle.replace(/\0/g, ''), now);
      }
      if (data.announcementText !== undefined) {
        upsert.run('announcement_text', data.announcementText.replace(/\0/g, ''), now);
      }

      const settings = readSettingsFromDb();
      return reply.send({ settings });
    },
  );
}
