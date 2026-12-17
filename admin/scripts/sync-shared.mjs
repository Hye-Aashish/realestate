// Copies the shared roles / permissions / stages from the backend (the master copy)
// into admin/src/shared, so both apps always use the same names.
// Runs automatically before `npm run dev` and `npm run build`.
// If the backend folder is not next to this one (e.g. admin deployed alone),
// the committed copy in admin/src/shared is used as-is.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const adminRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const source = join(adminRoot, '..', 'backend', 'src', 'shared');
const target = join(adminRoot, 'src', 'shared');

const HEADER =
  '// AUTO-GENERATED: copied from backend/src/shared by admin/scripts/sync-shared.mjs.\n' +
  '// Do not edit here. Edit backend/src/shared instead.\n\n';

if (!existsSync(source)) {
  console.log('[sync-shared] backend/src/shared not found; using existing admin/src/shared.');
  process.exit(0);
}

mkdirSync(target, { recursive: true });
let changed = 0;
for (const file of readdirSync(source).filter((f) => f.endsWith('.ts') && !f.endsWith('.spec.ts'))) {
  const content = HEADER + readFileSync(join(source, file), 'utf8');
  const dest = join(target, file);
  if (!existsSync(dest) || readFileSync(dest, 'utf8') !== content) {
    writeFileSync(dest, content);
    changed++;
  }
}
console.log(`[sync-shared] shared names up to date (${changed} file(s) refreshed).`);
