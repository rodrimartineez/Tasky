import { useState } from 'react';
import { auraStyleOf, EGG_COLORS, FORMS, type EggColor, type FormId } from '../../game/beast/forms';
import { BeastScene, formName } from './BeastScene';

/** Laboratorio (ruta /habits/bestia-lab): todas las formas y niveles de aura, para revisarlos mientras se diseñan. */
export function BeastLab() {
  const [form, setForm] = useState<FormId>('cria');
  const [res, setRes] = useState(128);
  const [progress, setProgress] = useState(0.2);
  const [aura, setAura] = useState(0);
  const [egg, setEgg] = useState<EggColor>('fire');
  const auras = auraStyleOf(egg).names;
  return (
    <div style={{ display: 'grid', gap: 12, justifyItems: 'center', padding: 16 }}>
      <div style={{ width: '100%', maxWidth: 560, aspectRatio: '1', borderRadius: 16, overflow: 'hidden' }}>
        <BeastScene egg={egg} form={form} res={res} progress={progress} aura={aura} fit={0.9} ground={0.84} />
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
              {k}
            </option>
          ))}
        </select>
        {[128, 48].map((r) => (
          <button key={r} type="button" onClick={() => setRes(r)} aria-pressed={res === r}>
            {r} px
          </button>
        ))}
      </div>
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
