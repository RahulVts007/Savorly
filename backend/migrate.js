import {readFile} from 'node:fs/promises';
import {pool} from './config/db.js';
try { await pool.query(await readFile(new URL('./config/schema.sql', import.meta.url),'utf8')); console.log('Migration complete'); } finally { await pool.end(); }
