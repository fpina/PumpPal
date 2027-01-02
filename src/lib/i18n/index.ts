import type { SetPerformance } from '$lib/training/domain/set-performance';
import { normalizeName } from '$lib/training/domain/exercise-catalog';
import { formatWorkoutDate } from '$lib/workout-date';
import { getContext, setContext } from 'svelte';
import type { Language } from './language';
import type { Message, Pattern, Text, Values } from './message';
import { portuguese, portugueseExercises, portugueseMuscleGroups } from './portuguese';

export { message, say, type Message, type Text } from './message';

const dictionaries: Record<Language, Record<string, string>> = { en: {}, pt: portuguese };
const exerciseNames: Record<Language, Record<string, string>> = { en: {}, pt: portugueseExercises };
const muscleGroups: Record<Language, Record<string, string>> = {
	en: {},
	pt: portugueseMuscleGroups
};

const lookUp = (words: Record<string, string>, text: string) =>
	Object.hasOwn(words, text) ? words[text] : text;

/** Everything that depends on the language: texts, numbers, dates, and names. */
export function createI18n(language: Language, locale: string) {
	const plainNumber = new Intl.NumberFormat(locale, {
		useGrouping: false,
		maximumFractionDigits: 2
	});

	function t(text: Text | Message): string;
	function t<P extends Pattern>(text: P, values: Values<P>): string;
	function t(text: string | Message, values: Message['values'] = {}): string {
		if (typeof text !== 'string') return t(text.text as Pattern, text.values as never);
		return lookUp(dictionaries[language], text).replace(/\{(\w+)\}/g, (placeholder, name) => {
			const value = values[name];
			if (value === undefined) return placeholder;
			if (typeof value === 'number') return plainNumber.format(value);
			return typeof value === 'string' ? value : t(value);
		});
	}

	return {
		language,
		locale,
		t,
		/** A number with at most this many decimals, and with thousands set apart. */
		number: (value: number, decimals = value !== 0 && Math.abs(value) < 10 ? 1 : 0) =>
			new Intl.NumberFormat(locale, { maximumFractionDigits: decimals }).format(value),
		date: (workoutDate: string, monthStyle?: 'short' | 'long') =>
			formatWorkoutDate(workoutDate, locale, monthStyle),
		/** The name of a workout, or one made from its Workout Date while it has none. */
		workoutTitle({ name, date }: { name: string | null; date: string }) {
			if (name?.trim()) return name.trim();
			const weekday = new Intl.DateTimeFormat(locale, { timeZone: 'UTC', weekday: 'long' });
			return t('{weekday} workout', { weekday: weekday.format(new Date(`${date}T00:00:00Z`)) });
		},
		/** Such as "8 × 60 kg". */
		set: ({ reps, weight, weightUnit }: SetPerformance) =>
			weight === null
				? t('{reps} × Bodyweight', { reps })
				: t('{reps} × {weight} {unit}', { reps, weight, unit: weightUnit }),
		/** What an exercise is called. A name that an Athlete made up stays as it is. */
		exercise: (name: string) => lookUp(exerciseNames[language], name),
		muscleGroup(name: string) {
			const known = Object.keys(muscleGroups[language]);
			const group = known.find((group) => normalizeName(group) === normalizeName(name));
			return group ? muscleGroups[language][group] : name;
		}
	};
}

export type I18n = ReturnType<typeof createI18n>;

export const english = createI18n('en', 'en-US');

const KEY = Symbol('i18n');

export const provideI18n = (i18n: I18n) => setContext(KEY, i18n);

/** Call it while a component is being created. */
export const useI18n = () => getContext<I18n | undefined>(KEY) ?? english;
