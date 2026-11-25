// SPDX-License-Identifier: GPL-3.0-only
// The language picker rows, shared by onboarding Preferences and Settings (docs/architecture.md
// 14.1): every language this build offers, each by its native name (never translated), with a
// dev-only "(untranslated)" mark on English placeholder locales.
import { LANGUAGE_INFO, type Language } from '../../../domain/languages';
import { languageChoices } from '../../../i18n';
import type { Choice } from './ChoiceSheet';

/** "Deutsch", "Русский": the name a language row shows. */
export function languageName(language: Language): string {
  return LANGUAGE_INFO[language].nativeName;
}

export function languageSheetChoices(untranslatedMark: string): Choice[] {
  return languageChoices().map((c) => ({
    value: c.value,
    label: c.untranslated ? `${c.nativeName} ${untranslatedMark}` : c.nativeName,
    lang: c.value,
  }));
}
