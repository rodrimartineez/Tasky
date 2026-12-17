import type { WeaponDef, WeaponLevel, WeaponStats } from '../sim/types';
import { EVOLUTIONS } from './evolutions';

const MIN_COOLDOWN = 0.15;

const L = (text: string, mods: Partial<WeaponStats>): WeaponLevel => ({ text, mods });
const s = (stats: Partial<WeaponStats>): WeaponStats => ({ damage: 0, cooldown: 1, amount: 1, pierce: 999, area: 0, speed: 0, duration: 0, knockback: 0, ...stats });

/**
 * Catálogo cerrado de armas (17/11/2026). Mecánicas de referencia: las del género survivors, con nombres,
 * arte y efectos propios de Tasky. Cada arma tiene un comportamiento propio en sim/weapons.ts (misma clave `id`); aquí
 * solo están sus números y textos. Cada entrada de `levels` es un nivel más (su máximo es `levels.length + 1`) y sus
 * `mods` se suman a los valores anteriores. Conversión desde la referencia: daño ×1,6 y tiempo entre ataques ×0,75 (las
 * partidas de Tasky duran la mitad); `area` en píxeles (radio, alcance o media anchura) y `speed` en píxeles/s.
 * Daño base subido el 01/12/2026 en las que empezaban muy flojas (Aguijones, Reguero, Aura, Viento, Espada, Láser Pulsante, Munición
 * y Singularidad) para que los enemigos no se acumulen en los primeros minutos.
 * Las evoluciones (content/evolutions.ts) no están en `WEAPONS` (no se ofrecen al subir de nivel), pero sí en `WEAPON_BY_ID`.
 */
export const WEAPONS: WeaponDef[] = [
  {
    id: 'whip',
    name: 'Látigo',
    description: 'Azota en horizontal hacia donde miras; atraviesa a todos.',
    attack: 'Cuerpo a cuerpo horizontal',
    icon: 'w_whip',
    base: s({ damage: 29, cooldown: 1, area: 52, duration: 0.25, knockback: 40 }),
    levels: [
      L('Otro latigazo, también por detrás', { amount: 1 }),
      L('+14 de daño', { damage: 14 }),
      L('+15 % de alcance y +14 de daño', { area: 8, damage: 14 }),
      L('+14 de daño', { damage: 14 }),
      L('+15 % de alcance y +14 de daño', { area: 8, damage: 14 }),
      L('+14 de daño', { damage: 14 }),
      L('+15 % de alcance y +14 de daño', { area: 8, damage: 14 }),
    ],
  },
  {
    id: 'spark',
    name: 'Varita Arcana',
    description: 'Lanza un orbe lento que rebota de enemigo en enemigo y gana un 20 % de daño con cada rebote.',
    attack: 'Orbe que rebota y se hace más fuerte',
    icon: 'w_spark',
    interval: 0.1,
    // `pierce` = rebotes del orbe (sim/weapons.ts, WAND): ya no atraviesa.
    base: s({ damage: 12, cooldown: 1.5, pierce: 2, area: 5, speed: 150, duration: 2.5, knockback: 12 }),
    levels: [
      L('Un orbe más', { amount: 1 }),
      L('Dispara más a menudo', { cooldown: -0.2 }),
      L('Rebota una vez más', { pierce: 1 }),
      L('Un orbe más', { amount: 1 }),
      L('+10 de daño', { damage: 10 }),
      L('Rebota una vez más', { pierce: 1 }),
      L('Un orbe más y +10 de daño', { amount: 1, damage: 10 }),
    ],
  },
  {
    // Id histórico «lance» (antes Cuchillo; rediseño completo el 01/12/2026): así las partidas y personajes la conservan.
    id: 'lance',
    name: 'Aguijones de Ámbar',
    description: 'Siembra aguijones que se quedan clavados en el suelo; al tercer pinchazo, el enemigo estalla en ámbar.',
    attack: 'Aguijones sembrados que estallan',
    icon: 'w_stinger',
    color: 0xffb02e,
    interval: 0.08,
    // `area` = radio del estallido; `pierce` = enemigos que pincha cada aguijón sembrado; `duration` = segundos que dura clavado.
    base: s({ damage: 48, cooldown: 1.1, amount: 2, pierce: 2, area: 22, speed: 280, duration: 6, knockback: 6 }),
    levels: [
      L('Un aguijón más', { amount: 1 }),
      L('+23 de daño', { damage: 23 }),
      L('Estallidos un 20 % mayores', { area: 4.4 }),
      L('Un aguijón más', { amount: 1 }),
      L('+23 de daño y siembra más a menudo', { damage: 23, cooldown: -0.15 }),
      L('Estallidos un 20 % mayores', { area: 4.4 }),
      L('Un aguijón más y +23 de daño', { amount: 1, damage: 23 }),
    ],
  },
  {
    // Id histórico «axe» (antes Hacha; rediseñada el 01/12/2026 como Obelisco Vigía y Rueda Rúnica, y el 02/12/2026 como Ariete Rúnico).
    id: 'axe',
    name: 'Ariete Rúnico',
    description: 'Un ariete que avanza contra el enemigo más cercano empujando a todos los que encuentra.',
    attack: 'Ariete que empuja y aparta enemigos',
    icon: 'w_ram',
    proj: 'x_ram',
    color: 0xffc46a,
    // `area` = radio del ariete; `speed` = lo que corre; `duration` = segundos de carga; `knockback` = empuje del golpe final.
    base: s({ damage: 18, cooldown: 2.0, amount: 1, pierce: 999, area: 14, speed: 75, duration: 1.5, knockback: 115 }),
    levels: [
      L('Ariete un 20 % mayor', { area: 2.4 }),
      L('+6 de daño', { damage: 6 }),
      L('Un ariete más', { amount: 1 }),
      L('Carga 0,1 s más larga', { duration: 0.1 }),
      L('+6 de daño y ataca más a menudo', { damage: 6, cooldown: -0.2 }),
      L('+7 de daño', { damage: 7 }),
      L('Ariete un 20 % mayor y +6 de daño', { area: 2.4, damage: 6 }),
    ],
  },
  {
    // Id histórico «boomerang» (antes Cruz; rediseño completo el 01/12/2026).
    id: 'boomerang',
    name: 'Dados Voltaicos',
    description: 'Lanza dados cargados de electricidad: cuanto más alta la cara, mayor la descarga; un 5 rebota y un 6 arrasa. A veces tira otra vez y se queda con la mejor cara.',
    attack: 'Descargas al azar según la cara',
    icon: 'w_dice',
    color: 0xffe14a,
    // `area` = radio del estallido de un 4 (las demás caras, en proporción); `duration` = segundos de vuelo.
    base: s({ damage: 8, cooldown: 1.6, amount: 2, area: 24, duration: 0.55, knockback: 30 }),
    levels: [
      L('Un dado más', { amount: 1 }),
      L('+4 de daño', { damage: 4 }),
      L('Estallidos un 15 % mayores', { area: 3.6 }),
      L('Un dado más', { amount: 1 }),
      L('+4 de daño', { damage: 4 }),
      L('Tira más a menudo', { cooldown: -0.3 }),
      L('Un dado más y +4 de daño', { amount: 1, damage: 4 }),
    ],
  },
  {
    id: 'orbs',
    name: 'Esferas de Agua',
    description: 'Bolas de agua que giran a tu alrededor durante unos segundos, golpeando y apartando lo que tocan.',
    attack: 'Órbita',
    icon: 'w_orb',
    base: s({ damage: 29, cooldown: 3, area: 34, speed: 3.4, duration: 3, knockback: 50 }),
    levels: [
      L('Un libro más', { amount: 1 }),
      L('+25 % de velocidad y de radio', { speed: 0.85, area: 8.5 }),
      L('Duran 0,5 s más y +29 de daño', { duration: 0.5, damage: 29 }),
      L('Un libro más', { amount: 1 }),
      L('+25 % de velocidad y de radio', { speed: 0.85, area: 8.5 }),
      L('Duran 0,5 s más y +29 de daño', { duration: 0.5, damage: 29 }),
      L('Un libro más', { amount: 1 }),
    ],
  },
  {
    // Id histórico «firewand» (antes Varita Ígnea; rediseño completo el 01/12/2026). Sigue siendo un arma de fuego.
    id: 'firewand',
    name: 'Mecha Detonante',
    description: 'Dejas un reguero de pólvora al caminar; una chispa lo recorre hasta ti y todo él estalla. Si estás quieto, suelta un barril.',
    attack: 'Explosiones a lo largo de tu camino',
    icon: 'w_powder',
    color: 0xff8a3a,
    // `area` = radio de cada estallido; `pierce` = largo del reguero (granos, uno cada 10 px); `duration` = lo que tarda en
    // desaparecer un grano (fija: no mejora; el largo lo marca `pierce`); `speed` = velocidad de la chispa;
    // `amount` = veces que arde (cada vez, una chispa algo después).
    // Desde el 03/12/2026 las mejoras reparten daño, largo y área (nada de duración); el largo máximo (40 granos) es el de su evolución.
    base: s({ damage: 36, cooldown: 2.2, amount: 1, pierce: 12, area: 15, speed: 240, duration: 8, knockback: 18 }),
    levels: [
      L('+21 de daño', { damage: 21 }),
      L('Rastro 120 px más largo', { pierce: 12 }),
      L('+13 % de área y +17 de daño', { area: 2, damage: 17 }),
      L('Rastro 80 px más largo', { pierce: 8 }),
      L('+13 % de área y +17 de daño', { area: 2, damage: 17 }),
      L('Rastro 80 px más largo', { pierce: 8 }),
      L('+20 % de área y +21 de daño', { area: 3, damage: 21 }),
    ],
  },
  {
    id: 'ember',
    name: 'Aura',
    description: 'Un aura que daña sin parar a los enemigos que se te acercan y los aparta.',
    attack: 'Aura',
    icon: 'w_ember',
    base: s({ damage: 22, cooldown: 1, area: 38, knockback: 12 }),
    levels: [
      L('+20 % de área y +6 de daño', { area: 7.6, damage: 6 }),
      L('Daña más a menudo y +4,5 de daño', { cooldown: -0.075, damage: 4.5 }),
      L('+20 % de área y +4,5 de daño', { area: 7.6, damage: 4.5 }),
      L('Daña más a menudo y +6 de daño', { cooldown: -0.075, damage: 6 }),
      L('+20 % de área y +4,5 de daño', { area: 7.6, damage: 4.5 }),
      L('Daña más a menudo y +4,5 de daño', { cooldown: -0.075, damage: 4.5 }),
      L('+20 % de área y +4,5 de daño', { area: 7.6, damage: 4.5 }),
    ],
  },
  {
    id: 'cloud',
    name: 'Agua Bendita',
    description: 'Arroja frascos que dejan charcos sagrados que dañan a quien los pisa.',
    attack: 'Charco de daño',
    icon: 'w_cloud',
    interval: 0.3,
    // Daño −20 % el 01/12/2026 (antes 11, +10, +10, +10 y +6).
    base: s({ damage: 5, cooldown: 3.4, area: 32, duration: 2 }),
    levels: [
      L('Un frasco más', { amount: 1 }),
      L('+20 % de área y +5 de daño', { area: 6.4, damage: 5 }),
      L('Un frasco más y duran 0,5 s más', { amount: 1, duration: 0.5 }),
      L('+5 de daño y +20 % de área', { damage: 5, area: 6.4 }),
      L('Un frasco más', { amount: 1 }),
      L('+5 de daño y duran 0,5 s más', { damage: 5, duration: 0.5 }),
      L('+20 % de área y +2,5 de daño', { area: 6.4, damage: 2.5 }),
    ],
  },
  {
    // Id histórico «ricochet» (antes Runa Trazadora; rediseño completo el 01/12/2026).
    id: 'ricochet',
    name: 'Égida Espejo',
    description: 'Espejos que empujan y golpean al contacto, cortan las embestidas y devuelven más fuertes los proyectiles enemigos.',
    attack: 'Escudo que refleja proyectiles',
    icon: 'w_aegis',
    color: 0xbfe8ff,
    // `area` = tamaño del espejo; `amount` = espejos (repartidos alrededor; no les afectan los proyectiles extra del
    // jugador). Siempre alzados (desde el 01/12/2026; antes duraban 0,9 s y se alzaban cada `cooldown`): las mejoras de
    // duración y de recarga pasaron a ser de daño y de empuje.
    // Desde el 02/12/2026 el daño es siempre el del nivel máximo; las mejoras dan espejos (4 al máximo), empuje, tamaño y distancia.
    base: s({ damage: 45, cooldown: 2.2, amount: 1, area: 24, knockback: 40 }),
    levels: [
      L('Un espejo más', { amount: 1 }),
      L('+25 % de empuje', { knockback: 10 }),
      L('+15 % de tamaño y distancia', { area: 3.6 }),
      L('Un espejo más', { amount: 1 }),
      L('+25 % de empuje', { knockback: 10 }),
      L('+15 % de tamaño y distancia', { area: 3.6 }),
      L('Un espejo más y +25 % de empuje', { amount: 1, knockback: 10 }),
    ],
  },
  {
    id: 'storm',
    name: 'Anillo de Rayos',
    description: 'Rayos que caen sobre enemigos al azar y dañan a todo el que haya alrededor.',
    attack: 'Rayo del cielo',
    icon: 'w_storm',
    base: s({ damage: 15, cooldown: 3.4, amount: 2, area: 14 }),
    levels: [
      L('Un rayo más', { amount: 1 }),
      L('Doble de área y +9 de daño', { area: 14, damage: 9 }),
      L('Un rayo más', { amount: 1 }),
      L('+50 % de área y +19 de daño', { area: 14, damage: 19 }),
      L('Un rayo más', { amount: 1 }),
      L('+33 % de área y +19 de daño', { area: 14, damage: 19 }),
      L('Un rayo más', { amount: 1 }),
    ],
  },
  {
    id: 'mana',
    name: 'Corriente Ascendente',
    description: 'Una columna de viento que te sigue y daña todo lo que atraviesa.',
    attack: 'Columna de viento',
    icon: 'w_mana',
    // `area` = media anchura de la columna; ignora los proyectiles extra. Cada enemigo recibe un golpe por segundo.
    base: s({ damage: 26, cooldown: 1.5, area: 12, duration: 0.5 }),
    levels: [
      L('Doble de anchura', { area: 12 }),
      L('Dura 0,5 s más (y tarda algo más en volver)', { duration: 0.5, cooldown: 0.56 }),
      L('+25 % de anchura y +26 de daño', { area: 3, damage: 26 }),
      L('Dura 0,5 s más (y tarda algo más en volver)', { duration: 0.5, cooldown: 0.56 }),
      L('+25 % de anchura y +26 de daño', { area: 3, damage: 26 }),
      L('Dura 0,5 s más (y tarda algo más en volver)', { duration: 0.5, cooldown: 0.56 }),
      L('+25 % de anchura y +26 de daño', { area: 3, damage: 26 }),
    ],
  },
  {
    id: 'clock',
    // Antes «Lanceta Temporal»; rediseño completo el 27/11/2026 (manecilla que barría) y de nuevo el 03/12/2026 (tiempo detenido con eco).
    name: 'Reloj de Escarcha',
    description: 'Detiene el tiempo en una esfera: congela a quien entra y, al reanudarse, le devuelve como eco parte del daño que recibió.',
    attack: 'Tiempo detenido con eco',
    icon: 'w_clock',
    // `amount` = relojes (el primero sobre ti, los demás sobre enemigos); `area` = radio de la esfera; `duration` = segundos de
    // tiempo detenido; `damage` = golpe de hielo a quien entra; `speed` = % del daño recibido dentro que vuelve como eco.
    base: s({ damage: 31, cooldown: 5, amount: 1, area: 62, speed: 40, duration: 1.6 }),
    levels: [
      L('+15 % de radio', { area: 9 }),
      L('+17 de daño y el eco devuelve un 15 % más', { damage: 17, speed: 15 }),
      L('Un reloj más', { amount: 1 }),
      L('Se activa 1 s antes', { cooldown: -1 }),
      L('+15 % de radio y detiene el tiempo 0,3 s más', { area: 9, duration: 0.3 }),
      L('+17 de daño y el eco devuelve un 20 % más', { damage: 17, speed: 20 }),
    ],
  },
  {
    id: 'laurel',
    name: 'Laurel',
    description: 'Cargas que absorben golpes enteros; al romperse, un pulso aparta y aturde a los enemigos. Las recuperan el tiempo y las bajas.',
    attack: 'Escudo con pulso',
    icon: 'w_laurel',
    // `amount` = cargas; `cooldown` = segundos por carga recuperada; `speed` = bajas por carga recuperada; `duration` =
    // invulnerabilidad extra tras gastar una; `area` y `knockback` = radio y empuje del pulso al romperse una.
    base: s({ cooldown: 7, amount: 1, pierce: 0, area: 52, speed: 24, knockback: 130 }),
    levels: [
      L('Recupera una carga 1 s antes y protege 0,25 s más', { cooldown: -1, duration: 0.25 }),
      L('Una carga cada 4 bajas menos', { speed: -4 }),
      L('Una carga más', { amount: 1 }),
      L('+15 % de radio y de empuje del pulso', { area: 8, knockback: 20 }),
      L('Recupera una carga 1 s antes y una cada 4 bajas menos', { cooldown: -1, speed: -4 }),
      L('Una carga más y protege 0,25 s más', { amount: 1, duration: 0.25 }),
    ],
  },
  {
    id: 'vento',
    name: 'Viento Cortante',
    description: 'Tajos rápidos hacia delante; mientras caminas ataca más a menudo y cada vez más fuerte.',
    attack: 'Cuerpo a cuerpo en movimiento',
    icon: 'w_vento',
    interval: 0.05,
    crit: 0.05,
    base: s({ damage: 2, cooldown: 1.5, amount: 4, area: 44, duration: 0.4, knockback: 5 }),
    levels: [
      L('+1 de daño y +10 % de alcance', { damage: 1, area: 4 }),
      L('Un tajo más y +20 % de alcance', { amount: 1, area: 9 }),
      L('+1 de daño y +10 % de alcance', { damage: 1, area: 4 }),
      L('Un tajo más y +20 % de alcance', { amount: 1, area: 9 }),
      L('+1 de daño y +10 % de alcance', { damage: 1, area: 4 }),
      L('Un tajo más y +20 % de alcance', { amount: 1, area: 9 }),
      L('+1 de daño y +10 % de alcance', { damage: 1, area: 4 }),
    ],
  },
  {
    id: 'victory',
    name: 'Tajo Vendaval',
    description: 'Combos de tajos de viento sobre los enemigos más cercanos; si te golpean, contraataca con un remolino a tu alrededor.',
    attack: 'Combo de tajos de viento',
    icon: 'w_victory',
    interval: 0.1,
    base: s({ damage: 4.5, cooldown: 1.4, amount: 2, area: 20, knockback: 5 }),
    levels: [
      L('Un tajo más', { amount: 1 }),
      L('+20 % de área y +3,5 de daño', { area: 4, damage: 3.5 }),
      L('Un tajo más', { amount: 1 }),
      L('+20 % de área y +7 de daño', { area: 4, damage: 7 }),
      L('Un tajo más', { amount: 1 }),
      L('+20 % de área y +7 de daño', { area: 4, damage: 7 }),
      L('Críticos y, cada cinco tajos, un remate vertical enorme', {}),
    ],
  },
  {
    id: 'misspell',
    name: 'Llamas Rúnicas',
    description: 'Una ráfaga de llamaradas en abanico hacia donde caminas; cada llama quema a varios enemigos.',
    attack: 'Cono de llamas',
    icon: 'w_misspell',
    interval: 0.04,
    base: s({ damage: 11, cooldown: 3, amount: 12, area: 7, speed: 130, duration: 0.4, knockback: 2 }),
    levels: [
      L('+25 % de velocidad', { speed: 32 }),
      L('+11 de daño', { damage: 11 }),
      L('+50 % de área y lanza más a menudo', { area: 3.5, cooldown: -0.375 }),
      L('+25 % de velocidad', { speed: 32 }),
      L('+11 de daño', { damage: 11 }),
      L('+50 % de área y lanza más a menudo', { area: 3.5, cooldown: -0.375 }),
      L('Lanza más a menudo', { cooldown: -0.375 }),
    ],
  },
  {
    id: 'phaser',
    name: 'Láser Pulsante',
    description: 'Secuencias de cuatro haces horizontales de colores que cruzan la pantalla centrados en un enemigo.',
    attack: 'Haz horizontal',
    icon: 'w_phaser',
    interval: 0.1,
    // Cada proyectil son cuatro haces (rojo, amarillo, azul y magenta); `area` = media altura del haz.
    base: s({ damage: 9, cooldown: 3.75, area: 3, knockback: 2 }),
    levels: [
      L('Una secuencia más', { amount: 1 }),
      L('+50 % de grosor y +4 de daño', { area: 1.5, damage: 4 }),
      L('Una secuencia más', { amount: 1 }),
      L('+50 % de grosor y +4 de daño', { area: 1.5, damage: 4 }),
      L('Una secuencia más', { amount: 1 }),
      L('+50 % de grosor y +5 de daño', { area: 1.5, damage: 5 }),
      L('Una secuencia más', { amount: 1 }),
    ],
  },
  {
    // Sustituye al Rayo Sobrenatural (03/12/2026), que se parecía demasiado al Arco Voltaico.
    id: 'wraith',
    name: 'Almas en Pena',
    description: 'Ánimas que poseen al enemigo más cercano: lo dañan y lo aterran para que huya de ti; si cae, saltan a otro.',
    attack: 'Posesión y pánico',
    icon: 'w_wraith',
    color: 0x9fc4ff,
    interval: 0.12,
    // `amount` = ánimas por oleada; `pierce` = saltos de cada una; `area` = alcance de un salto; `speed` = vuelo;
    // `duration` = segundos de posesión por enemigo; `damage` = daño cada 0,5 s a lo poseído (al final, estalla con el doble).
    base: s({ damage: 15, cooldown: 3.2, amount: 1, pierce: 1, area: 70, speed: 150, duration: 3 }),
    levels: [
      L('Un ánima más', { amount: 1 }),
      L('+7 de daño', { damage: 7 }),
      L('Un salto más y +20 % de alcance', { pierce: 1, area: 14 }),
      L('Un ánima más', { amount: 1 }),
      L('Posesión 0,5 s más y +7 de daño', { duration: 0.5, damage: 7 }),
      L('Un salto más', { pierce: 1 }),
      L('Un ánima más y +7 de daño', { amount: 1, damage: 7 }),
    ],
  },
  {
    id: 'ammo',
    name: 'Hojas Cortantes',
    description: 'Un abanico de hojas afiladas hacia donde caminas: rebotan en los bordes de la pantalla y ganan un 25 % de daño en cada rebote.',
    attack: 'Abanico de hojas rebotantes',
    icon: 'w_ammo',
    base: s({ damage: 19, cooldown: 1.4, amount: 3, pierce: 1, area: 3, speed: 240, duration: 2.4, knockback: 5 }),
    levels: [
      L('+10 % de tamaño y atraviesa uno más', { area: 0.3, pierce: 1 }),
      L('Una bala más y +3,5 de daño', { amount: 1, damage: 3.5 }),
      L('Una bala más y +3,5 de daño', { amount: 1, damage: 3.5 }),
      L('Vuelan 0,6 s más y atraviesan uno más', { duration: 0.6, pierce: 1 }),
      L('Una bala más y +3,5 de daño', { amount: 1, damage: 3.5 }),
      L('+9 de daño', { damage: 9 }),
      L('Dos balas más', { amount: 2 }),
    ],
  },
  // ── Armas nuevas (27/11/2026): mecánicas que no tenía ninguna otra (saltos en cadena, onda expansiva y atracción).
  {
    id: 'chain',
    name: 'Arco Voltaico',
    description: 'Un rayo al enemigo más cercano que salta de uno a otro; cada salto pierde algo de fuerza.',
    attack: 'Rayo en cadena',
    icon: 'w_chain',
    // `pierce` = saltos de cada arco; `area` = distancia máxima de un salto. Cada salto hace un 10 % menos de daño.
    base: s({ damage: 26, cooldown: 1.25, pierce: 3, area: 60, knockback: 4 }),
    levels: [
      L('Salta a un enemigo más', { pierce: 1 }),
      L('+16 de daño', { damage: 16 }),
      L('Un arco más', { amount: 1 }),
      L('Dos saltos más y +15 % de alcance', { pierce: 2, area: 9 }),
      L('+16 de daño', { damage: 16 }),
      L('Un arco más', { amount: 1 }),
      L('Dos saltos más y +16 de daño', { pierce: 2, damage: 16 }),
    ],
  },
  {
    id: 'quake',
    name: 'Martillo Sísmico',
    description: 'Golpea el suelo y lanza una onda expansiva que daña y aparta a todo lo que alcanza.',
    attack: 'Onda expansiva',
    icon: 'w_quake',
    interval: 0.35,
    // `area` = radio final de la onda; `duration` = segundos que tarda en llegar a él. Cada onda golpea una vez a cada enemigo.
    base: s({ damage: 20, cooldown: 2.6, area: 60, duration: 0.45, knockback: 70 }),
    levels: [
      L('+15 % de radio', { area: 9 }),
      L('+6 de daño', { damage: 6 }),
      L('Un golpe más', { amount: 1 }),
      L('+15 % de radio y +6 de daño', { area: 9, damage: 6 }),
      L('Golpea más a menudo', { cooldown: -0.3 }),
      L('Un golpe más', { amount: 1 }),
      L('+20 % de radio y +9 de daño', { area: 12, damage: 9 }),
    ],
  },
  {
    id: 'vortex',
    name: 'Singularidad',
    description: 'Lanza una esfera que se abre en un vórtice: atrae a los enemigos, los tritura y al final implosiona.',
    attack: 'Vórtice de atracción',
    icon: 'w_vortex',
    // `area` = radio del vórtice; `damage` = daño cada 0,3 s a lo que hay dentro (la implosión hace el doble).
    base: s({ damage: 9, cooldown: 4, area: 34, speed: 140, duration: 2.2 }),
    levels: [
      L('+20 % de radio', { area: 6.8 }),
      L('+3,5 de daño', { damage: 3.5 }),
      L('Un vórtice más', { amount: 1 }),
      L('Dura 0,5 s más', { duration: 0.5 }),
      L('+20 % de radio y +3,5 de daño', { area: 6.8, damage: 3.5 }),
      L('Un vórtice más', { amount: 1 }),
      L('+4,5 de daño y dura 0,5 s más', { damage: 4.5, duration: 0.5 }),
    ],
  },
  {
    id: 'tuna1',
    name: 'Pez Veloz',
    description: 'Forma rápida del Pez Cambiante: lanza un pez al más cercano que estalla en burbujas.',
    attack: 'Proyectil al más cercano',
    icon: 'w_tuna1',
    interval: 0.2,
    base: s({ damage: 21, cooldown: 0.9, pierce: 1, area: 16, speed: 120, duration: 0.4, knockback: 5 }),
    levels: [
      L('+10 % de velocidad', { speed: 15 }),
      L('+21 de daño', { damage: 21 }),
      L('+10 % de velocidad', { speed: 15 }),
      L('Un pez más', { amount: 1 }),
      L('+20 % de velocidad', { speed: 30 }),
    ],
  },
];

/**
 * Formas del Pez Cambiante. Solo la primera (`tuna1`, en `WEAPONS`) se ofrece al subir
 * de nivel; cada evolución (sin pasiva) deja elegir una forma ya desbloqueada o la siguiente, que hereda las mejoras
 * de nivel de todas las anteriores. A partir de la sexta evolución se puede elegir el Milagro (todas a la vez).
 */
export const TUNA_FORMS: WeaponDef[] = [
  WEAPONS.find((w) => w.id === 'tuna1')!,
  {
    id: 'tuna2',
    name: 'Remolino de Peces',
    description: 'Forma de duración: un remolino con un pez dentro que persigue a los enemigos.',
    attack: 'Remolino',
    icon: 'w_tuna2',
    interval: 0.25,
    base: s({ damage: 16, cooldown: 3, area: 10, speed: 60, duration: 1.75, knockback: 10 }),
    levels: [
      L('Dura 0,25 s más', { duration: 0.25 }),
      L('+16 de daño', { damage: 16 }),
      L('Dura 0,25 s más', { duration: 0.25 }),
      L('+10 % de velocidad', { speed: 6 }),
      L('Dura 0,5 s más', { duration: 0.5 }),
    ],
  },
  {
    id: 'tuna3',
    name: 'Pez Saltarín',
    description: 'Forma de velocidad de ataque: peces que saltan desde abajo y rebotan en los bordes dejando burbujas.',
    attack: 'Salto con rebotes',
    icon: 'w_tuna3',
    interval: 0.1,
    base: s({ damage: 16, cooldown: 3, area: 8, speed: 200, duration: 1.75, knockback: 20 }),
    levels: [
      L('Ataca más a menudo', { cooldown: -0.15 }),
      L('+16 de daño', { damage: 16 }),
      L('Ataca más a menudo', { cooldown: -0.15 }),
      L('Dura 0,25 s más', { duration: 0.25 }),
      L('Ataca mucho más a menudo', { cooldown: -0.3 }),
    ],
  },
  {
    id: 'tuna4',
    name: 'Lluvia de Peces',
    description: 'Forma de cantidad: peces que llueven en diagonal y dejan charcos de burbujas.',
    attack: 'Lluvia',
    icon: 'w_tuna4',
    interval: 0.1,
    base: s({ damage: 16, cooldown: 3, amount: 2, area: 16, duration: 1.75, knockback: 10 }),
    levels: [
      L('Un pez más', { amount: 1 }),
      L('+16 de daño', { damage: 16 }),
      L('Un pez más', { amount: 1 }),
      L('+10 % de área', { area: 1.6 }),
      L('Dos peces más', { amount: 2 }),
    ],
  },
  {
    id: 'tuna5',
    name: 'Pez Colosal',
    description: 'Forma de área: un pez gigante cae dando una voltereta y deja un gran charco.',
    attack: 'Golpe de área',
    icon: 'w_tuna5',
    base: s({ damage: 24, cooldown: 3, area: 40, duration: 1.75, knockback: 10 }),
    levels: [
      L('+10 % de área', { area: 4 }),
      L('Dura 0,25 s más', { duration: 0.25 }),
      L('+10 % de área', { area: 4 }),
      L('+16 de daño', { damage: 16 }),
      L('+20 % de área', { area: 8 }),
    ],
  },
  {
    id: 'tuna6',
    name: 'Pez Dorado',
    description: 'Forma de daño: peces dorados que cruzan la pantalla en horizontal arrollándolo todo.',
    attack: 'Embestida horizontal',
    icon: 'w_tuna6',
    interval: 0.25,
    base: s({ damage: 16, cooldown: 3, amount: 2, area: 8, speed: 200, duration: 1.75, knockback: 20 }),
    levels: [
      L('+16 de daño', { damage: 16 }),
      L('+10 % de velocidad', { speed: 20 }),
      L('+16 de daño', { damage: 16 }),
      L('Ataca más a menudo', { cooldown: -0.15 }),
      L('+32 de daño', { damage: 32 }),
    ],
  },
];

export const TUNA_IDS = TUNA_FORMS.map((f) => f.id);

/** Selector de forma y forma combinada: no se ofrecen al subir de nivel ni tienen niveles. */
const TUNA_EXTRAS: WeaponDef[] = [
  {
    id: 'miracle',
    name: 'Banco de Peces',
    description: 'Todas las formas de pez usadas en la partida atacan a la vez y se reparten sus mejoras.',
    attack: 'Todas las formas',
    icon: 'w_miracle',
    base: s({ cooldown: 1, knockback: 20 }),
    levels: [],
    evolvedFrom: 'tuna1',
  },
];

/**
 * Ataques propios de las bestias: el arma con la que empieza cada partida (no hay otra). Cada uno tiene su
 * comportamiento y su dibujo propios (sim/weapons.ts y render/renderer.ts, claves `beast_<elemento>`); la forma adulta
 * trae la versión evolucionada (`beast_<elemento>_evo`), más grande y potente, sin niveles. No se ofrecen al subir de
 * nivel salvo a su bestia. Su daño base ya lleva el ×0,8 de ajuste frente a un arma base buena del mismo nivel.
 * - Fuego: meteoros que caen sobre los enemigos y dejan cráteres. Agua: ola gigante que arrastra.
 * - Electricidad: anillo de rayos irregular a su alrededor. Piedra: líneas de cristal que brotan en abanico.
 * - Planta: raíces que atrapan y drenan vida. Viento: cúpula que repele y, al cerrarse, implosiona.
 */
const BEAST_DEFS: {
  element: string;
  name: string;
  description: string;
  attack: string;
  color: number;
  base: WeaponStats;
  levels: WeaponLevel[];
  /** Segundos entre las olas/proyectiles de una misma ráfaga. */
  interval?: number;
  evolved: { name: string; description: string; base: WeaponStats };
}[] = [
  {
    element: 'fire',
    name: 'Meteoros de Brasa',
    description: 'Meteoros en llamas caen del cielo sobre los enemigos más cercanos: estallan, dejan un cráter de lava ardiendo y lanzan brasas.',
    attack: 'Meteoros que caen y dejan cráteres',
    color: 0xff7a24,
    base: s({ damage: 18, cooldown: 2, amount: 3, area: 28, duration: 2, knockback: 14 }),
    levels: [
      L('+20 % de radio de impacto', { area: 6 }),
      L('+5 de daño', { damage: 5 }),
      L('Los cráteres arden 0,5 s más', { duration: 0.5 }),
      L('+5 de daño y caen más a menudo', { damage: 5, cooldown: -0.2 }),
      L('+20 % de radio de impacto', { area: 6 }),
      L('+5 de daño', { damage: 5 }),
      L('Un meteoro más y +5 de daño', { amount: 1, damage: 5 }),
    ],
    evolved: {
      name: 'Lluvia de Cometas',
      description: 'Cometas enormes de cola dorada y azul: cada impacto es más grande, deja un cráter que arde más y lanza una corona de brasas.',
      base: s({ damage: 36, cooldown: 1.9, amount: 5, area: 40, duration: 3, knockback: 20 }),
    },
  },
  {
    element: 'water',
    name: 'Gran Ola',
    description: 'Una ola enorme nace a tu espalda y cruza hacia delante arrastrando y empujando a todos los enemigos.',
    attack: 'Ola que arrastra',
    interval: 0.5,
    color: 0x7fd0ff,
    base: s({ damage: 20, cooldown: 2.6, area: 52, speed: 170, duration: 1.6, knockback: 14 }),
    levels: [
      L('+20 % de anchura', { area: 10 }),
      L('+8 de daño', { damage: 8 }),
      L('Rompe más a menudo', { cooldown: -0.3 }),
      L('Una ola más, tras la primera', { amount: 1 }),
      L('+20 % de anchura y +8 de daño', { area: 10, damage: 8 }),
      L('+8 de daño', { damage: 8 }),
      L('Una ola más y +8 de daño', { amount: 1, damage: 8 }),
    ],
    evolved: {
      name: 'Maremoto',
      description: 'Dos olas cruzadas, de frente y de costado, que dejan espuma que frena a los enemigos.',
      base: s({ damage: 38, cooldown: 2.4, area: 80, speed: 190, duration: 1.7, knockback: 18 }),
    },
  },
  {
    element: 'electric',
    name: 'Anillo Tesla',
    description: 'Un anillo de voltaje, irregular y con picos afilados, rodea a la bestia: daña y frena a quien lo cruce y, al final, descarga.',
    attack: 'Anillo de rayos',
    color: 0x5ad2ff,
    base: s({ damage: 10, cooldown: 5.5, amount: 3, area: 66, duration: 4, knockback: 0 }),
    levels: [
      L('+15 % de radio', { area: 10 }),
      L('+4 de daño', { damage: 4 }),
      L('El anillo dura 1 s más', { duration: 1 }),
      L('+4 de daño y se levanta antes', { damage: 4, cooldown: -0.5 }),
      L('+15 % de radio', { area: 10 }),
      L('+4 de daño', { damage: 4 }),
      L('El anillo dura 1 s más y +4 de daño', { duration: 1, damage: 4 }),
    ],
    evolved: {
      name: 'Anillo de Tormenta',
      description: 'Un anillo mayor y más furioso, con más picos que giran sin parar y una descarga final enorme.',
      base: s({ damage: 24, cooldown: 5, amount: 4, area: 88, speed: 0.9, duration: 5, knockback: 0 }),
    },
  },
  {
    element: 'stone',
    name: 'Espinas de Cuarzo',
    description: 'Líneas de pinchos de cristal brotan del suelo en abanico desde ti, avanzando tramo a tramo.',
    attack: 'Pinchos en abanico',
    color: 0xc9a06a,
    base: s({ damage: 26, cooldown: 1.9, amount: 3, area: 96, speed: 270, duration: 0.7, knockback: 20 }),
    levels: [
      L('+15 % de alcance', { area: 14 }),
      L('+10 de daño', { damage: 10 }),
      L('Una línea más', { amount: 1 }),
      L('+10 de daño y brotan más a menudo', { damage: 10, cooldown: -0.2 }),
      L('+15 % de alcance', { area: 14 }),
      L('+10 de daño', { damage: 10 }),
      L('Una línea más y +10 de daño', { amount: 1, damage: 10 }),
    ],
    evolved: {
      name: 'Estrella de Cuarzo',
      description: 'Una estrella de ocho líneas de cristal que, al llegar al final, vuelven a brotar hacia dentro.',
      base: s({ damage: 44, cooldown: 2, amount: 8, area: 128, speed: 300, duration: 0.9, knockback: 28 }),
    },
  },
  {
    element: 'plant',
    name: 'Raíces Voraces',
    description: 'Raíces brotan bajo los enemigos más cercanos: los inmovilizan y les drenan vida, curándote un poco.',
    attack: 'Raíces que atrapan y drenan',
    color: 0x7bd34a,
    base: s({ damage: 8, cooldown: 3.2, amount: 2, area: 28, duration: 2 }),
    levels: [
      L('Una raíz más', { amount: 1 }),
      L('+4 de daño', { damage: 4 }),
      L('Retienen 0,4 s más', { duration: 0.4 }),
      L('+4 de daño y brotan antes', { damage: 4, cooldown: -0.4 }),
      L('Una raíz más', { amount: 1 }),
      L('+4 de daño', { damage: 4 }),
      L('+4 de daño y retienen 0,4 s más', { damage: 4, duration: 0.4 }),
    ],
    evolved: {
      name: 'Jardín Voraz',
      description: 'Muchas más raíces, más gruesas; al soltar a su presa, florecen en una explosión de espinas.',
      base: s({ damage: 16, cooldown: 3, amount: 5, area: 38, duration: 2.6 }),
    },
  },
  {
    element: 'wind',
    name: 'Ojo del Tifón',
    description: 'Una cúpula de viento te rodea: destruye los proyectiles enemigos y aparta a los enemigos; al cerrarse, implosiona.',
    attack: 'Cúpula que repele e implosiona',
    color: 0xe6f2ff,
    base: s({ damage: 10, cooldown: 5, area: 62, duration: 1.8, knockback: 90 }),
    levels: [
      L('+15 % de radio', { area: 9 }),
      L('+4 de daño', { damage: 4 }),
      L('La cúpula dura 0,3 s más', { duration: 0.3 }),
      L('+4 de daño y se levanta antes', { damage: 4, cooldown: -0.5 }),
      L('+15 % de radio', { area: 9 }),
      L('+4 de daño', { damage: 4 }),
      L('+4 de daño y dura 0,3 s más', { damage: 4, duration: 0.3 }),
    ],
    evolved: {
      name: 'Corazón del Tifón',
      description: 'Una cúpula enorme que, al implosionar, deja cuatro remolinos girando que trituran todo a su paso.',
      base: s({ damage: 24, cooldown: 4.6, area: 92, duration: 2.2, knockback: 110 }),
    },
  },
];

export const BEAST_ATTACKS: Record<string, WeaponDef> = Object.fromEntries(
  BEAST_DEFS.map(({ element, name, description, attack, color, base, levels, interval }) => [
    element,
    { id: `beast_${element}`, name, description, attack, icon: `w_beast_${element}`, color, base, levels, ...(interval ? { interval } : {}) } satisfies WeaponDef,
  ]),
);
/** Evolución del ataque de cada bestia: no se consigue en la partida, la bestia la trae puesta desde que llega a su última forma (adulta). */
export const BEAST_EVOLUTIONS: Record<string, WeaponDef> = Object.fromEntries(
  BEAST_DEFS.map(({ element, attack, color, evolved, interval }) => [
    element,
    {
      id: `beast_${element}_evo`,
      name: evolved.name,
      description: evolved.description,
      attack,
      icon: `w_beast_${element}`,
      color,
      base: evolved.base,
      levels: [],
      evolvedFrom: `beast_${element}`,
      ...(interval ? { interval } : {}),
    } satisfies WeaponDef,
  ]),
);

/** Elemento de cada ataque de bestia (y de su evolución). */
export const BEAST_ELEMENT: Record<string, string> = Object.fromEntries(
  Object.keys(BEAST_ATTACKS).flatMap((el) => [
    [BEAST_ATTACKS[el].id, el],
    [BEAST_EVOLUTIONS[el].id, el],
  ]),
);

export const WEAPON_BY_ID = new Map(
  [...WEAPONS, ...TUNA_FORMS.slice(1), ...TUNA_EXTRAS, ...EVOLUTIONS.map((e) => e.def), ...Object.values(BEAST_ATTACKS), ...Object.values(BEAST_EVOLUTIONS)].map((w) => [w.id, w]),
);

/** Comportamiento (clave de `FIRE` en sim/weapons.ts) de un arma: el de su base si es una evolución. */
export const behaviourOf = (id: string) => {
  const def = WEAPON_BY_ID.get(id);
  return def?.evolvedFrom ?? id;
};

/** Nivel máximo de un arma; las evoluciones conservan el de su base (no tienen niveles propios). */
export function maxLevelOf(id: string): number {
  const def = WEAPON_BY_ID.get(id);
  if (!def) return 1;
  return def.evolvedFrom ? maxLevelOf(def.evolvedFrom) : def.levels.length + 1;
}

/** Valores de un arma en un nivel: los base más los `mods` de cada nivel anterior. */
export function weaponStatsAt(def: WeaponDef, level: number): WeaponStats {
  const stats = { ...def.base };
  for (let i = 0; i < level - 1 && i < def.levels.length; i++) {
    const mods = def.levels[i].mods;
    for (const key in mods) stats[key as keyof WeaponStats] += mods[key as keyof WeaponStats] ?? 0;
  }
  stats.cooldown = Math.max(MIN_COOLDOWN, stats.cooldown);
  return stats;
}

/** Familia de elemento de cada arma base: da el color y el impacto animado. */
const FAMILY: Record<string, 'fire' | 'lightning' | 'arcane' | 'poison' | 'steel'> = {
  // Fuego
  whip: 'fire',
  firewand: 'fire',
  ember: 'fire',
  misspell: 'fire',
  // Agua
  spark: 'arcane',
  orbs: 'arcane',
  cloud: 'arcane',
  tuna1: 'arcane',
  tuna2: 'arcane',
  tuna3: 'arcane',
  tuna4: 'arcane',
  tuna5: 'arcane',
  tuna6: 'arcane',
  clock: 'arcane',
  // Eléctrico
  storm: 'lightning',
  chain: 'lightning',
  phaser: 'lightning',
  boomerang: 'lightning',
  // Piedra (y viento: los dos golpean en seco)
  axe: 'steel',
  quake: 'steel',
  ricochet: 'steel',
  vento: 'steel',
  victory: 'steel',
  mana: 'steel',
  vortex: 'steel',
  wraith: 'steel',
  // Planta
  lance: 'poison',
  ammo: 'poison',
  laurel: 'poison',
  // Ataques de bestia
  beast_fire: 'fire',
  beast_water: 'arcane',
  beast_electric: 'lightning',
  beast_stone: 'steel',
  beast_plant: 'poison',
  beast_wind: 'steel',
};

/** ¿Es un arma de fuego (o la evolución de una)? */
export const isFireWeapon = (id: string) => FAMILY[behaviourOf(id)] === 'fire';

/** Impacto animado de un arma (o de su evolución): `fx_<familia>_hit`. */
export function hitFxOf(id: string): string | undefined {
  const family = FAMILY[behaviourOf(id)];
  return family && `fx_${family}_hit`;
}
