// SPDX-License-Identifier: GPL-3.0-only
// Welcome (artboard Main; docs/architecture.md 11.5, 13.3, 19 T7). The start-up gate routes here
// while `settings.onboardingCompletedAt` is null. One promise per line and a single primary action:
// there is no account to sign in to.
import { IonContent, IonFooter, IonPage, useIonRouter } from '@ionic/react';
import { useEffect, useRef, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { ROUTES } from '../../../routes';
import { useLayout } from '../../hooks/useLayout';
import { ImageSlot } from '../../illustrations/ImageSlot';
import { UndoToast } from '../../components/UndoToast';
import { setWipeNotice, subscribeWipeNotice, wipeNotice } from '../settings/wipeNotice';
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
  const desktop = useLayout() !== 'compact';
  const start = () => router.push(ROUTES.onboardingHousehold, 'forward');
  const startButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (desktop) startButton.current?.focus({ preventScroll: true });
  }, [desktop]);
  // After "Delete all data": what it could not remove (the gate shows Welcome before the last step).
  const notice = useSyncExternalStore(subscribeWipeNotice, wipeNotice, wipeNotice);
  const noticeToast = notice && (
    <UndoToast
      key={notice}
      message={t('onboarding:welcome.wipeReaderFailed')}
      tick={false}
      duration={10_000}
      onDismiss={() => setWipeNotice(null)}
    />
  );

  if (desktop) {
    // docs/design/desktop-web.md §4.7 (artboard 43): copy left, the hero photo right in a 4:5 frame,
    // one block centred both ways; the button is as wide as its label and has initial focus.
    return (
      <IonPage data-testid="page-welcome" className="mp-onb-page">
        <IonContent className="mp-onb-content">
          <div className="mp-onb mp-onb-welcome mp-onb-desk">
            <div className="mp-onb-desk__copy">
              <div className="mp-onb-brand">
                <span className="mp-onb-brand__mark">
                  <BrandGlyph />
                </span>
                <span className="mp-onb-brand__name">{t('common:appName')}</span>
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
              <div className="mp-onb-desk__start">
                <button
                  type="button"
                  className="mp-onb-btn"
                  data-testid="get-started"
                  onClick={start}
                  ref={startButton}
                >
                  <span>{t('onboarding:welcome.start')}</span>
                </button>
                <p className="mp-onb-caption">{t('onboarding:welcome.footer')}</p>
              </div>
            </div>
            <div className="mp-onb-desk__hero">
              <ImageSlot id="goBag" size="hero" frame="portrait" />
            </div>
          </div>
        </IonContent>
        {noticeToast}
      </IonPage>
    );
  }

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
      {noticeToast}
    </IonPage>
  );
}
