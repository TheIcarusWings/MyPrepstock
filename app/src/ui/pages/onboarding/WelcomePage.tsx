// SPDX-License-Identifier: GPL-3.0-only
// Welcome (artboard Main; docs/architecture.md 11.5, 13.3, 19 T7). The start-up gate routes here
// while `settings.onboardingCompletedAt` is null. One promise per line and a single primary action:
// there is no account to sign in to.
import { IonContent, IonFooter, IonPage, useIonRouter } from '@ionic/react';
import { useTranslation } from 'react-i18next';
import { ROUTES } from '../../../routes';
import { ImageSlot } from '../../illustrations/ImageSlot';
import { BrandGlyph, LockGlyph, NoAccountGlyph, OfflineGlyph } from './icons';
import { PrimaryButton } from './OnboardingPage';
import './onboarding.css';

const PROMISES = [
  { key: 'noAccount', Glyph: NoAccountGlyph },
  { key: 'offline', Glyph: OfflineGlyph },
  { key: 'private', Glyph: LockGlyph },
] as const;

export function WelcomePage() {
  const { t } = useTranslation(['onboarding', 'common']);
  const router = useIonRouter();
  return (
    <IonPage data-testid="page-welcome" className="mp-onb-page">
      <IonContent className="mp-onb-content">
        <div className="mp-onb mp-onb-welcome">
          <div className="mp-onb-brand">
            <span className="mp-onb-brand__mark">
              <BrandGlyph />
            </span>
            <span className="mp-onb-brand__name">{t('common:appName')}</span>
          </div>
          <div className="mp-onb-hero">
            <ImageSlot id="goBag" size="hero" />
          </div>
          <div className="mp-onb-pitch">
            <h1>{t('onboarding:welcome.title')}</h1>
            <p>{t('onboarding:welcome.body')}</p>
          </div>
          <ul className="mp-onb-promises">
            {PROMISES.map(({ key, Glyph }) => (
              <li key={key} className="mp-onb-promise">
                <Glyph />
                <p>
                  <strong>{t(`onboarding:welcome.${key}.lead`)}</strong> {t(`onboarding:welcome.${key}.rest`)}
                </p>
              </li>
            ))}
          </ul>
        </div>
      </IonContent>
      <IonFooter className="ion-no-border mp-onb-footer">
        <div className="mp-onb-bar mp-onb-bar--welcome">
          <PrimaryButton
            testId="get-started"
            onClick={() => router.push(ROUTES.onboardingHousehold, 'forward')}
          >
            {t('onboarding:welcome.start')}
          </PrimaryButton>
          <p className="mp-onb-caption">{t('onboarding:welcome.footer')}</p>
        </div>
      </IonFooter>
    </IonPage>
  );
}
