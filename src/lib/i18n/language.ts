export const languages = { en: 'English', pt: 'Português' } as const;
export type Language = keyof typeof languages;

export const LANGUAGE_COOKIE = 'pumppal-language';

const defaultLocales: Record<Language, string> = { en: 'en-US', pt: 'pt-PT' };

export const isLanguage = (value: unknown): value is Language =>
	typeof value === 'string' && Object.hasOwn(languages, value);

/** The locales a browser accepts, the most wanted first. */
function acceptedLocales(header: string | null) {
	return (header ?? '')
		.split(',')
		.map((entry) => {
			const [tag, ...parameters] = entry.trim().split(';');
			const quality = parameters.map((text) => /^\s*q=([\d.]+)$/.exec(text)?.[1]).find(Boolean);
			return { tag: tag.trim(), quality: quality === undefined ? 1 : Number(quality) };
		})
		.filter(({ tag, quality }) => /^[a-z]{2,3}(-[a-z\d]{2,8})*$/i.test(tag) && quality > 0)
		.sort((a, b) => b.quality - a.quality)
		.map(({ tag }) => tag);
}

const languageOf = (locale: string) => locale.split('-')[0].toLowerCase();

/**
 * The language the Athlete chose, or else the first one of the browser that PumpPal speaks. The
 * locale decides how dates and numbers look, so someone in the UK does not read American dates.
 */
export function chooseLanguage(chosen: string | undefined, acceptLanguage: string | null) {
	const accepted = acceptedLocales(acceptLanguage);
	const language: Language = isLanguage(chosen)
		? chosen
		: (accepted.map(languageOf).find(isLanguage) ?? 'en');
	// A bare "en" says nothing about dates.
	const locale = accepted.find((tag) => tag.includes('-') && languageOf(tag) === language);
	return { language, locale: supported(locale) ?? defaultLocales[language] };
}

function supported(locale: string | undefined) {
	try {
		return locale && Intl.DateTimeFormat.supportedLocalesOf(locale)[0];
	} catch {
		return undefined;
	}
}
