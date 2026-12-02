import type { ExplorationView } from './ExplorationView';
import { inputSuspended } from '../input/VirtualInput';
import { icons } from './icons';

export function showRewardTraining(view: ExplorationView): void {
  const { saves, ads } = view.services;
  const offer = saves.rewardTrainingOffer();
  if (!offer?.ready || !ads.available || ads.busy || view.hasDialog || inputSuspended()) return;
  const dialog = view.openDialog(`
    <div class="dialog-top"><span class="eyebrow">ТРЕНИРОВКА</span><button class="icon-button" data-close aria-label="Закрыть">${icons.close}</button></div>
    <h2 id="dialog-title">Прокачка за рекламу</h2>
    <p class="dialog-description">Посмотри видео и получи постоянную прибавку.</p>
    <div class="reward-training-stats">
      <div><span>Макс. HP</span><strong id="reward-hp">+${offer.hp}</strong></div>
      <div><span>Выносливость</span><strong id="reward-stamina">+${offer.stamina}</strong></div>
      <div><span>Урон</span><strong id="reward-damage">+${offer.damage}</strong></div>
    </div>
    <p id="reward-feedback" role="status">Следующий бонус — через 3 минуты после получения.</p>
    <button type="button" id="reward-watch" class="button primary dialog-done">${icons.play} Смотреть рекламу</button>
  `, 'reward-training-dialog');
  if (!dialog) return;
  const watch = dialog.querySelector<HTMLButtonElement>('#reward-watch')!;
  const feedback = dialog.querySelector<HTMLElement>('#reward-feedback')!;
  view.on('#reward-watch', 'click', () => {
    if (watch.disabled || inputSuspended()) return;
    watch.disabled = true;
    feedback.textContent = 'Открываем рекламу…';
    let applied = false;
    ads.reward(() => {
      applied = Boolean(saves.claimRewardedTraining(offer.claimId));
      view.refreshStats();
      view.refreshRewardButton();
    }, status => {
      if (!dialog.isConnected) return;
      if (applied) {
        feedback.textContent = 'Характеристики повышены. Прогресс сохранён.';
        watch.textContent = 'Получено';
      } else {
        feedback.textContent = status === 'closed' ? 'Просмотр не завершён. Можно попробовать ещё раз.'
          : status === 'rewarded' ? 'Бонус уже получен или сохранение изменилось.'
          : 'Реклама сейчас недоступна. Попробуй позже.';
        watch.disabled = status === 'rewarded';
      }
    });
  });
}
