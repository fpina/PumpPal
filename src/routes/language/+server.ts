import { isLanguage, LANGUAGE_COOKIE } from '$lib/i18n/language';
import { redirect } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

/** Remembers the chosen language and goes back to the page it was chosen on. */
export const POST: RequestHandler = async ({ request, cookies, url }) => {
	const form = await request.formData();
	const language = form.get('language');
	if (isLanguage(language)) {
		cookies.set(LANGUAGE_COOKIE, language, {
			path: '/',
			maxAge: 31_536_000,
			sameSite: 'lax',
			secure: url.protocol === 'https:'
		});
	}
	redirect(303, localPath(String(form.get('from') ?? '/'), url.origin));
};

/** Never leads to another site, whatever the form says. */
function localPath(address: string, origin: string) {
	if (!URL.canParse(address, origin)) return '/';
	const target = new URL(address, origin);
	return target.origin === origin ? target.pathname + target.search : '/';
}
