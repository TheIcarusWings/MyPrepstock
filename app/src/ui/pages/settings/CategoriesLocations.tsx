// SPDX-License-Identifier: GPL-3.0-only
// The Categories and Locations sub-pages (docs/architecture.md 4.4, 4.5, E7). Custom ones can be
// added, renamed and deleted; built-in categories can only be renamed; a built-in location can be
// renamed or deleted like any other. A location with batches offers "Move its N batches to…" first.
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useCategories, useInventory, useLocations } from '../../hooks/useInventory';
import { useOperations, useRepositories } from '../../hooks/useOperations';
import { useServices } from '../../hooks/useServices';
import { categoryName, locationName } from '../item/format';
import { ChoiceSheet } from '../onboarding/ChoiceSheet';
import { NamedListPage, type NamedItem } from './NamedList';
import { DialogButton, Overlay } from './parts';

export function CategoriesPage() {
  const { t } = useTranslation(['settings', 'common', 'categories']);
  const categories = useCategories();
  const snapshot = useInventory();
  const repos = useRepositories();
  const { platform } = useServices();
  const [pending, setPending] = useState<NamedItem | null>(null);
  const [error, setError] = useState<string | null>(null);

  const items: NamedItem[] | undefined = categories?.map((c) => ({
    id: c.id,
    name: categoryName(c),
    tag: c.builtIn ? t('settings:categories.builtIn') : undefined,
    deletable: !c.builtIn,
  }));
  const used = pending
    ? (snapshot?.products ?? []).filter((p) => p.categoryId === pending.id).length
    : 0;

  const remove = async () => {
    if (!pending) return;
    platform.haptic('warning');
    try {
      await repos.categories.remove(pending.id);
      setError(null);
    } catch {
      setError(t('settings:list.errorFailed'));
    }
    setPending(null);
  };

  return (
    <NamedListPage
      testId="page-settings-categories"
      title={t('settings:categories.title')}
      foot={t('settings:categories.foot')}
      items={items}
      error={error}
      labels={{
        add: t('settings:categories.add'),
        addTitle: t('settings:categories.addTitle'),
        renameTitle: t('settings:categories.renameTitle'),
      }}
      onAdd={async (name) => {
        await repos.categories.create(name);
      }}
      onRename={async (id, name) => {
        await repos.categories.rename(id, name);
      }}
      onDelete={setPending}
    >
      {pending && (
        <Overlay
          kind="alert"
          title={t('settings:categories.deleteTitle', { name: pending.name })}
          onClose={() => setPending(null)}
          testId="delete-category"
        >
          <p className="mp-set-body">{t('settings:categories.deleteBody', { count: used })}</p>
          <DialogButton variant="tonal" onClick={() => setPending(null)}>
            {t('common:actions.cancel')}
          </DialogButton>
          <DialogButton variant="danger" testId="delete-category-yes" onClick={() => void remove()}>
            {t('settings:categories.deleteAction')}
          </DialogButton>
        </Overlay>
      )}
    </NamedListPage>
  );
}

export function LocationsPage() {
  const { t } = useTranslation(['settings', 'common', 'locations']);
  const locations = useLocations();
  const snapshot = useInventory();
  const repos = useRepositories();
  const ops = useOperations();
  const { platform } = useServices();
  const [pending, setPending] = useState<NamedItem | null>(null);
  const [error, setError] = useState<string | null>(null);

  const items: NamedItem[] | undefined = locations?.map((l) => ({
    id: l.id,
    name: locationName(l),
    deletable: true,
  }));
  const batchCount = pending
    ? (snapshot?.batches ?? []).filter((b) => b.locationId === pending.id).length
    : 0;
  const others = (items ?? []).filter((i) => i.id !== pending?.id);

  const finish = async (destinationId: string | null) => {
    if (!pending) return;
    platform.haptic('warning');
    try {
      // E7: the batches move first (one transaction), then the emptied location goes.
      if (destinationId !== null) await ops.moveAllBatches(pending.id, destinationId);
      await repos.locations.remove(pending.id);
      setError(null);
    } catch {
      setError(t('settings:list.errorFailed'));
    }
    setPending(null);
  };

  return (
    <NamedListPage
      testId="page-settings-locations"
      title={t('settings:locations.title')}
      foot={t('settings:locations.foot')}
      items={items}
      error={error}
      labels={{
        add: t('settings:locations.add'),
        addTitle: t('settings:locations.addTitle'),
        renameTitle: t('settings:locations.renameTitle'),
      }}
      onAdd={async (name) => {
        await repos.locations.create(name);
      }}
      onRename={async (id, name) => {
        await repos.locations.rename(id, name);
      }}
      onDelete={setPending}
    >
      {pending && batchCount === 0 && (
        <Overlay
          kind="alert"
          title={t('settings:locations.deleteTitle', { name: pending.name })}
          onClose={() => setPending(null)}
          testId="delete-location"
        >
          <p className="mp-set-body">{t('settings:locations.deleteBody')}</p>
          <DialogButton variant="tonal" onClick={() => setPending(null)}>
            {t('common:actions.cancel')}
          </DialogButton>
          <DialogButton
            variant="danger"
            testId="delete-location-yes"
            onClick={() => void finish(null)}
          >
            {t('settings:locations.deleteAction')}
          </DialogButton>
        </Overlay>
      )}
      {pending && batchCount > 0 && others.length > 0 && (
        <ChoiceSheet
          title={t('settings:locations.moveTitle', { count: batchCount })}
          cancelLabel={t('common:actions.cancel')}
          choices={others.map((o) => ({ value: o.id, label: o.name }))}
          selected=""
          onClose={() => setPending(null)}
          onChoose={(id) => void finish(id)}
        />
      )}
      {pending && batchCount > 0 && others.length === 0 && (
        <Overlay
          title={t('settings:locations.moveTitle', { count: batchCount })}
          onClose={() => setPending(null)}
          testId="move-nowhere"
        >
          <p className="mp-set-body">{t('settings:locations.moveNowhere')}</p>
          <DialogButton variant="tonal" onClick={() => setPending(null)}>
            {t('common:actions.cancel')}
          </DialogButton>
        </Overlay>
      )}
    </NamedListPage>
  );
}
