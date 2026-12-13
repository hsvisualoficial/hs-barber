import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { prisma } from './database';
import { logger } from './logger';

// Caminhos relativos a este arquivo: no Docker o processo inicia em /app, não em apps/api.
const apiRoot = join(__dirname, '..', '..');
const schemaPath = join(apiRoot, 'prisma', 'schema.prisma');
const migrationsDir = join(apiRoot, 'prisma', 'migrations');

export type Catalog = Set<string>;

/** Objetos que uma migração cria, para reconhecer um banco montado sem histórico. */
export function objectsCreatedBy(sql: string): string[] {
  const found: string[] = [];
  const clean = sql.replace(/--.*$/gm, '');
  for (const statement of clean.split(';')) {
    let m: RegExpMatchArray | null;
    if ((m = statement.match(/CREATE TABLE\s+"(\w+)"/i))) found.push(`table:${m[1]}`);
    else if ((m = statement.match(/CREATE TYPE\s+"(\w+)"/i))) found.push(`type:${m[1]}`);
    else if ((m = statement.match(/CREATE\s+(?:UNIQUE\s+)?INDEX\s+"(\w+)"/i))) found.push(`index:${m[1]}`);
    else if ((m = statement.match(/ALTER TYPE\s+"(\w+)"\s+ADD VALUE\s+'(\w+)'/i))) found.push(`value:${m[1]}.${m[2]}`);
    else if ((m = statement.match(/ALTER TABLE\s+"(\w+)"/i))) {
      for (const column of statement.matchAll(/ADD COLUMN\s+"(\w+)"/gi)) found.push(`column:${m[1]}.${column[1]}`);
    }
  }
  return found;
}

/**
 * Devolve as migrações que o banco já contém mas não estão registradas (banco montado com `db push`).
 * Só aceita um começo completo da fila: mudança pela metade ou fora de ordem interrompe a inicialização.
 */
export function baselineFrom(
  migrations: { name: string; sql: string }[],
  catalog: Catalog,
  recorded: Set<string> = new Set()
): string[] {
  const unrecorded: string[] = [];
  let pending: string | undefined;
  for (const { name, sql } of migrations) {
    if (recorded.has(name)) continue;
    const objects = objectsCreatedBy(sql);
    const present = objects.filter(object => catalog.has(object));
    if (objects.length && present.length === objects.length) {
      if (pending) throw new Error(`Banco inconsistente: ${name} está aplicada, mas ${pending} não.`);
      unrecorded.push(name);
    } else if (present.length) {
      const missing = objects.filter(object => !catalog.has(object));
      throw new Error(`Banco inconsistente: ${name} está pela metade. Falta: ${missing.join(', ')}`);
    } else {
      pending ??= name;
    }
  }
  if (!recorded.size && !unrecorded.length) {
    throw new Error('O banco já tem tabelas, mas não corresponde a nenhuma migração conhecida.');
  }
  return unrecorded;
}

async function readCatalog(): Promise<Catalog> {
  const rows = await prisma.$queryRawUnsafe<{ item: string }[]>(`
    SELECT 'table:' || tablename AS item FROM pg_tables WHERE schemaname = current_schema()
    UNION ALL SELECT 'column:' || table_name || '.' || column_name FROM information_schema.columns WHERE table_schema = current_schema()
    UNION ALL SELECT 'index:' || indexname FROM pg_indexes WHERE schemaname = current_schema()
    UNION ALL SELECT 'type:' || t.typname FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace
      WHERE n.nspname = current_schema() AND t.typtype = 'e'
    UNION ALL SELECT 'value:' || t.typname || '.' || e.enumlabel FROM pg_enum e
      JOIN pg_type t ON t.oid = e.enumtypid JOIN pg_namespace n ON n.oid = t.typnamespace
      WHERE n.nspname = current_schema()`);
  return new Set(rows.map(row => row.item));
}

function prismaCli(...args: string[]): void {
  const cli = require.resolve('prisma/build/index.js', { paths: [apiRoot] });
  execFileSync(process.execPath, [cli, ...args, '--schema', schemaPath], {
    stdio: 'inherit',
    env: { ...process.env, CHECKPOINT_DISABLE: '1' },
  });
}

/** Atualiza o banco antes de o servidor aceitar acessos. Qualquer falha impede a subida. */
export async function runMigrations(): Promise<void> {
  if (process.env.NODE_ENV !== 'production') return;

  const catalog = await readCatalog();
  if ([...catalog].some(item => item.startsWith('table:'))) {
    const recorded = new Set<string>();
    if (catalog.has('table:_prisma_migrations')) {
      const rows = await prisma.$queryRawUnsafe<{ migration_name: string }[]>(
        'SELECT migration_name FROM "_prisma_migrations" WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL'
      );
      rows.forEach(row => recorded.add(row.migration_name));
    }
    const migrations = readdirSync(migrationsDir, { withFileTypes: true })
      .filter(entry => entry.isDirectory())
      .map(entry => entry.name)
      .sort()
      .map(name => ({ name, sql: readFileSync(join(migrationsDir, name, 'migration.sql'), 'utf8') }));
    const unrecorded = baselineFrom(migrations, catalog, recorded);
    if (unrecorded.length) {
      logger.warn({ unrecorded }, 'Registrando mudanças que o banco já contém');
      for (const name of unrecorded) prismaCli('migrate', 'resolve', '--applied', name);
    }
  }

  prismaCli('migrate', 'deploy');
  logger.info('✅ Banco atualizado');
}
