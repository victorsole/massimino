import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { parse } from 'yaml';
import { describe, expect, it } from 'vitest';
import { conceptsIn, exerciseConcepts, LIST_IDS, LISTS, vocabularyUri, type ListId } from './index';
import { familyOf } from './family';
import { choicesFor, hasTerm, namesOneOf } from './terms';

const schema = readFileSync('prisma/schema.prisma', 'utf8');
const model = parse(readFileSync('ontology/source/model.yaml', 'utf8'));
const block = (kind: 'enum' | 'model', name: string) => schema.match(new RegExp(`^${kind} ${name} \\{([\\s\\S]*?)^\\}`, 'm'))?.[1];
const enumValues = (name: string) => [...block('enum', name)!.matchAll(/^\s+([A-Z0-9_]+)\b/gm)].map((m) => m[1]!);
const family = (name: string) => familyOf(name, LISTS['exercise-families']);
const exercise = (name: string, muscleGroups: string[] = [], equipment: string[] = []) => exerciseConcepts({ name, muscleGroups, equipment });

describe('the source', () => {
  it('is correct, and the published files come from it', () => {
    expect(() => execFileSync('node', ['scripts/ontology/build.mjs', '--check'], { stdio: 'pipe' })).not.toThrow();
  });
  it('gives every concept its own address', () => {
    const all = LIST_IDS.flatMap((list) => LISTS[list].terms.map((c) => vocabularyUri(list, c.id)));
    expect(new Set(all).size).toBe(all.length);
    expect(all).toContain('https://massimino.fitness/vocabulary/muscles/quadriceps');
  });
  it('names only tables and columns that the database has', () => {
    for (const { table } of Object.values<any>(model.classes)) expect(block('model', table), table).toBeDefined();
    const columns = [...Object.values<any>(model.relations), ...Object.values<any>(model.values)].flatMap((r) => r.column?.split(', ') ?? []);
    expect(columns.length).toBeGreaterThan(20);
    for (const column of columns) {
      const [table, field] = column.replace(/ \(.*/, '').split('.');
      expect(block('model', table), table).toBeDefined();
      if (field) expect(block('model', table), column).toMatch(new RegExp(`^\\s+${field}\\s`, 'm'));
    }
  });
  it('has a concept for every choice stored in the database', () => {
    const lists: [string, ...ListId[]][] = [
      ['SetType', 'set-methods'], ['IntensityTechnique', 'set-methods'], ['PhaseType', 'programming', 'goals'], ['ProgressionStrategy', 'programming'],
      ['MovementPattern', 'movement-patterns'], ['AthleteDiscipline', 'disciplines'], ['IntensityType', 'measures'],
    ];
    const missing = lists.flatMap(([name, ...among]) => enumValues(name).filter((v) => !among.some((list) => LISTS[list].find(v))).map((v) => `${name}.${v}`));
    // A phase is stored either as a kind of phase (deload) or as its aim (strength).
    // "Custom" says that there is no known strategy
    expect(missing).toEqual(['ProgressionStrategy.CUSTOM']);
  });
});

describe('one meaning, many names', () => {
  it('finds a muscle in every spelling', () => {
    for (const name of ['Quads', 'quadriceps', 'QUADRICEPS', 'quad']) expect(LISTS.muscles.find(name)?.id).toBe('quadriceps');
    expect(LISTS.muscles.find('Biceps Femoris')?.id).not.toBe('biceps');
    expect(LISTS.muscles.up(LISTS.muscles.find('Biceps Femoris')!.id)).toContain('hamstrings');
    expect(LISTS.muscles.find('elbow grease')).toBeUndefined();
  });
  it('offers each thing once in a filter and finds what is under it', () => {
    expect(choicesFor('equipment', ['body_only', 'Bodyweight', 'Dumbbell', 'dumbbells']).map((c) => c.label)).toEqual(['Bodyweight', 'Dumbbell']);
    expect(hasTerm('muscle', ['Gluteus Maximus'], 'glutes')).toBe(true);
    expect(hasTerm('muscle', ['glutes'], 'gluteus maximus')).toBe(false);
    expect(namesOneOf('pecs', ['chest'])).toBe(true);
    expect(namesOneOf('zzz', ['chest'])).toBe(false);
  });
  it('reads the terms in a question', () => {
    expect(conceptsIn('Is an RDL good for my hamstrings?').map((c) => c.concept.id).sort()).toEqual(['hamstrings', 'romanian-deadlift']);
    expect(conceptsIn('How are you today?')).toEqual([]);
  });
});

describe('the family of an exercise', () => {
  it.each([
    ['Barbell Incline Bench Press - Medium Grip', 'incline-bench-press'],
    ['Hammer Grip Incline DB Bench Press', 'incline-bench-press'],
    ['Front Barbell Squat', 'front-squat'],
    ['Stiff-Legged Barbell Deadlift', 'romanian-deadlift'],
    ['Upright Cable Row', 'upright-row'],
    ['Reverse Machine Flyes', 'rear-delt-fly'],
    ['Glute Kickback', 'glute-kickback'],
    ['Tricep Dumbbell Kickback', 'triceps-extension'],
  ])('%s: %s', (name, id) => expect(family(name)).toBe(id));
  it.each(['Chin To Chest Stretch', 'Calves-SMR', 'Holman Weighted Lunge Jump with Chest Press', 'Squat to Overhead Press', 'Medicine Ball Full Twist'])('says nothing about %s', (name) =>
    expect(family(name)).toBeUndefined());
  it('takes the movement from the family', () => {
    expect(exercise('Romanian Deadlift', ['hamstrings', 'glutes'], ['barbell'])).toEqual({
      muscles: ['hamstrings', 'glutes'], body_areas: [], equipment: ['barbell'], family: 'romanian-deadlift', movement_pattern: 'hinge',
    });
  });
});
