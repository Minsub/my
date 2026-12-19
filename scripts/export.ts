import { config } from "dotenv";
config({ path: ".env.local", quiet: true });
import { mkdir, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { query, getPool } from "../src/server/db";
import { actorForUser } from "../src/server/security";
import { snapshot } from "../src/server/service";
import { listLuxury } from "../src/server/luxury";
async function main() {
  const [user] = await query('SELECT id FROM "user" WHERE lower(email)=$1', [
    process.env.OWNER_EMAIL?.toLowerCase(),
  ]);
  if (!user) throw Error("Owner account not found");
  const actor = await actorForUser(user.id, "web");
  const data = await snapshot(actor);
  const luxury = await listLuxury(actor);
  const luxuryPhotos = await query(
    "SELECT p.item_id,encode(p.content,'base64') image_base64,p.content_hash,p.updated_at FROM luxury_item_photos p JOIN luxury_items i ON i.id=p.item_id WHERE i.household_id=$1",
    [data.household.id],
  );
  const photos = await query(
    "SELECT p.wine_id,encode(p.content,'base64') image_base64,p.content_hash,p.updated_at FROM wine_photos p JOIN wines w ON w.id=p.wine_id WHERE w.household_id=$1",
    [data.household.id],
  );
  const brandPhotos = await query(
    "SELECT p.brand_id,encode(p.content,'base64') image_base64,p.content_hash,p.updated_at FROM coffee_brand_photos p JOIN coffee_brands b ON b.id=p.brand_id WHERE b.household_id=$1",
    [data.household.id],
  );
  const path =
    process.argv[2] ??
    `backups/collection-${new Date().toISOString().replaceAll(":", "-")}.json`;
  await mkdir(dirname(path), { recursive: true });
  await writeFile(
    path,
    JSON.stringify(
      {
        format: "daily-cellar-domain-v1",
        exported_at: new Date().toISOString(),
        data,
        photos,
        brand_photos: brandPhotos,
        luxury,
        luxury_photos: luxuryPhotos,
      },
      null,
      2,
    ),
    { mode: 0o600, flag: "wx" },
  );
  console.log(
    `Domain export saved: ${path}. Auth and OAuth secrets are excluded. Use pg_dump for full disaster recovery.`,
  );
  await getPool().end();
}
main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
