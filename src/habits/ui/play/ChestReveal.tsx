import { useEffect, useMemo, useState } from "react";
import { play } from "../../../game/audio/sfx";
import type { UpgradeChoice } from "../../../game/sim/types";
import { spriteDataUrl } from "../../../game/sprites/atlas";
import shared from "./GameScreen.module.css";
import styles from "./ChestReveal.module.css";

/**
 * Tiempos de la presentación (ms): sacudida del cofre cerrado, apertura de la tapa hasta la primera mejora, aparición
 * de cada mejora y subida del contador de oro.
 */
const SHAKE_MS = 1300;
const OPEN_MS = 1100;
const STEP_MS = 620;
const COUNT_MS = 1400;
const SPARKS = 24;
/** Las monedas empiezan a salir cuando la tapa ya se ha abierto (ms desde la apertura). */
const COINS_AT = 380;

/** Monedas que salen del cofre: más cuanto más oro (13 con 200, ~57 con 4.000, 90 con 10.000 o más). */
const coinsFor = (gold: number) =>
  Math.max(10, Math.min(90, Math.round(Math.sqrt(gold) * 0.9)));

function rewardLine(c: UpgradeChoice): string {
  if (c.kind === "evolution") return `¡Evolución! ${c.text}`;
  if (c.kind === "weapon" || c.kind === "passive") return `Nivel ${c.level}`;
  return c.text;
}

/** Monedas que saltan en arco desde el cofre, en chorro: dirección, altura, giro, tamaño y retraso de cada una. */
function fountain(count: number) {
  // El chorro dura más cuantas más monedas: de ~0,8 s a ~2,4 s.
  const spread = 500 + count * 21;
  return Array.from({ length: count }, (_, i) => {
    const r = (k: number) => {
      const x = Math.sin((i + 1) * 12.9898 + k * 78.233) * 43758.5453;
      return x - Math.floor(x);
    };
    return {
      dx: (r(1) - 0.5) * 420,
      up: 110 + r(2) * 170,
      fall: 120 + r(3) * 160,
      spin: (r(4) - 0.5) * 1440,
      size: 16 + Math.round(r(5) * 12),
      delay: COINS_AT + Math.round((i / count) * spread + r(6) * 120),
      time: 1100 + Math.round(r(7) * 700),
    };
  });
}

/**
 * Apertura de cofre a pantalla completa, al estilo de Vampire Survivors: el cofre cae y tiembla cada vez más fuerte
 * mientras brilla; luego la tapa se levanta y se abate hacia atrás, sale la luz con un fogonazo, rayos y chispas, y
 * después un chorro de monedas en arco (más cuanto más oro). Las mejoras salen de una en una y el oro sube con un
 * contador hasta su cifra. Tocar adelanta la animación; con todo a la vista, «Continuar» devuelve a la partida.
 */
export function ChestReveal({
  rewards,
  gold,
  onClose,
}: {
  rewards: UpgradeChoice[];
  gold: number;
  onClose: () => void;
}) {
  // -1: cerrado; 0…n: mejoras ya mostradas; n + 1: también el oro (todo a la vista).
  const [shown, setShown] = useState(-1);
  const [counted, setCounted] = useState(0);
  const total = rewards.length + 1;
  const done = shown >= total;
  const coins = useMemo(() => fountain(coinsFor(gold)), [gold]);
  const grand =
    rewards.length >= 3 || rewards.some((c) => c.kind === "evolution");

  // Sonido de cada paso: sacudida, apertura, cada mejora (fanfarria si es una evolución) y el oro.
  useEffect(() => {
    if (shown < 0) play("chestShake");
    else if (shown === 0) play("chestOpen");
    else if (shown <= rewards.length)
      play(rewards[shown - 1].kind === "evolution" ? "evolution" : "reward");
    else play("gold");
  }, [shown, rewards]);

  useEffect(() => {
    if (done) return;
    const timer = setTimeout(
      () => setShown((s) => s + 1),
      shown < 0 ? SHAKE_MS : shown === 0 ? OPEN_MS : STEP_MS,
    );
    return () => clearTimeout(timer);
  }, [shown, done]);

  // Contador del oro: sube deprisa al principio y frena al llegar.
  useEffect(() => {
    if (!done) return;
    let frame = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / COUNT_MS);
      setCounted(Math.round(gold * (1 - Math.pow(1 - t, 3))));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [done, gold]);

  const skip = () => {
    if (!done) setShown(total);
    else setCounted(gold);
  };

  const open = shown >= 0;
  const landed = done && counted >= gold;
  return (
    <div
      className={`${shared.overlay} ${styles.overlay}`}
      onClick={skip}
      role="dialog"
      aria-label="Cofre"
    >
      {/* Solo se sacude el contenido: el fondo oscuro queda quieto y no deja ver la partida por los bordes. */}
      <div className={`${styles.content} ${open ? styles.shake : ""}`}>
        <div className={`${styles.stage} ${grand ? styles.grand : ""}`}>
          {!open && <div className={styles.charge} aria-hidden />}
          {open && <div className={styles.beam} aria-hidden />}
          {open && <div className={styles.rays} aria-hidden />}
          {open && (
            <div className={`${styles.rays} ${styles.raysBack}`} aria-hidden />
          )}
          {open && <div className={styles.flash} aria-hidden />}
          {open && <div className={styles.ring} aria-hidden />}
          {open &&
            Array.from({ length: SPARKS }, (_, i) => (
              <i
                key={i}
                className={styles.spark}
                style={
                  {
                    "--angle": `${(360 / SPARKS) * i + (i % 3) * 7}deg`,
                    "--dist": `${90 + (i % 5) * 28}px`,
                  } as React.CSSProperties
                }
                aria-hidden
              />
            ))}
          {open &&
            coins.map((c, i) => (
              <img
                key={i}
                className={styles.coin}
                src={spriteDataUrl("i_coin")}
                alt=""
                draggable={false}
                aria-hidden
                style={
                  {
                    "--dx": `${c.dx}px`,
                    "--up": `${-c.up}px`,
                    "--fall": `${c.fall}px`,
                    "--spin": `${c.spin}deg`,
                    width: c.size,
                    animationDelay: `${c.delay}ms`,
                    animationDuration: `${c.time}ms`,
                  } as React.CSSProperties
                }
              />
            ))}
          {/* Cofre: cerrado, tiembla; al abrirse, la tapa (mitad de arriba del cerrado) se encoge hacia la bisagra y aparece
            su parte de atrás (de la imagen abierta) mientras el cuerpo ya muestra el oro de dentro. */}
          <div
            className={`${styles.chest} ${open ? styles.opened : styles.shaking}`}
          >
            {open ? (
              <>
                <img
                  className={styles.body}
                  src={spriteDataUrl("i_chest_open")}
                  alt=""
                  draggable={false}
                />
                <img
                  className={styles.lidBack}
                  src={spriteDataUrl("i_chest_open")}
                  alt=""
                  draggable={false}
                />
                <img
                  className={styles.lidFront}
                  src={spriteDataUrl("i_chest")}
                  alt=""
                  draggable={false}
                />
              </>
            ) : (
              <img
                className={styles.closed}
                src={spriteDataUrl("i_chest")}
                alt=""
                draggable={false}
              />
            )}
          </div>
        </div>
        <h2 className={`${shared.title} ${open ? styles.titlePop : ""}`}>
          {open
            ? rewards.length > 1
              ? `¡${rewards.length} mejoras!`
              : "¡Mejora!"
            : "¡Cofre!"}
        </h2>
        <ul className={styles.rewards}>
          {rewards.slice(0, Math.max(0, shown)).map((c, i) => (
            <li
              key={i}
              className={`${styles.reward} ${c.kind === "evolution" ? styles.evolution : ""}`}
            >
              <img src={spriteDataUrl(c.icon)} alt="" draggable={false} />
              <span>
                <b>{c.name}</b>
                <small>{rewardLine(c)}</small>
              </span>
            </li>
          ))}
        </ul>
        {done && (
          <p className={`${styles.gold} ${landed ? styles.goldLanded : ""}`}>
            <img src={spriteDataUrl("i_coin")} alt="" draggable={false} /> +
            {counted.toLocaleString("es-ES")} de oro
          </p>
        )}
        <button
          type="button"
          className={shared.primary}
          disabled={!done}
          style={{ visibility: done ? "visible" : "hidden" }}
          onClick={(e) => {
            e.stopPropagation();
            onClose();
          }}
        >
          Continuar
        </button>
      </div>
    </div>
  );
}
