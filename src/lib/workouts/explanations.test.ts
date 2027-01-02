import { createI18n } from '$lib/i18n';
import type { SetComparison } from '$lib/training/domain/set-performance';
import type { SuggestionReason } from '$lib/training/domain/target-suggestion';
import { describe, expect, it } from 'vitest';
import { comparisonLabel, suggestionReason } from './explanations';

const english = createI18n('en', 'en-US');
const portuguese = createI18n('pt', 'pt-PT');

describe('explaining a set', () => {
	it.each<[SetComparison, string, string]>([
		[{ direction: 'same', change: 'none' }, 'Same as last time', 'Igual à última vez'],
		[{ direction: 'down', change: 'no_reps' }, 'No reps this time', 'Sem repetições desta vez'],
		[{ direction: 'up', change: 'reps', amount: 1 }, 'Up 1 rep', 'Mais 1 repetição'],
		[{ direction: 'up', change: 'reps', amount: 2 }, 'Up 2 reps', 'Mais 2 repetições'],
		[{ direction: 'down', change: 'reps', amount: 1 }, 'Down 1 rep', 'Menos 1 repetição'],
		[{ direction: 'down', change: 'reps', amount: 3 }, 'Down 3 reps', 'Menos 3 repetições'],
		[
			{ direction: 'up', change: 'load', amount: 2.5, weightUnit: 'kg' },
			'Up 2.5 kg',
			'Mais 2,5 kg'
		],
		[{ direction: 'down', change: 'load', amount: 5, weightUnit: 'lb' }, 'Down 5 lb', 'Menos 5 lb'],
		[
			{ direction: 'up', change: 'estimated_max', amount: 6.3, weightUnit: 'kg' },
			'Est. max up 6.3 kg',
			'Máx. est. mais 6,3 kg'
		]
	])('compares it with the last time: %j', (comparison, en, pt) => {
		expect(english.t(comparisonLabel(comparison))).toBe(en);
		expect(portuguese.t(comparisonLabel(comparison))).toBe(pt);
	});
});

describe('explaining a Target Suggestion', () => {
	const load = { weight: 47.5, weightUnit: 'kg' } as const;

	it.each<[SuggestionReason, string, string]>([
		[
			{ code: 'reached_load', sessions: 2, ...load },
			'All target reps completed twice at 47.5 kg.',
			'Cumpriste todas as repetições duas vezes com 47,5 kg.'
		],
		[
			{ code: 'reached_load', sessions: 3, ...load },
			'All target reps completed 3 times at 47.5 kg.',
			'Cumpriste todas as repetições 3 vezes com 47,5 kg.'
		],
		[
			{ code: 'reached_step_too_large', sessions: 2, step: 2.5, maxLoadIncrease: 0.05, ...load },
			'All target reps completed twice at 47.5 kg. Add a rep first: 2.5 kg more would be over 5%.',
			'Cumpriste todas as repetições duas vezes com 47,5 kg. Junta primeiro uma repetição: mais 2,5 kg seria acima de 5%.'
		],
		[
			{ code: 'reached_bodyweight', sessions: 2 },
			'All target reps completed twice.',
			'Cumpriste todas as repetições duas vezes.'
		],
		[
			{ code: 'reached_max_reps', sessions: 2, maxReps: 15 },
			'All target reps completed twice. PumpPal adds no reps beyond 15, so more load is your call.',
			'Cumpriste todas as repetições duas vezes. O PumpPal não passa das 15 repetições, por isso subir a carga é contigo.'
		],
		[
			{ code: 'reached_too_few_times', sessions: 1 },
			'All target reps completed once. Repeat it before adding more.',
			'Cumpriste todas as repetições uma vez. Repete antes de subires.'
		],
		[
			{ code: 'missed_less_load', sessions: 2, backOff: 0.1 },
			'Sets fell short of the target twice in a row, so take about 10% off and build up again.',
			'As séries ficaram abaixo do objetivo duas vezes seguidas, por isso tira cerca de 10% e volta a subir.'
		],
		[
			{ code: 'missed_fewer_reps', sessions: 2 },
			'Sets fell short of the target twice in a row, so aim for fewer reps.',
			'As séries ficaram abaixo do objetivo duas vezes seguidas, por isso aponta para menos repetições.'
		],
		[
			{ code: 'missed_at_minimum', sessions: 2 },
			'Sets fell short of the target twice in a row. Stay here for now.',
			'As séries ficaram abaixo do objetivo duas vezes seguidas. Fica aqui por agora.'
		],
		[
			{ code: 'missed_once' },
			'Some sets fell short of the target last time, so stay here.',
			'Algumas séries ficaram abaixo do objetivo na última vez, por isso mantém.'
		],
		[
			{ code: 'too_few_sessions', sessions: 0, needed: 2, recentDays: 42 },
			'Finish 2 workouts with recorded sets of this exercise within 6 weeks to get one. So far: 0.',
			'Para teres um, termina 2 treinos com séries registadas deste exercício em 6 semanas. Até agora: 0.'
		],
		[
			{ code: 'mixed_rep_targets' },
			'Your heaviest sets had different rep targets, so there is no single one to build on.',
			'As tuas séries mais pesadas tinham repetições diferentes, por isso não há um só objetivo de onde partir.'
		],
		[
			{ code: 'mixed_loads' },
			'Recent workouts mix bodyweight and added load, so they cannot be compared.',
			'Os treinos recentes misturam peso corporal e carga, por isso não se podem comparar.'
		]
	])('says why: %j', (reason, en, pt) => {
		expect(english.t(suggestionReason(reason))).toBe(en);
		expect(portuguese.t(suggestionReason(reason))).toBe(pt);
	});
});
