import { useState } from 'react';
import { auraStyleOf, EGG_COLORS, FORMS, type BeastMood, type EggColor, type FormId, type IdleKind } from '../../game/beast/forms';
import { BeastScene, formName } from './BeastScene';

const EGG_LABELS: Record<EggColor, string> = {
  fire: 'Fuego',
  water: 'Agua',
  electric: 'Eléctrico',
  stone: 'Piedra',
  plant: 'Planta',
  wind: 'Viento',
};

const IDLE_LABELS: Record<EggColor, Record<Exclude<FormId, 'egg'>, readonly [string, string, string, string]>> = {
  fire: {
    cria: ['Olfateo curioso', 'Bostezo y patita', 'Perseguir cola', 'Estiramiento'],
    joven: ['Estornudo ígneo', 'Patrulla alerta', 'Latigazo de cola', 'Postura ágil'],
    adulto: ['Llama regia', 'Escaneo regio', 'Sacudir melena', 'Meditación ígnea'],
  },
  water: {
    cria: ['Burbujas', 'Inclinación', 'Aleteo feliz', 'Bostezo'],
    joven: ['Nado y salpicadura', 'Abanico branquias', 'Látigo en S', 'Impulso flotante'],
    adulto: ['Despliegue y oleada', 'Giro regio', 'Onda serpentina', 'Levitación serena'],
  },
  electric: {
    cria: ['Pío y esponjado', 'Asomarse', 'Bamboleo aéreo', 'Chispazo cresta'],
    joven: ['Ladeo en vuelo', 'Mirada cernícalo', 'Picado y freno', 'Doble aleteo'],
    adulto: ['Grito en V', 'Fijar presa', 'Planeo en 8', 'Cascada tormenta'],
  },
  stone: {
    cria: ['Caparazón', 'Cabezadita', 'Golpes de cola', 'Sacudir gravilla'],
    joven: ['Pisotón y maza', 'Encoger hombros', 'Guardia pétrea', 'Destello cristal'],
    adulto: ['Golpe sísmico', 'Giro de coloso', 'Respiración tectónica', 'Barrido de maza'],
  },
  plant: {
    cria: ['Escucha y flor', 'Pasito tímido', 'Saltitos', 'Olfateo suelo'],
    joven: ['Sacudir cuernas', 'Vigilancia', 'Murmullo hojas', 'Floración cuernas'],
    adulto: ['Reverencia áurea', 'Ola de brisa', 'Danza zarcillos', 'Paso alterno'],
  },
  wind: {
    cria: ['Bamboleo en 8', 'Aleteo orejas', 'Siesta nube', 'Pataleo celeste'],
    joven: ['Corriente térmica', 'Ladeo planeador', 'Espiral de brisa', 'Vuelo rasante'],
    adulto: ['Despliegue serafín', 'Brisa en bufanda', 'Deriva majestuosa', 'Resonancia céfiro'],
  },
};

const IDLE_KINDS: readonly IdleKind[] = ['a1', 'a2', 'a3', 'a4'];

const AURA_IDLE_LABEL: Record<EggColor, string> = {
  fire: 'Llamarada solar',
  water: 'Marea abisal',
  electric: 'Descarga cenital',
  stone: 'Órbita telúrica',
  plant: 'Eclosión vital',
  wind: 'Vórtice celestial',
};

/** Laboratorio (ruta /habits/bestia-lab): todas las formas y niveles de aura, para revisarlos mientras se diseñan. */
export function BeastLab() {
  const [form, setForm] = useState<FormId>('cria');
  const [res, setRes] = useState(128);
  const [progress, setProgress] = useState(0.2);
  const [aura, setAura] = useState(0);
  const [egg, setEgg] = useState<EggColor>('fire');
  const [triggerMood, setTriggerMood] = useState<{ mood: BeastMood; seq: number } | null>(null);
  const [triggerIdle, setTriggerIdle] = useState<{ kind: IdleKind; seq: number } | null>(null);
  const auras = auraStyleOf(egg).names;
  const fireMood = (mood: BeastMood) => setTriggerMood((cur) => ({ mood, seq: (cur?.seq ?? 0) + 1 }));
  const fireIdle = (kind: IdleKind) => setTriggerIdle((cur) => ({ kind, seq: (cur?.seq ?? 0) + 1 }));
  const idleLabels = form === 'egg' ? null : IDLE_LABELS[egg][form];
  return (
    <div style={{ display: 'grid', gap: 12, justifyItems: 'center', padding: 16 }}>
      <div style={{ width: '100%', maxWidth: 560, aspectRatio: '1', borderRadius: 16, overflow: 'hidden' }}>
        <BeastScene
          egg={egg}
          form={form}
          res={res}
          progress={progress}
          aura={aura}
          fit={0.9}
          ground={0.84}
          triggerMood={triggerMood}
          triggerIdle={triggerIdle}
        />
      </div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
        {(Object.keys(FORMS) as FormId[]).map((f) => (
          <button key={f} type="button" onClick={() => setForm(f)} aria-pressed={form === f}>
            {formName(f, egg)}
          </button>
        ))}
        <select value={egg} onChange={(e) => setEgg(e.target.value as EggColor)} aria-label="Bestia">
          {(Object.keys(EGG_COLORS) as EggColor[]).map((k) => (
            <option key={k} value={k}>
              {EGG_LABELS[k]}
            </option>
          ))}
        </select>
        {[128, 48].map((r) => (
          <button key={r} type="button" onClick={() => setRes(r)} aria-pressed={res === r}>
            {r} px
          </button>
        ))}
        {(
          [
            ['happy', 'Feliz'],
            ['annoyed', 'Fastidiada'],
            ['angry', 'Enfadada'],
          ] as const
        ).map(([m, label]) => (
          <button key={m} type="button" onClick={() => fireMood(m)}>
            {label}
          </button>
        ))}
      </div>
      {idleLabels && (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
          {IDLE_KINDS.map((kind, i) => (
            <button key={kind} type="button" onClick={() => fireIdle(kind)}>
              {`${i + 1}. ${idleLabels[i]}`}
            </button>
          ))}
          {form === 'adulto' && aura > 0 && (
            <button key="a5" type="button" onClick={() => fireIdle('a5')}>
              {`5. ${AURA_IDLE_LABEL[egg]} (Aura)`}
            </button>
          )}
        </div>
      )}
      {form === 'adulto' && (
        <label>
          Aura (racha): {auras[aura]}{' '}
          <input type="range" min={0} max={auras.length - 1} step={1} value={aura} onChange={(e) => setAura(+e.target.value)} />
        </label>
      )}
      {form === 'egg' && (
        <label>
          Cerca de eclosionar{' '}
          <input type="range" min={0} max={1} step={0.05} value={progress} onChange={(e) => setProgress(+e.target.value)} />
        </label>
      )}
    </div>
  );
}
