import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createClient } from '@libsql/client';
import { freshDatabase, signupUser, TestClient } from './helpers.js';
import { profilePhotos } from '../../server/db/schema.js';
import { dumpDatabase } from '../../scripts/lib/dump.js';

describe('Backup e teste de restauração', () => {
  it('gera um dump que restaura todas as tabelas, inclusive dados binários', async () => {
    const { db, client } = await freshDatabase();
    const id = (await signupUser(new TestClient(), 'backup@exemplo.com', "D'Ávila")).json.data.user.id;
    await db
      .insert(profilePhotos)
      .values({ userId: id, mime: 'image/png', data: Buffer.from([0, 1, 2, 255]), bytes: 4, updatedAt: 'x' });
    const { sql, counts } = await dumpDatabase(client);
    expect(counts.users).toBe(1);
    const c = createClient({ url: `file:${join(mkdtempSync(join(tmpdir(), 'cl-rt-')), 'r.db')}` });
    await c.executeMultiple(sql);
    const u = await c.execute('select display_name from profiles');
    expect(u.rows[0]?.display_name).toBe("D'Ávila");
    const p = await c.execute('select data from profile_photos');
    expect([...new Uint8Array(p.rows[0]!.data as ArrayBuffer)]).toEqual([0, 1, 2, 255]);
    for (const [t, n] of Object.entries(counts)) {
      const r = await c.execute(`select count(*) as n from "${t}"`);
      expect(Number(r.rows[0]?.n)).toBe(n);
    }
    c.close();
  });
});
