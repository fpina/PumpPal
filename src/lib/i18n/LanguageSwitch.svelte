<script lang="ts">
	import { page } from '$app/state';
	import { useI18n } from '$lib/i18n';
	import { languages } from './language';

	const { t, language } = useI18n();
</script>

<!--
@component
Changes the language of the whole interface. A plain form, so that the page loads again in the new
language.
-->
<form method="POST" action="/language" aria-label={t('Language')}>
	<input type="hidden" name="from" value={page.url.pathname + page.url.search} />
	{#each Object.entries(languages) as [code, name] (code)}
		<button
			type="submit"
			name="language"
			value={code}
			lang={code}
			aria-current={code === language ? 'true' : undefined}>{name}</button
		>
	{/each}
</form>

<style>
	form {
		display: flex;
		justify-content: center;
		gap: 0.25rem;
	}
	button {
		min-height: 2.75rem;
		padding: 0 0.9rem;
		color: #82958c;
		font-size: 0.8rem;
		font-weight: 700;
	}
	button:hover {
		color: white;
	}
	button[aria-current] {
		color: var(--lime);
	}
</style>
