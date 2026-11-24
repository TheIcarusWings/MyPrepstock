// SPDX-License-Identifier: GPL-3.0-only
// Settings > About (docs/architecture.md 11.5, 19 T12): version and build, the licence (GPL-3.0 with
// the app-store additional permission), the source code, the Open Food Facts attribution with its
// licences, and the list of third-party licences generated at build time (scripts/licenses.mjs).
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useServices } from '../../hooks/useServices';
import { CC_BY_SA_URL, EXCEPTION_URL, GPL_URL, SOURCE_URL } from './links';
import { Foot, Group, Row, Section, SettingsFrame } from './parts';

type Licences = ReadonlyArray<{ name: string; version: string; license: string; url: string }>;
type Loaded = { status: 'loading' } | { status: 'failed' } | { status: 'ready'; list: Licences };

/** The generated list is its own chunk: only this page asks for it. Offline: it is in the precache. */
function useThirdPartyLicences(): Loaded {
  const [state, setState] = useState<Loaded>({ status: 'loading' });
  useEffect(() => {
    let cancelled = false;
    import('virtual:third-party-licenses').then(
      (m) => {
        if (!cancelled) setState({ status: 'ready', list: m.default });
      },
      () => {
        if (!cancelled) setState({ status: 'failed' });
      },
    );
    return () => {
      cancelled = true;
    };
  }, []);
  return state;
}

export function AboutPage() {
  const { t } = useTranslation('settings');
  const { platform, off } = useServices();
  const { attribution } = off;
  const third = useThirdPartyLicences();

  return (
    <SettingsFrame testId="page-about" title={t('about.title')} back>
      <Section title={t('about.licenceSection')}>
        <Group>
          <p className="mp-set-p" data-testid="licence-text">
            {t('about.licenceBody')}
          </p>
          <Row
            title={t('about.licenceRead')}
            detail="GPL-3.0-only"
            href={GPL_URL}
            testId="licence-gpl"
          />
          <p className="mp-set-p" data-testid="exception-text">
            <strong>{t('about.exceptionTitle')}.</strong> {t('about.exceptionBody')}
          </p>
          <Row title={t('about.exceptionRead')} href={EXCEPTION_URL} testId="licence-exception" />
        </Group>
      </Section>

      <Section title={t('about.sourceSection')}>
        <Group>
          <Row
            title={t('about.sourceOpen')}
            detail={SOURCE_URL.replace('https://', '')}
            href={SOURCE_URL}
            testId="about-source"
          />
        </Group>
      </Section>

      <Section title={t('about.offSection')}>
        <Group testId="off-attribution">
          <p className="mp-set-p">{t('about.offBody')}</p>
          <Row
            title={t('about.offSite')}
            detail={attribution.url}
            href={attribution.url}
            testId="off-site"
          />
          <Row
            title={t('about.offDatabase', { name: attribution.databaseLicence.name })}
            href={attribution.databaseLicence.url}
            testId="off-odbl"
          />
          <Row
            title={t('about.offContents', { name: attribution.contentsLicence.name })}
            href={attribution.contentsLicence.url}
            testId="off-dbcl"
          />
          <Row title={t('about.offImages')} href={CC_BY_SA_URL} testId="off-ccbysa" />
          <Row title={t('about.offTerms')} href={attribution.termsUrl} testId="off-terms" />
        </Group>
      </Section>

      <Section title={t('about.versionSection')}>
        <Group>
          <Row
            title={t('about.version')}
            value={platform.appVersion}
            valueRight
            testId="about-version"
          />
          <Row
            title={t('about.build')}
            value={platform.buildNumber}
            valueRight
            testId="about-build"
          />
        </Group>
      </Section>

      <Section title={t('about.thirdSection')}>
        <p className="mp-onb-foot">{t('about.thirdIntro')}</p>
        {third.status === 'loading' && <Foot>{t('about.thirdLoading')}</Foot>}
        {third.status === 'failed' && <Foot>{t('about.thirdFailed')}</Foot>}
        {third.status === 'ready' && (
          <>
            <Foot testId="licence-count">
              {t('about.thirdCount', { count: third.list.length })}
            </Foot>
            <div className="mp-onb-grp mp-set-lic" data-testid="licence-list">
              {third.list.map((entry) => (
                <Row
                  key={`${entry.name}@${entry.version}`}
                  title={entry.version ? `${entry.name} ${entry.version}` : entry.name}
                  detail={entry.license}
                  href={entry.url}
                  testId="licence-row"
                />
              ))}
            </div>
          </>
        )}
      </Section>
    </SettingsFrame>
  );
}
