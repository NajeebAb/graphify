// Orders the owner has not been told about yet: prints each with all its details and saves the picture of its design.
//   HK_ADMIN_PASSWORD=… node scripts/new-orders.mjs <out-dir>          look only
//   HK_ADMIN_PASSWORD=… node scripts/new-orders.mjs --told HK-… HK-…   after the owner was told: do not mention these again
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { wanted } from '../public/js/orders-excel.js';
import { orderFacts } from './report-core.mjs';
import { connect } from './report-io.mjs';

const [first, ...ids] = process.argv.slice(2);
if (!first || (first === '--told' && !ids.length)) { console.error('usage: new-orders.mjs <out-dir> | --told <order id> …'); process.exit(2); }
const site = await connect();
if (first === '--told') { for (const id of ids) { await site.told(id); console.log('told', id); } } else {
  const fresh = (await site.orders()).filter((o) => !o.toldAt).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  console.log(`NEW ${fresh.length}`); mkdirSync(first, { recursive: true });
  for (const o of fresh) {
    const [, ext, data] = (o.hasSnapshot && (await site.order(o.id)).snapshot.match(/^data:image\/(\w+);base64,(.+)$/)) || [], pic = data && join(first, `${o.id}.${ext === 'jpeg' ? 'jpg' : ext}`);
    if (pic) writeFileSync(pic, Buffer.from(data, 'base64'));
    console.log([`\n${o.id}`, `الاسم: ${o.name}`, `المطلوب: ${wanted(o)}`, ...orderFacts(o).map(([k, v]) => `${k}: ${v}`), `الصورة: ${pic || '-'}`].join('\n'));
  }
}
