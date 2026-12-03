import { describe, expect, it } from 'vitest';
import { DEFAULT_AVATAR, normalizeAvatar, randomAvatar, avatarSchema } from '../../shared/domain/avatar.js';
import layers from '../../src/assets/sprites/avatar-layers.json' with { type: 'json' };

describe('avatar', () => {
  it('todas as camadas têm 32×40', () => {
    for (const [name, rows] of Object.entries(layers)) {
      expect(rows, name).toHaveLength(40);
      for (const r of rows as string[]) expect(r.length, name).toBe(32);
    }
  });
  it('toda opção do schema tem camada correspondente', () => {
    const shape = avatarSchema.shape;
    for (const s of shape.hairStyle.options) expect(layers).toHaveProperty(`hair_${s}`);
    for (const o of shape.outfit.options) expect(layers).toHaveProperty(`outfit_${o}`);
    for (const a of shape.accessory.options) if (a !== 'nenhum') expect(layers).toHaveProperty(`acc_${a}`);
    for (const i of shape.item.options) if (i !== 'nenhum') expect(layers).toHaveProperty(`item_${i}`);
  });
  it('normaliza formatos e gera aleatórios válidos', () => {
    expect(normalizeAvatar(DEFAULT_AVATAR)).toEqual(DEFAULT_AVATAR);
    expect(normalizeAvatar({ skin: 'clara', hair: 'loiro', cape: 'esmeralda' })).toMatchObject({
      skin: 'clara',
      hairColor: 'loiro',
      primary: 'esmeralda',
    });
    expect(normalizeAvatar(null)).toBeNull();
    for (let i = 0; i < 50; i++) expect(avatarSchema.safeParse(randomAvatar()).success).toBe(true);
  });
});
