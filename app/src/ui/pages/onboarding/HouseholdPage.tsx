// SPDX-License-Identifier: GPL-3.0-only
// Onboarding step 1 of 2: people, pets, days to cover and the live target (artboard
// Onboarding-Household; docs/architecture.md 19 T7).
import { useIonRouter } from '@ionic/react';
import { useTranslation } from 'react-i18next';
import { ROUTES } from '../../../routes';
import { HouseholdFields } from './HouseholdFields';
import { OnboardingPage, PrimaryButton } from './OnboardingPage';
import { TargetFields } from './TargetFields';

export function HouseholdPage() {
  const { t } = useTranslation('onboarding');
  const router = useIonRouter();
  return (
    <OnboardingPage
      testId="page-household"
      step={1}
      backTo={ROUTES.welcome}
      title={t('household.title')}
      intro={t('household.intro')}
      action={
        <PrimaryButton
          testId="continue"
          onClick={() => router.push(ROUTES.onboardingPreferences, 'forward')}
        >
          {t('household.continue')}
        </PrimaryButton>
      }
    >
      <HouseholdFields />
      <TargetFields />
    </OnboardingPage>
  );
}
