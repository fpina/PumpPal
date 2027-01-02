import type { auth } from '$lib/auth';
import type { Language } from '$lib/i18n/language';

declare global {
	namespace App {
		interface Locals {
			language: Language;
			/** How dates and numbers look. */
			locale: string;
			session: typeof auth.$Infer.Session.session | null;
			user: typeof auth.$Infer.Session.user | null;
		}
	}
}

export {};
