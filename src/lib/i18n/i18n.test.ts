import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createI18n, english } from '.';
import { chooseLanguage } from './language';
import { storedMuscleGroup } from './muscle-group';
import { portuguese, portugueseExercises } from './portuguese';

const pt = createI18n('pt', 'pt-PT');

describe('the Portuguese dictionary', () => {
	const placeholders = (text: string) => [...new Set(text.match(/\{\w+\}/g))].sort();

	it('uses every value of the English text, and no other', () => {
		for (const [text, translation] of Object.entries(portuguese)) {
			expect(placeholders(translation), text).toEqual(placeholders(text));
		}
	});

	it('names every exercise that comes with PumpPal, each differently', () => {
		const migration = readFileSync('drizzle/0017_common-catalog-exercises.sql', 'utf8');
		const names = [...migration.matchAll(/\('((?:[^']|'')+)'/g)].map(([, name]) => name);
		expect(names.length).toBeGreaterThan(30);
		for (const name of names) expect(portugueseExercises).toHaveProperty([name]);
		const translations = Object.values(portugueseExercises);
		expect(new Set(translations).size).toBe(translations.length);
	});
});

describe('texts', () => {
	it('fills in values and writes numbers the way of the language', () => {
		const set = { reps: 8, weight: 1062.5, weightUnit: 'kg' } as const;
		expect(english.set(set)).toBe('8 × 1062.5 kg');
		expect(pt.set(set)).toBe('8 × 1062,5 kg');
		expect(pt.set({ ...set, weight: null })).toBe('8 × peso corporal');
		expect(pt.t('Target {set}', { set: '8 × 60 kg' })).toBe('Objetivo 8 × 60 kg');
	});

	it('shows what an Athlete typed as it is', () => {
		expect(pt.t('Train again: {name}', { name: '{name} $& Push' })).toBe(
			'Treinar outra vez: {name} $& Push'
		);
		expect(pt.exercise('My lunge')).toBe('My lunge');
		expect(pt.exercise('constructor')).toBe('constructor');
		expect(pt.muscleGroup('Neck')).toBe('Neck');
	});

	it('names a workout after its day until it has a name', () => {
		expect(english.workoutTitle({ name: null, date: '2026-07-08' })).toBe('Wednesday workout');
		expect(english.workoutTitle({ name: '  ', date: '2026-07-09' })).toBe('Thursday workout');
		expect(english.workoutTitle({ name: 'Push', date: '2026-07-08' })).toBe('Push');
		expect(pt.workoutTitle({ name: null, date: '2026-07-08' })).toBe('Treino de quarta-feira');
	});

	it('keeps a muscle group one group in both languages', () => {
		expect(pt.muscleGroup('legs')).toBe('Pernas');
		expect(storedMuscleGroup(' pernas')).toBe('Legs');
		expect(storedMuscleGroup('Legs')).toBe('Legs');
		expect(storedMuscleGroup('Antebraço')).toBe('Antebraço');
	});
});

describe('choosing a language', () => {
	it.each([
		['nothing is known', undefined, null, 'en', 'en-US'],
		['the browser is Portuguese', undefined, 'pt-PT,pt;q=0.9,en;q=0.8', 'pt', 'pt-PT'],
		['the browser is Brazilian', undefined, 'pt-BR,pt;q=0.9', 'pt', 'pt-BR'],
		['the browser names no region', undefined, 'pt', 'pt', 'pt-PT'],
		['the browser is British', undefined, 'en-GB,en;q=0.9', 'en', 'en-GB'],
		['another language comes first', undefined, 'fr-FR,pt-PT;q=0.8,en;q=0.9', 'en', 'en-US'],
		['a language is refused', undefined, 'pt;q=0,en', 'en', 'en-US'],
		['the Athlete chose one', 'pt', 'en-GB,en;q=0.9', 'pt', 'pt-PT'],
		['the cookie makes no sense', 'toString', 'pt-PT', 'pt', 'pt-PT'],
		['the header makes no sense', undefined, ';;q=x, *, en-!!, pt-PT;q=1.2.3', 'en', 'en-US']
	])('when %s', (_, chosen, header, language, locale) => {
		expect(chooseLanguage(chosen, header)).toEqual({ language, locale });
	});
});
