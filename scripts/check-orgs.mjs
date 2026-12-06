import { hub, loadText, pool } from './lib.mjs';

const orgs = (await loadText('config/orgs.txt'))
  .split('\n')
  .map((line) => line.replace(/#.*/, '').trim())
  .filter(Boolean);

const rows = await pool(orgs, 6, async (org) => {
  try {
    const [models, datasets] = await Promise.all([
      hub(`/models?author=${encodeURIComponent(org)}&limit=1`),
      hub(`/datasets?author=${encodeURIComponent(org)}&limit=1`),
    ]);
    return { org, models: models.length, datasets: datasets.length };
  } catch (err) {
    return { org, error: err.message };
  }
});

for (const row of rows.filter((r) => r.error)) console.log(`ERROR   ${row.org}: ${row.error}`);
const empty = rows.filter((r) => !r.error && !r.models && !r.datasets);
console.log(`${orgs.length} orgs checked, ${empty.length} with no models or datasets:`);
console.log(empty.map((r) => r.org).join('\n'));
