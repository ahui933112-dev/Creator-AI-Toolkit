// Usage: npm run make-admin -- user@example.com   (the user must have registered first)
import 'dotenv/config';
import { createClient } from '@supabase/supabase-js';

const email = process.argv[2];
if (!email || !email.includes('@')) {
  console.error('Usage: npm run make-admin -- user@example.com');
  process.exit(1);
}
const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY } = process.env;
if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  console.error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set (see .env.example).');
  process.exit(1);
}
const db = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
const { data, error } = await db.from('profiles').update({ role: 'admin' }).eq('email', email.trim().toLowerCase()).select('id,email,role');
if (error) { console.error(`Failed: ${error.message}`); process.exit(1); }
if (!data?.length) { console.error(`No registered user with email ${email}. Register first, then re-run.`); process.exit(1); }
await db.from('admin_audit_logs').insert({ admin_id: data[0].id, action: 'admin.bootstrap', entity_type: 'user', entity_id: data[0].id, details: { via: 'make-admin script' } });
console.log(`OK: ${data[0].email} is now an administrator.`);
