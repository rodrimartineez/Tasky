import { ART as ARSENAL } from './arsenal';
import { ART as FOES1 } from './foes1';
import { ART as FOES2 } from './foes2';
import { ART as ITEMS } from './items';
import { ART as UI } from './ui';
import { ART as WEAPONS } from './weapons';
import { ART as WORLDS } from './worlds';

/** Todo el arte del juego. Cada grupo vive en su archivo; lo que se redibuja aquí sustituye al sprite antiguo. */
export const ART: Record<string, string[]> = { ...FOES1, ...FOES2, ...WEAPONS, ...ITEMS, ...UI, ...ARSENAL, ...WORLDS };
