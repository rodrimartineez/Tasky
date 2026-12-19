import { FOE_ART } from '../foes/art';
import { HIRES } from '../hires';
import { describe, expect, it } from 'vitest';
import { PASSIVES } from '../content/passives';
import { UPGRADES } from '../content/upgrades';
import { WEAPONS } from '../content/weapons';
import { WORLD_BOSSES, WORLD_ENEMIES, WORLD_STAGES } from '../content/worlds';
import { PALETTE, SPRITES } from './data';

describe('sprites', () => {
  it('son rectangulares y solo usan colores de la paleta', () => {
    for (const [name, rows] of Object.entries(SPRITES)) {
      for (const row of rows) {
        expect(row.length, `${name}: «${row}»`).toBe(rows[0].length);
        for (const ch of row) expect(ch === '.' || ch in PALETTE, `${name}: «${ch}»`).toBe(true);
      }
    }
  });

  it('existen todos los sprites que usa el contenido', () => {
    const used = [
      ...WORLD_ENEMIES.map((e) => e.sprite),
      ...WORLD_BOSSES.map((e) => e.sprite),
      ...WEAPONS.map((w) => w.icon),
      ...PASSIVES.map((p) => p.icon),
      ...UPGRADES.map((u) => u.icon),
      ...Object.values(WORLD_STAGES).flatMap((s) => s.props),
      ...['x_spark', 'x_stinger', 'x_orb', 'x_flask', 'x_thorn'],
      ...['i_xp1', 'i_xp2', 'i_xp3', 'i_heart', 'i_chest', 'i_magnet'],
    ];
    // Enemigos y jefes se dibujan a 128 px (game/foes) y el resto puede tener su versión de 128 px (game/hires).
    for (const name of used) expect(SPRITES[name] ?? HIRES[name] ?? FOE_ART[name.slice(2)], name).toBeDefined();
  });
});
