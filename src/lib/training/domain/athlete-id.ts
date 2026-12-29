declare const brand: unique symbol;

/** Identifies the Athlete a command or query acts for. Never an unverified string. */
export type AthleteId = string & { readonly [brand]: 'AthleteId' };

/** Translates an authenticated identity. Call this only where that identity is established. */
export function athleteId(authenticatedUserId: string) {
	if (!authenticatedUserId) throw new Error('An Athlete identity cannot be empty.');
	return authenticatedUserId as AthleteId;
}
