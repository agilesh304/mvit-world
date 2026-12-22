import { dayNumber } from './pressDay';
import type { PressDay } from './types';

/**
 * The Digital Board's Concept of the Day (the classroom in the Main Block): one short concept a day for each department, in both voices.
 * The interface knows only `ConceptRepository`; today it reads `concepts.json` (shipped with the app, loaded on first use), and a backend
 * takes over by implementing the same one method and changing the line in `data/index.ts`
 */

/** The departments on the board, in the pills' order: the landing screen's own (ui/SpawnModal.tsx DEPT_OPTIONS, all but Visitor) */
export const CONCEPT_DEPTS = ['CSE', 'IT', 'AI&DS', 'ECE', 'EEE', 'MECH'] as const;
export type ConceptDept = (typeof CONCEPT_DEPTS)[number];

/** A text in both voices: General (plain English) and Local (Tanglish) */
export interface Voiced {
  general: string;
  local: string;
}

export interface Concept {
  id: string;
  /** the paper it belongs to, as on the syllabus (one voice: a subject's name is the same in both) */
  subject: string;
  title: Voiced;
  /** the idea in two or three sentences */
  gist: Voiced;
  /** one example from daily life or the lab */
  example: Voiced;
}

export interface ConceptFile {
  departments: Array<{ id: ConceptDept; name: Voiced; concepts: Concept[] }>;
}

/** One department's concept for a day */
export interface DailyConcept {
  day: PressDay;
  dept: ConceptDept;
  name: Voiced;
  concept: Concept;
}

/** Every department's concept for the day at once, so switching the board's pills never waits */
export type ConceptBoard = Record<ConceptDept, DailyConcept>;

/** The only thing the interface knows about where concepts come from */
export interface ConceptRepository {
  getBoard(day: PressDay): Promise<ConceptBoard>;
}

/** A player's department as the board's: a Visitor (or anything unknown) reads CSE's */
export const conceptDept = (dept: string | undefined): ConceptDept => (CONCEPT_DEPTS as readonly string[]).includes(dept ?? '') ? (dept as ConceptDept) : 'CSE';

/** The day's concept per department: the list turns over one a day (the press day: 7 AM IST), every department on its own step */
export function selectBoard(file: ConceptFile, day: PressDay): ConceptBoard {
  const n = dayNumber(day);
  const board = {} as ConceptBoard;
  CONCEPT_DEPTS.forEach((id, i) => {
    const dept = file.departments.find((d) => d.id === id);
    if (!dept || !dept.concepts.length) throw new Error(`The concept file has nothing for ${id}`);
    const at = (((n + i * 3) % dept.concepts.length) + dept.concepts.length) % dept.concepts.length;
    board[id] = { day, dept: id, name: dept.name, concept: dept.concepts[at] };
  });
  return board;
}

/** Reads the JSON file that ships with the app. It loads on first use, so it never slows the first frame */
export class LocalConcepts implements ConceptRepository {
  async getBoard(day: PressDay): Promise<ConceptBoard> {
    const file = (await import('./concepts.json')).default as unknown as ConceptFile;
    return selectBoard(file, day);
  }
}
