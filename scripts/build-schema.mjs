// Generates supabase/schema.sql = all migrations in order (single file for the SQL Editor).
// Usage: node scripts/build-schema.mjs        (write)
//        node scripts/build-schema.mjs --check (CI: fail if schema.sql is stale)
import fs from 'node:fs';
import path from 'node:path';

const dir = path.resolve('supabase/migrations');
const files = fs.readdirSync(dir).filter((f) => f.endsWith('.sql')).sort();
const header = `-- =============================================================================
-- Mansory — schema completo do Supabase (GERADO; não edite à mão)
-- Fonte: supabase/migrations/*.sql  ·  Gerar de novo: node scripts/build-schema.mjs
-- Como usar: Supabase → SQL Editor → New query → cole este arquivo inteiro → Run.
-- Rode em um projeto NOVO (vazio). Em um projeto que já tem as tabelas, use as
-- migrações novas, uma por vez, ou o deploy automático (docs/SUPABASE.md).
-- =============================================================================
`;
const body = files
  .map((f) => `\n-- >>>>>>>>>>>>>>>>>>>> ${f}\n` + fs.readFileSync(path.join(dir, f), 'utf8').trim() + '\n')
  .join('');
const out = header + body;
const target = path.resolve('supabase/schema.sql');
if (process.argv.includes('--check')) {
  const current = fs.existsSync(target) ? fs.readFileSync(target, 'utf8') : '';
  if (current !== out) {
    console.error('supabase/schema.sql está desatualizado. Rode: node scripts/build-schema.mjs');
    process.exit(1);
  }
  console.log(`schema.sql em dia (${files.length} migrações).`);
} else {
  fs.writeFileSync(target, out);
  console.log(`supabase/schema.sql gerado a partir de ${files.length} migrações.`);
}
