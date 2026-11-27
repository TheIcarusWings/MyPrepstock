// SPDX-License-Identifier: GPL-3.0-only
// The Categories sub-page (docs/architecture.md 4.4). Custom ones can be added, renamed and deleted;
// built-in categories can only be renamed. Locations and go-bags: LocationsBags.tsx (go-bag G 8.3).
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useCategories, useInventory } from '../../hooks/useInventory';
import { useRepositories } from '../../hooks/useOperations';
import { useServices } from '../../hooks/useServices';
import { categoryName } from '../item/format';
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
