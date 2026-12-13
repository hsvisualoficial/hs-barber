import { describe, it, expect, vi } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

vi.mock('./database', () => ({ prisma: {} }));
vi.mock('./logger', () => ({ logger: { info: vi.fn(), warn: vi.fn() } }));
import { baselineFrom, objectsCreatedBy } from './migrate';

const dir = join(__dirname, '..', '..', 'prisma', 'migrations');
const migrations = readdirSync(dir, { withFileTypes: true })
  .filter(entry => entry.isDirectory())
  .map(entry => entry.name)
  .sort()
  .map(name => ({ name, sql: readFileSync(join(dir, name, 'migration.sql'), 'utf8') }));
const catalogOf = (count: number) => new Set(migrations.slice(0, count).flatMap(m => objectsCreatedBy(m.sql)));

describe('banco sem histórico', () => {
  it('reconhece em todas as migrações ao menos um objeto', () => {
    for (const { name, sql } of migrations) expect(objectsCreatedBy(sql).length, name).toBeGreaterThan(0);
  });

  it('registra somente o que o banco já contém', () => {
    expect(baselineFrom(migrations, catalogOf(4))).toEqual(migrations.slice(0, 4).map(m => m.name));
  });

  it('para quando há mudança pela metade', () => {
    const catalog = catalogOf(4);
    catalog.add('table:managers');
    expect(() => baselineFrom(migrations, catalog)).toThrow('pela metade');
  });

  it('para quando o banco não é deste sistema', () => {
    expect(() => baselineFrom(migrations, new Set(['table:outra']))).toThrow('nenhuma migração');
  });
});
