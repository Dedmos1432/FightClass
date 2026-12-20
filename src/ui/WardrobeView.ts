import { skinPreviewURL } from '../assets/deliveryAssets';
import { AD_SKINS, isAdSkin, PLAYER_SKINS, skinUnlocked, type PlayerSkin } from '../config/playerSkins';
import { inputSuspended } from '../input/VirtualInput';
import type { ExplorationView } from './ExplorationView';
import { icons } from './icons';

const SKINS = Object.keys(PLAYER_SKINS) as PlayerSkin[];

export function showWardrobe(view: ExplorationView, onSkinChanged: () => void): void {
  const { saves, ads } = view.services;
  if (view.hasDialog || inputSuspended()) return;
  const dialog = view.openDialog(`
    <div class="wardrobe-header">
      <h2 id="dialog-title">Скины</h2>
      <button type="button" class="icon-button" data-close aria-label="Закрыть выбор скина">${icons.close}</button>
    </div>
    <div class="wardrobe-grid">${SKINS.map(skin => `
      <article class="wardrobe-card" data-skin-id="${skin}">
        <div class="wardrobe-portrait"><img src="${skinPreviewURL(skin)}" alt=""></div>
        <div class="wardrobe-card-body">
          <h3>${PLAYER_SKINS[skin].name}</h3>
          <span class="wardrobe-progress"></span>
          <button type="button" class="button secondary" data-skin-action="${skin}"></button>
        </div>
      </article>`).join('')}
    </div>
    <p class="wardrobe-feedback" role="status"></p>
  `, 'wardrobe-dialog');
  if (!dialog) return;
  const feedback = dialog.querySelector<HTMLElement>('.wardrobe-feedback')!;
  const render = () => {
    const wardrobe = saves.wardrobe;
    for (const skin of SKINS) {
      const card = dialog.querySelector<HTMLElement>(`[data-skin-id="${skin}"]`)!;
      const status = card.querySelector<HTMLElement>('.wardrobe-progress')!;
      const button = card.querySelector<HTMLButtonElement>('button')!;
      const selected = wardrobe.equipped === skin;
      const unlocked = skinUnlocked(wardrobe, skin);
      card.dataset.equipped = String(selected);
      const label = selected ? 'Надет' : unlocked ? 'Надеть' : 'Смотреть рекламу';
      status.textContent = isAdSkin(skin)
        ? unlocked ? 'Открыт' : `${wardrobe.watched[skin]} / ${AD_SKINS[skin].videos} просмотров`
        : 'Базовый образ';
      button.textContent = label;
      button.setAttribute('aria-label', `${label} · ${PLAYER_SKINS[skin].name}`);
      button.disabled = selected || (!unlocked && !ads.available);
    }
  };
  render();
  if (!ads.available) feedback.textContent = 'Видео для открытия скинов доступны в Яндекс Играх.';

  for (const skin of SKINS) {
    const button = dialog.querySelector<HTMLButtonElement>(`[data-skin-action="${skin}"]`)!;
    button.addEventListener('click', () => {
      if (button.disabled || ads.busy || inputSuspended()) return;
      const wardrobe = saves.wardrobe;
      if (skinUnlocked(wardrobe, skin)) {
        if (saves.equipSkin(skin)) {
          view.closeDialog();
          onSkinChanged();
        }
        return;
      }
      const sessionId = saves.current?.id;
      if (!isAdSkin(skin) || !sessionId) return;
      button.disabled = true;
      feedback.textContent = 'Открываем рекламу…';
      let credited = false;
      ads.reward(() => {
        credited = saves.creditSkinVideo(skin, sessionId, wardrobe.watched[skin]);
      }, result => {
        if (!dialog.isConnected) return;
        render();
        if (credited) {
          feedback.textContent = skinUnlocked(saves.wardrobe, skin)
            ? `Скин «${PLAYER_SKINS[skin].name}» открыт. Его можно надеть.`
            : 'Просмотр засчитан.';
          view.warnIfTemporary();
        } else {
          feedback.textContent = result === 'closed' ? 'Просмотр не завершён.'
            : result === 'rewarded' ? 'Просмотр уже учтён или сохранение изменилось.'
            : 'Реклама сейчас недоступна. Попробуй позже.';
        }
      });
    }, { signal: view.events.signal });
  }
}
