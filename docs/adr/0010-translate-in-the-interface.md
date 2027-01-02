# Translate in the interface

PumpPal speaks English and Portuguese. Only the interface turns something into words. The domain answers with facts, such as `{ code: 'reached_load', sessions: 2, weight: 60, weightUnit: 'kg' }`, and the server answers with the English text or a text with values. So the domain and its tests never depend on a language, and nothing in a language is stored.

The English text is the key of the dictionary in `src/lib/i18n/portuguese.ts`. A text without a translation, or a value that is missing, does not compile. Another language is another dictionary with the same keys.

The language is the one the Athlete chose, which a cookie remembers, or else the first one of the browser that PumpPal speaks, or else English. The browser also decides the region, which sets how dates and numbers look.

Exercises that come with PumpPal keep their English name in the database and are translated when shown. They are found by either name. A Custom Exercise stays as the Athlete typed it. A known muscle group is stored under its English name, so that one group stays one group.

We rejected an i18n library, because two languages and one dictionary need about a hundred lines. We rejected codes instead of English keys, because the components would no longer say what the Athlete reads. We rejected a language in the address, because every page is private and has one reader. We rejected storing the choice with the account, because the sign-in page needs it too.
