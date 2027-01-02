import type { portuguese } from './portuguese';

type Placeholders<T extends string> = T extends `${string}{${infer Name}}${infer Rest}`
	? Name | Placeholders<Rest>
	: never;

type Known = keyof typeof portuguese;

/** Something the interface can say as it is. */
export type Text = { [K in Known]: [Placeholders<K>] extends [never] ? K : never }[Known];
/** Something the interface can say once its `{placeholders}` have a value. */
export type Pattern = Exclude<Known, Text>;

/** A string is shown as it is. A `Message` is translated as well. */
type Value = string | number | Message;
export type Values<P extends Pattern> = Record<Placeholders<P>, Value>;

/**
 * What to tell the Athlete, before a language is chosen. The domain and the server answer with
 * this, or with a `Text`, and only the interface turns it into words.
 */
export interface Message {
	readonly text: Text | Pattern;
	readonly values: Readonly<Record<string, Value>>;
}

export function message(text: Text): Message;
export function message<P extends Pattern>(text: P, values: Values<P>): Message;
export function message(text: Text | Pattern, values: Message['values'] = {}): Message {
	return { text, values };
}

/** Marks a text that is shown somewhere else, so that one without a translation does not compile. */
export const say = (text: Text): Text => text;
