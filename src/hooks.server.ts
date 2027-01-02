import { building } from '$app/environment';
import { auth } from '$lib/auth';
import { chooseLanguage, LANGUAGE_COOKIE } from '$lib/i18n/language';
import { svelteKitHandler } from 'better-auth/svelte-kit';

export async function handle({ event, resolve }) {
	const authSession = await auth.api.getSession({
		headers: event.request.headers
	});

	event.locals.user = authSession?.user ?? null;
	event.locals.session = authSession?.session ?? null;

	const { language, locale } = chooseLanguage(
		event.cookies.get(LANGUAGE_COOKIE),
		event.request.headers.get('accept-language')
	);
	event.locals.language = language;
	event.locals.locale = locale;

	return svelteKitHandler({
		event,
		resolve: (event) =>
			resolve(event, {
				transformPageChunk: ({ html }) => html.replace('%language%', language)
			}),
		auth,
		building
	});
}
