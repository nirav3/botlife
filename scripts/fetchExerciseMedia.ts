/**
 * One-time (manual) import of exercise demo GIFs/still images into the
 * ExerciseMedia table (see prisma/schema.prisma), sourced from the public
 * hasaneyldrm/exercises-dataset (~1,300 exercises, MIT structure / media
 * © Gym visual — https://gymvisual.com/, kept as the `attribution` field).
 *
 * Not wired into server.ts boot — this is a one-off, multi-minute, ~300MB
 * network + DB write, not cheap reference-data seeding like
 * exerciseCatalogSeed.service.ts. Run it once per environment (dev DB now,
 * and again against the Render Postgres DB via DATABASE_URL when shipping).
 *
 * Usage:
 *   npx ts-node scripts/fetchExerciseMedia.ts [--force]
 *
 * --force re-downloads and overwrites rows that already exist; by default
 * existing rows (matched by exerciseName) are left alone, so a partial or
 * repeated run is safe.
 */

import 'dotenv/config';
import { execFileSync } from 'child_process';
import { mkdtempSync, readFileSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import path from 'path';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const REPO_URL = 'https://github.com/hasaneyldrm/exercises-dataset';

interface DatasetRecord {
  id: string;
  name: string;
  media_id: string;
  image: string; // e.g. "images/0001-2gPfomN.jpg"
  gif_url: string; // e.g. "videos/0001-2gPfomN.gif"
  attribution: string;
}

function normalize(name: string): string {
  return name.trim().toLowerCase();
}

async function main(): Promise<void> {
  const force = process.argv.includes('--force');
  const tmp = mkdtempSync(path.join(tmpdir(), 'exercises-dataset-'));

  try {
    console.log('↓ Cloning hasaneyldrm/exercises-dataset (~140MB, one time)…');
    execFileSync('git', ['clone', '--depth', '1', REPO_URL, tmp], { stdio: 'inherit' });

    const records: DatasetRecord[] = JSON.parse(
      readFileSync(path.join(tmp, 'data', 'exercises.json'), 'utf-8')
    );
    console.log(`Parsed ${records.length} records. Importing…`);

    let imported = 0;
    let skipped = 0;
    let failed = 0;

    for (const [i, record] of records.entries()) {
      const exerciseName = normalize(record.name);
      try {
        if (!force) {
          const existing = await prisma.exerciseMedia.findUnique({ where: { exerciseName } });
          if (existing) {
            skipped++;
            continue;
          }
        }

        const imageData = readFileSync(path.join(tmp, record.image));
        const gifData = readFileSync(path.join(tmp, record.gif_url));

        await prisma.exerciseMedia.upsert({
          where: { exerciseName },
          update: {
            sourceId: `${record.id}-${record.media_id}`,
            imageData,
            imageMime: 'image/jpeg',
            gifData,
            gifMime: 'image/gif',
            attribution: record.attribution,
          },
          create: {
            exerciseName,
            sourceId: `${record.id}-${record.media_id}`,
            imageData,
            imageMime: 'image/jpeg',
            gifData,
            gifMime: 'image/gif',
            attribution: record.attribution,
          },
        });
        imported++;
      } catch (err) {
        failed++;
        console.warn(`  ✗ ${record.name}: ${(err as Error).message}`);
      }

      if ((i + 1) % 100 === 0) {
        console.log(`  ${i + 1}/${records.length} processed (${imported} imported, ${skipped} skipped, ${failed} failed)`);
      }
    }

    console.log(`✓ Done. ${imported} imported, ${skipped} skipped (already present), ${failed} failed.`);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
