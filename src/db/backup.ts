import { ALL_TABLES, db, type TableName } from './db';
import { nowISO, today } from '@/lib/dates';

export const BACKUP_FORMAT = 'runbook-backup';
export const BACKUP_VERSION = 1;

export interface Backup {
  format: typeof BACKUP_FORMAT;
  version: number;
  exportedAt: string;
  tables: Partial<Record<TableName, unknown[]>>;
}

export async function exportAll(): Promise<Backup> {
  const tables: Backup['tables'] = {};
  await db.transaction('r', ALL_TABLES.map((t) => db.table(t)), async () => {
    for (const t of ALL_TABLES) tables[t] = await db.table(t).toArray();
  });
  return { format: BACKUP_FORMAT, version: BACKUP_VERSION, exportedAt: nowISO(), tables };
}

export function validateBackup(data: unknown): asserts data is Backup {
  if (!data || typeof data !== 'object') throw new Error('This file is not JSON data.');
  const b = data as Partial<Backup>;
  if (b.format !== BACKUP_FORMAT) throw new Error('This is not a Runbook backup file.');
  if (typeof b.version !== 'number' || b.version > BACKUP_VERSION) throw new Error(`Backup version ${b.version} is newer than this app supports. Update the app first.`);
  if (!b.tables || typeof b.tables !== 'object') throw new Error('Backup has no tables.');
  for (const [name, rows] of Object.entries(b.tables)) {
    if (!(ALL_TABLES as readonly string[]).includes(name)) throw new Error(`Unknown table "${name}" in backup.`);
    if (!Array.isArray(rows)) throw new Error(`Table "${name}" is not a list.`);
  }
}

/** Replaces all data with the backup, in one transaction: it either fully succeeds or changes nothing. */
export async function importAll(data: unknown): Promise<{ rows: number }> {
  validateBackup(data);
  let rows = 0;
  await db.transaction('rw', ALL_TABLES.map((t) => db.table(t)), async () => {
    for (const t of ALL_TABLES) {
      await db.table(t).clear();
      const list = data.tables[t] ?? [];
      if (list.length) await db.table(t).bulkAdd(list);
      rows += list.length;
    }
  });
  return { rows };
}

export async function downloadBackup(): Promise<void> {
  const data = await exportAll();
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `runbook-${today()}.runbook-backup.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  await db.settings.update('app', { lastBackupAt: nowISO() });
}
