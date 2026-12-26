// How many people came to the site, day by day: where from, and what they did. Reads only.
//   HK_ADMIN_PASSWORD=… node scripts/visits.mjs [from YYYY-MM-DD, default: 6 days ago] [to]
import { day } from '../public/js/orders-excel.js';
import { visitLines } from './report-core.mjs';
import { connect } from './report-io.mjs';

const [from = day(new Date(Date.now() - 6 * 864e5).toISOString()), to = day(new Date().toISOString())] = process.argv.slice(2);
const { days, since } = await (await connect()).visits(from, to);
console.log(since ? `العد بدأ: ${since}` : 'ما انعدّ أحد للحين');
console.log(visitLines(days).join('\n') || `ما فيه زيارات من ${from} إلى ${to}`);
