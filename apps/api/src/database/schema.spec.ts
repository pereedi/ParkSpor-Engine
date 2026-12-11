import { readFileSync } from 'fs';
import { resolve } from 'path';

describe('Stage 2: PostGIS Migrations, RLS Policies & Seed Script', () => {
  const repoRoot = resolve(__dirname, '../../../../');
  const coreSchemaSql = readFileSync(
    resolve(
      repoRoot,
      'supabase/migrations/20261202000100_enable_postgis_and_core_schema.sql',
    ),
    'utf8',
  );
  const rlsSql = readFileSync(
    resolve(
      repoRoot,
      'supabase/migrations/20261202000200_rls_policies_and_realtime.sql',
    ),
    'utf8',
  );
  const seedSql = readFileSync(resolve(repoRoot, 'supabase/seed.sql'), 'utf8');

  const requiredTables = [
    'profiles',
    'identities',
    'parking_lots',
    'lot_levels',
    'lot_prices',
    'app_settings',
    'bookings',
    'payments',
    'reviews',
    'availability_reports',
    'coverage_requests',
    'saved_places',
  ];

  it('enables postgis extension and creates all 12 required tables', () => {
    expect(coreSchemaSql).toMatch(/CREATE EXTENSION IF NOT EXISTS postgis;/i);

    for (const table of requiredTables) {
      expect(coreSchemaSql).toMatch(
        new RegExp(`CREATE TABLE IF NOT EXISTS public\\.${table}\\b`, 'i'),
      );
    }
  });

  it('defines geography(Point, 4326), geography(Polygon, 4326), and GiST indexes', () => {
    expect(coreSchemaSql).toMatch(/entrance\s+geography\(Point,\s*4326\)\s+NOT NULL/i);
    expect(coreSchemaSql).toMatch(/area\s+geography\(Polygon,\s*4326\)/i);
    expect(coreSchemaSql).toMatch(/location\s+geography\(Point,\s*4326\)\s+NOT NULL/i);

    expect(coreSchemaSql).toMatch(
      /CREATE INDEX IF NOT EXISTS idx_parking_lots_entrance_gist\s+ON public\.parking_lots USING GIST\s*\(entrance\)/i,
    );
    expect(coreSchemaSql).toMatch(
      /CREATE INDEX IF NOT EXISTS idx_parking_lots_area_gist\s+ON public\.parking_lots USING GIST\s*\(area\)/i,
    );
    expect(coreSchemaSql).toMatch(
      /CREATE INDEX IF NOT EXISTS idx_saved_places_location_gist\s+ON public\.saved_places USING GIST\s*\(location\)/i,
    );
  });

  it('enforces key uniqueness and domain check constraints', () => {
    expect(coreSchemaSql).toMatch(/UNIQUE\s*\(provider,\s*provider_user_id\)/i);
    expect(coreSchemaSql).toMatch(/provider_reference\s+text\s+NOT NULL\s+UNIQUE/i);
    expect(coreSchemaSql).toMatch(/UNIQUE\s*\(lot_id,\s*user_id\)/i);
    expect(coreSchemaSql).toMatch(/rating\s+smallint\s+NOT NULL\s+CHECK\s*\(rating BETWEEN 1 AND 5\)/i);
    expect(coreSchemaSql).toMatch(/VALUES\s*\('espees_per_ngn'/i);
  });

  it('enables Row-Level Security across all 12 tables and adds lot_levels to Realtime', () => {
    for (const table of requiredTables) {
      expect(rlsSql).toMatch(
        new RegExp(`ALTER TABLE public\\.${table} ENABLE ROW LEVEL SECURITY;`, 'i'),
      );
    }

    expect(rlsSql).toMatch(/ALTER PUBLICATION supabase_realtime ADD TABLE public\.lot_levels;/i);
    expect(rlsSql).toMatch(/status = 'active'/i);
    expect(rlsSql).toMatch(/owner_id = auth\.uid\(\)/i);
    expect(rlsSql).toMatch(/user_id = auth\.uid\(\)/i);
    expect(rlsSql).toMatch(/public\.is_admin\(\)/i);
  });

  it('seeds 15 parking lots across Lagos and Ogun State with strict (longitude, latitude) order', () => {
    const lotIdMatches = seedSql.match(/10000000-0000-4000-8000-0000000000(0[1-9]|1[0-5])/g) ?? [];
    const uniqueLotIds = new Set(lotIdMatches);
    expect(uniqueLotIds.size).toBe(15);

    expect(seedSql).toContain("'Lagos'");
    expect(seedSql).toContain("'Ogun'");

    // Every ST_MakePoint(lng, lat) in Lagos & Ogun State must have lng ~ [3.1, 4.0] and lat ~ [6.4, 7.2]
    const pointRegex = /ST_MakePoint\(\s*([0-9.]+)\s*,\s*([0-9.]+)\s*\)/g;
    const points: Array<{ lng: number; lat: number }> = [];
    let match: RegExpExecArray | null;
    while ((match = pointRegex.exec(seedSql)) !== null) {
      points.push({ lng: Number(match[1]), lat: Number(match[2]) });
    }

    expect(points.length).toBeGreaterThanOrEqual(15);
    for (const pt of points) {
      expect(pt.lng).toBeGreaterThanOrEqual(3.0);
      expect(pt.lng).toBeLessThanOrEqual(4.2);
      expect(pt.lat).toBeGreaterThanOrEqual(6.3);
      expect(pt.lat).toBeLessThanOrEqual(7.3);
    }

    // Verify multi-level garages are seeded in lot_levels
    expect(seedSql).toContain('Level 1 (Ground)');
    expect(seedSql).toContain('Level 2 (Express Deck)');
    expect(seedSql).toContain('Level 3 (Rooftop)');
  });
});
