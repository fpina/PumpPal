import { describe, expect, it } from 'vitest';
import { createI18n, english } from '$lib/i18n';
import { isNewExercise, muscleGroups, searchExercises, withLabels } from './exercise-search';

const entries = [
	{ id: 1, name: 'Pull-up', muscleGroup: 'Back' },
	{ id: 2, name: 'Back squat', muscleGroup: 'Legs' },
	{ id: 3, name: 'Bench press', muscleGroup: 'Chest' },
	{ id: 4, name: 'My lunge', muscleGroup: 'legs' },
	{ id: 5, name: 'Sled', muscleGroup: null }
];
const catalog = withLabels(entries, english);
const find = (query: string, group?: string) =>
	searchExercises(catalog, query, group).map(({ id }) => id);

describe('searching the Exercise Catalog', () => {
	it('finds a name however it is typed, and keeps the order', () => {
		for (const query of ['pullup', 'Pull ups', ' pull-up ']) expect(find(query)).toEqual([1]);
		expect(find('SQUATS')).toEqual([2]);
		expect(find('press bench')).toEqual([3]);
		expect(find('back')).toEqual([1, 2]);
		expect(find('')).toEqual([1, 2, 3, 4, 5]);
		expect(find('row')).toEqual([]);
	});

	it('narrows to one muscle group, which is listed once', () => {
		expect(muscleGroups(catalog)).toEqual(['Back', 'Legs', 'Chest']);
		expect(find('', 'Legs')).toEqual([2, 4]);
		expect(find('squat', 'Chest')).toEqual([]);
	});

	it('offers to create only what is not there', () => {
		expect(isNewExercise(catalog, 'Bench')).toBe(true);
		for (const query of ['', 'b', '  BENCH   press ', 'chest']) {
			expect(isNewExercise(catalog, query)).toBe(false);
		}
	});

	it('knows the exercises in Portuguese and in English', () => {
		const catalog = withLabels(entries, createI18n('pt', 'pt-PT'));
		const find = (query: string) => searchExercises(catalog, query).map(({ id }) => id);
		for (const query of ['elevação', 'ELEVACOES', 'elevações', 'pull-up']) {
			expect(find(query)).toEqual([1]);
		}
		expect(find('supinos')).toEqual([3]);
		expect(find('pernas')).toEqual([2, 4]);
		for (const query of ['supino', 'Bench press', 'pernas']) {
			expect(isNewExercise(catalog, query)).toBe(false);
		}
		expect(isNewExercise(catalog, 'Supino com pausa')).toBe(true);
	});
});
