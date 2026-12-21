// Every night (2:10 in Jeddah): a full copy of the company's records, kept for 60 days.
import { backup } from '../lib/team-store.mjs';

export default async () => { console.log('backup records:', await backup()); };
export const config = { schedule: '10 23 * * *' };
