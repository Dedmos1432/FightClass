import type { GameServices } from '../core/GameServices';
import { moveById, type Loadout } from '../combat/moves';
import { ATTACK_KEYS } from '../config/controls';
import { BAG, type BagSession } from '../training/BagSession';
import { ScreenView } from './ScreenView';
import { icons } from './icons';

const hints = {
  start: 'Чередуй удары · Q → W → E',
  miss: 'Промах · подойди ближе',
  repeat: 'Смени удар, чтобы продолжить серию',
  late: 'Пауза · начни новую серию',
  link: 'Сейчас! Нажми другой удар',
  finish: 'Связка ×3 · продолжай серию',
  tired: 'Дай выносливости восстановиться',
};

export class BagView extends ScreenView {
  readonly format = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 }).format;
  private readonly panel: HTMLElement;
  private readonly stamina: HTMLElement;
  private readonly timer: HTMLElement;
  private readonly values: HTMLElement[];
  private readonly hint: HTMLElement;
  private lastHits = -1;

  constructor(services: GameServices, loadout: Loadout) {
    super(services, 'bag', `
      <section id="bag-focus" tabindex="0" role="application" aria-label="Тренировка на груше">
        <div class="bag-board">
          <div class="bag-lead"><strong>Груша</strong><small>Выносливость</small><div class="bag-meter"><i id="bag-energy"></i></div></div>
          <div><small>Удар</small><b id="bag-damage">0</b></div>
          <div><small>Сумма урона</small><b id="bag-total">0</b></div>
          <div><small>Серия</small><b id="bag-chain">0</b></div>
          <div><small>Рекорд</small><b id="bag-record">0</b></div>
          <button id="bag-back" aria-label="Вернуться в зал">${icons.back} В зал</button>
        </div>
        <div class="bag-cue"><span></span><div class="bag-meter"><i id="bag-timing"></i></div></div>
        <div class="bag-actions"><div>${loadout.map((id, i) => `<kbd>${ATTACK_KEYS[i].label}</kbd> ${moveById(id).name}`).join(' ')}</div>
          <button id="bag-pause" class="button secondary small-button">Пауза</button>
        </div>
      </section>`);
    this.panel = this.root.querySelector('#bag-focus')!;
    this.hint = this.panel.querySelector('.bag-cue span')!;
    this.timer = this.panel.querySelector('#bag-timing')!;
    this.stamina = this.panel.querySelector('#bag-energy')!;
    this.values = [...this.panel.querySelectorAll<HTMLElement>('.bag-board b')];
    this.root.querySelector('.keyboard-hint')!.textContent = 'A / D — движение     ·     Shift + направление — рывок     ·     Esc — пауза';
    this.focus('#bag-focus');
  }

  refresh(session: BagSession): void {
    const f = session.world.player;
    this.panel.dataset.playerX = String(Math.round(f.x));
    this.stamina.style.transform = `scaleX(${f.stamina / f.maxStamina})`;
    this.timer.style.transform = `scaleX(${session.remaining / BAG.windowMs})`;
    if (this.hint.textContent !== hints[session.hint]) this.hint.textContent = hints[session.hint];
    if (this.lastHits !== session.hits || this.panel.dataset.chain !== String(session.streak)) {
      this.lastHits = session.hits;
      this.panel.dataset.hits = String(session.hits);
      this.panel.dataset.chain = String(session.streak);
      [session.damage, session.total, session.streak, session.best].forEach((v, i) => this.values[i].textContent = this.format(v));
    }
  }

  pause(leave: () => void): void {
    this.openDialog(`
      <h2 id="dialog-title">Груша</h2>
      <p class="dialog-description">Чередуй Q, W и E. После попадания нажми другой удар, пока горит полоска. Промах, повтор или пауза между ударами дольше 1,1 с сбрасывают серию.</p>
      <p class="dialog-description">Бонус к урону действует в связке до трёх попаданий. Рекорд сохраняется, характеристики не меняются.</p>
      <div class="confirm-actions"><button class="button secondary" id="bag-exit">В зал</button>
        <button class="button primary" data-close>Продолжить</button></div>`, 'bag-pause');
    this.on('#bag-exit', 'click', leave);
  }
}
