import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { SPRITES } from '../../game/sprites/data';
import { spriteDataUrl } from '../../game/sprites/atlas';
import { EGG_COLORS, type EggColor, type FormId } from '../../game/beast/forms';
import { beastFrames, beastSpriteId } from '../../game/beast/runSprite';
import { BEAST_ATTACKS, BEAST_EVOLUTIONS, TUNA_FORMS, WEAPONS } from '../../game/content/weapons';
import { EVOLUTIONS } from '../../game/content/evolutions';
import { PASSIVES } from '../../game/content/passives';
import { WEAPON_ELEMENT } from '../../game/content/elements';
import { WORLD_BOSSES, WORLD_ENEMIES } from '../../game/content/worlds';
import { formName } from './BeastScene';
import { FOE_ART, foeFrames } from '../../game/foes/art';
import { HIRES, hiSize } from '../../game/hires';
import styles from './SpritesPage.module.css';

const ELEMENT_NAME: Record<string, string> = {
  fire: 'Fuego',
  water: 'Agua',
  electric: 'Eléctrico',
  stone: 'Piedra',
  plant: 'Planta',
  wind: 'Viento',
};

/** Resto de sprites, por prefijo del nombre (los adornos de los mapas no salen). */
const GROUPS: { prefix: RegExp; title: string }[] = [
  { prefix: /^x_/, title: 'Proyectiles' },
  { prefix: /^fx_/, title: 'Efectos' },
  { prefix: /^u_/, title: 'Mejoras de ADN' },
  { prefix: /^i_/, title: 'Objetos y recogidas' },
  { prefix: /^n\d$/, title: 'Números' },
];
const HIDDEN = /^wd_/;

const ZOOMS = [2, 4, 6];
const FORM_IDS: FormId[] = ['egg', 'cria', 'joven', 'adulto'];

interface Entry {
  sprite: string;
  name: string;
  note?: string;
}

/** Catálogo (herramienta de desarrollo): bestias, armas, pasivas, enemigos y el resto de sprites del juego. */
export function SpritesPage() {
  const [zoom, setZoom] = useState(4);
  const [filter, setFilter] = useState('');
  const sections = useMemo(() => {
    const evolutionOf = new Map(EVOLUTIONS.map((e) => [e.weapon, e.def]));
    const weapons: Entry[] = [...WEAPONS, ...TUNA_FORMS.slice(1)].flatMap((w) => {
      const element = ELEMENT_NAME[WEAPON_ELEMENT[w.id]] ?? 'Sin elemento';
      const evo = evolutionOf.get(w.id);
      return [
        { sprite: w.icon, name: w.name, note: element },
        ...(evo ? [{ sprite: evo.icon, name: evo.name, note: `Evolución · ${element}` }] : []),
      ];
    });
    const beastAttacks: Entry[] = Object.entries(BEAST_ATTACKS).map(([key, w]) => {
      const evo = BEAST_EVOLUTIONS[key];
      const element = ELEMENT_NAME[key] ?? '';
      // La evolución (bestia adulta) usa el mismo icono.
      return { sprite: w.icon, name: w.name, note: evo ? `${element} · adulta: ${evo.name}` : element };
    });
    const passives: Entry[] = PASSIVES.map((p) => ({ sprite: p.icon, name: p.name }));
    const enemies: Entry[] = WORLD_ENEMIES.map((e) => ({ sprite: e.sprite, name: e.name }));
    const bosses: Entry[] = WORLD_BOSSES.map((e) => ({ sprite: e.sprite, name: e.name }));
    const shown = new Set([...weapons, ...beastAttacks, ...passives, ...enemies, ...bosses].map((e) => e.sprite));
    const rest = Object.keys(SPRITES).filter((n) => !shown.has(n) && !HIDDEN.test(n));
    const used = new Set<string>();
    const others: { title: string; items: Entry[] }[] = GROUPS.map((g) => {
      const items = rest.filter((n) => !used.has(n) && g.prefix.test(n)).sort();
      items.forEach((n) => used.add(n));
      return { title: g.title, items: items.map((n) => ({ sprite: n, name: n })) };
    });
    others.push({ title: 'Otros', items: rest.filter((n) => !used.has(n)).sort().map((n) => ({ sprite: n, name: n })) });
    return [
      { title: 'Ataques de bestia', items: beastAttacks },
      { title: 'Armas y evoluciones', items: weapons },
      { title: 'Pasivas', items: passives },
      { title: 'Enemigos', items: enemies },
      { title: 'Jefes', items: bosses },
      ...others,
    ];
  }, []);

  const q = filter.trim().toLowerCase();
  const match = (e: Entry) => !q || e.name.toLowerCase().includes(q) || e.sprite.includes(q) || (e.note ?? '').toLowerCase().includes(q);

  return (
    <div className={styles.page}>
      <p className={styles.intro}>
        Catálogo de sprites del juego. <Link to="/habits">Volver</Link>
      </p>
      <div className={styles.controls}>
        <input
          className={styles.filter}
          type="search"
          placeholder="Filtrar por nombre, elemento o sprite"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        />
        {ZOOMS.map((z) => (
          <button key={z} type="button" className={z === zoom ? styles.on : ''} aria-pressed={z === zoom} onClick={() => setZoom(z)}>
            ×{z}
          </button>
        ))}
      </div>
      {!q && (
        <section>
          <h2 className={styles.title}>Bestias</h2>
          <ul className={styles.grid}>
            {(Object.keys(EGG_COLORS) as EggColor[]).flatMap((egg) =>
              FORM_IDS.map((form) => (
                <li key={`${egg}:${form}`} className={styles.item}>
                  <BeastPreview egg={egg} form={form} zoom={zoom} />
                  <span className={styles.name}>{formName(form, egg)}</span>
                  <small>{ELEMENT_NAME[egg]}</small>
                </li>
              )),
            )}
          </ul>
        </section>
      )}
      {sections.map((s) => {
        const items = s.items.filter(match);
        if (items.length === 0) return null;
        return (
          <section key={s.title}>
            <h2 className={styles.title}>
              {s.title} <span>{items.length}</span>
            </h2>
            <ul className={styles.grid}>
              {items.map((e, i) => (
                <li key={`${e.sprite}:${i}`} className={styles.item}>
                  <SpriteImage name={e.sprite} zoom={zoom} />
                  <span className={styles.name}>{e.name}</span>
                  {e.note && <small>{e.note}</small>}
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

function SpriteImage({ name, zoom }: { name: string; zoom: number }) {
  if (name.startsWith('e_') && FOE_ART[name.slice(2)]) return <FoePreview id={name.slice(2)} zoom={zoom} />;
  const hi = HIRES[name];
  const rows = SPRITES[name];
  if (!rows && !hi) return <small>falta {name}</small>;
  const [w, h] = hiSize(name);
  return (
    <img
      src={spriteDataUrl(name)}
      alt=""
      title={name}
      width={w * zoom}
      height={h * zoom}
      style={hi ? { imageRendering: 'auto' } : undefined}
      className={styles.sprite}
      draggable={false}
    />
  );
}

/** Bestia en reposo y, al pasar el ratón, corriendo con sus fotogramas de partida. */
function BeastPreview({ egg, form, zoom }: { egg: EggColor; form: FormId; zoom: number }) {
  const frames = useMemo(() => beastFrames(beastSpriteId(form, egg), 32), [egg, form]);
  return <FrameCanvas frames={frames} width={frames[0].width * (zoom / 2)} />;
}

/** Enemigo de 128 px: en reposo y, al pasar el ratón, andando. */
function FoePreview({ id, zoom }: { id: string; zoom: number }) {
  const frames = useMemo(() => foeFrames(id, 64), [id]);
  return frames ? <FrameCanvas frames={frames} width={frames[0].width * (zoom / 2)} /> : <small>sin dibujo</small>;
}

/** Fotograma 0 en reposo; al pasar el ratón, el resto en bucle. */
function FrameCanvas({ frames, width }: { frames: HTMLCanvasElement[]; width: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [running, setRunning] = useState(false);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    let i = 0;
    const draw = () => {
      const f = frames[running ? 1 + (i++ % (frames.length - 1)) : 0];
      canvas.width = f.width;
      canvas.height = f.height;
      canvas.getContext('2d')!.drawImage(f, 0, 0);
    };
    draw();
    if (!running) return;
    const timer = setInterval(draw, 110);
    return () => clearInterval(timer);
  }, [frames, running]);
  return (
    <canvas
      ref={ref}
      className={styles.sprite}
      style={{ width, height: 'auto' }}
      onMouseEnter={() => setRunning(true)}
      onMouseLeave={() => setRunning(false)}
    />
  );
}
