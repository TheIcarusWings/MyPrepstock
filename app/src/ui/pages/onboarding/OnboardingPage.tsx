// SPDX-License-Identifier: GPL-3.0-only
// The frame of the two setup steps (artboards Onboarding-Household, Onboarding-Preferences): a back
// button and "Step n of 2" in the bar, the large title, the scrolling content, and the primary
// action pinned to the bottom so it is always visible (docs/architecture.md 19, T7).
import { IonButtons, IonContent, IonFooter, IonHeader, IonPage, IonToolbar, useIonRouter } from '@ionic/react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { BackGlyph } from './icons';
import './onboarding.css';

export function PrimaryButton({
  children,
  onClick,
  testId,
}: {
  children: ReactNode;
  onClick: () => void;
  testId?: string;
}) {
  return (
    <button type="button" className="mp-onb-btn" data-testid={testId} onClick={onClick}>
      <span>{children}</span>
    </button>
  );
}

export function OnboardingPage({
  testId,
  step,
  backTo,
  title,
  intro,
  action,
  children,
}: {
  testId: string;
  step: 1 | 2;
  /** Where Back goes when there is no history (a deep link or a reload). */
  backTo: string;
  title: string;
  intro: string;
  /** The pinned primary action. */
  action: ReactNode;
  children: ReactNode;
}) {
  const { t } = useTranslation(['onboarding', 'common']);
  const router = useIonRouter();
  const back = () => (router.canGoBack() ? router.goBack() : router.push(backTo, 'back'));
  return (
    <IonPage data-testid={testId} className="mp-onb-page">
      <IonHeader className="ion-no-border" translucent={false}>
        <IonToolbar className="mp-onb-toolbar">
          <IonButtons slot="start">
            <button type="button" className="mp-onb-nb" data-testid="onboarding-back" onClick={back}>
              <BackGlyph />
              <span className="mp-onb-nb__text">{t('common:actions.back')}</span>
            </button>
          </IonButtons>
          <span slot="end" className="mp-onb-step">
            {t('onboarding:step', { step, total: 2 })}
          </span>
        </IonToolbar>
      </IonHeader>
      <IonContent className="mp-onb-content">
        <div className="mp-onb">
          <div className="mp-onb-head">
            <h1 className="mp-onb-title">{title}</h1>
            <p className="mp-onb-intro">{intro}</p>
          </div>
          {children}
        </div>
      </IonContent>
      <IonFooter className="ion-no-border mp-onb-footer">
        <div className="mp-onb-bar">{action}</div>
      </IonFooter>
    </IonPage>
  );
}
