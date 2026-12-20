import type { GameServices } from '../core/GameServices';
import type { RoomId } from '../assets/explorationAssets';
import { getStyle, isStyleId, STYLES } from '../config/styles';
import type { ExplorationPlayer } from '../characters/ExplorationPlayer';
import { MOVES, moveById } from '../combat/moves';
import { ScreenView } from './ScreenView';
import { icons } from './icons';
import { inputSuspended } from '../input/VirtualInput';
import { showRewardTraining } from './RewardTrainingView';
import { showWardrobe } from './WardrobeView';
import { PLAYER_SKINS } from '../config/playerSkins';

const ROOM_NAMES = { lobby: 'ЛОББИ', gym: 'ТРЕНАЖЁРНЫЙ ЗАЛ', dojo: 'ЗАЛ ЕДИНОБОРСТВ' } as const;

export class ExplorationView extends ScreenView {
  private readonly region: HTMLElement;
  private lastAction: string | null = null;
  private elapsed = 0;
  private rewardElapsed = 0;

  constructor(services: GameServices, room: RoomId, onInteract: () => void, onSkinChanged: () => void) {
    const style = getStyle(services.saves.lobbyState.style);
    const stats = services.saves.stats;
    const roomNote = room === 'gym' ? '<span id="gym-progress-note"></span>'
      : `Рекорд серии: ${services.saves.endless.bestStreak} побед. HP между боями не восстанавливается.`;
    super(services, room, `
      <div class="room-hud-line">
        <section class="world-hud" aria-label="Характеристики бойца">
          <div class="fighter-class"><span>Класс</span><b>0${services.saves.current?.currentClass ?? 1}</b></div>
          <div class="world-vitals">
            <div class="world-stat"><span>Макс. HP</span><strong id="hp-value">${stats.maxHP}</strong></div>
            <div class="world-stat"><abbr title="Максимальная выносливость">Макс. вын.</abbr><strong id="stamina-value">${stats.stamina}</strong></div>
            <div class="world-stat"><span>Урон</span><strong id="damage-value">${stats.damage}</strong></div>
          </div>
          <button class="style-picker" id="choose-style" aria-label="Выбрать боевой стиль"><span>Техника<strong id="current-style">${style.name}</strong></span>${icons.arrow}</button>
        </section>
        ${room === 'lobby' ? `<div class="lobby-quick-actions">
          <button type="button" id="choose-skin" class="training-ad" aria-label="Сменить скин">${icons.shirt}<span>Скины<small>${PLAYER_SKINS[services.saves.playerSkin].name}</small></span></button>
          ${services.ads.available && !services.saves.needsClubGuide ? `<button type="button" id="training-ad" class="training-ad">${icons.play}<span>Прокачаться<small id="training-ad-label">За рекламу</small></span></button>` : ''}
        </div>` : ''}
      </div>
      <section class="exploration-layer" aria-label="${ROOM_NAMES[room]}">
        <div id="world-focus" class="world-focus" tabindex="0" role="application" aria-label="${ROOM_NAMES[room]}. A и D или стрелки — движение, E — взаимодействие, Escape — ${room === 'lobby' ? 'главное меню' : 'вернуться в лобби'}."><span class="sr-only">${room === 'lobby' ? 'В лобби две двери: тренажёрный зал слева, зал единоборств справа. Между ними доска рейтинга.' : 'Для возвращения в лобби подойди к левому краю зала и нажми E.'}</span></div>
        <div class="location-heading"><h1>${ROOM_NAMES[room]}</h1>${room === 'lobby' ? '' : `<span class="room-stage-note">${roomNote}</span>`}</div>
        <div class="interaction-area" role="region" aria-label="Доступное действие" aria-live="polite"><button type="button" id="interact-object" class="interaction-button" hidden><kbd aria-hidden="true">E</kbd><span id="interaction-label"></span></button></div>
        <div class="world-actions"><span class="world-save">${icons.check}<span id="save-status">${services.storage.isPersistent ? 'Сохранено на этом устройстве' : 'Сохранено только до перезагрузки'}</span></span><div><button type="button" class="button secondary small-button" id="lobby-settings" aria-label="Настройки">${icons.settings}<span>Настройки</span></button><button type="button" class="button secondary small-button" id="back-menu" aria-label="Меню">${icons.back}<span>Меню</span></button></div></div>
      </section>
    `);
    this.region = this.root.querySelector<HTMLElement>('#world-focus')!;
    this.region.addEventListener('pointerdown', () => this.focusWorld(), { signal: this.events.signal });
    this.on('#interact-object', 'click', onInteract);
    this.on('#lobby-settings', 'click', () => this.showSettings());
    this.on('#choose-style', 'click', () => this.showStyles());
    this.on('#training-ad', 'click', () => showRewardTraining(this));
    this.on('#choose-skin', 'click', () => showWardrobe(this, onSkinChanged));
    this.focusWorld();
    this.refreshStats();
    this.refreshRewardButton();
    this.warnIfTemporary();
  }

  focusWorld(): void { this.focus('#world-focus'); }

  refreshStats(): void {
    const stats = this.services.saves.stats;
    this.root.querySelector('#hp-value')!.textContent = String(stats.maxHP);
    this.root.querySelector('#stamina-value')!.textContent = String(stats.stamina);
    this.root.querySelector('#damage-value')!.textContent = String(stats.damage);
    const note = this.root.querySelector('#gym-progress-note');
    if (note) note.textContent = `Повторений всего: ${this.services.saves.training.totalReps} · Рекорд: ${this.services.saves.training.bestSession}`;
  }

  refreshRewardButton(): void {
    const button = this.root.querySelector<HTMLButtonElement>('#training-ad');
    if (!button) return;
    const offer = this.services.saves.rewardTrainingOffer();
    button.disabled = !offer?.ready || this.services.ads.busy;
    const seconds = Math.ceil((offer?.remainingMs ?? 0) / 1000);
    button.querySelector('small')!.textContent = !offer ? 'Заверши начатый бой' : seconds > 0
      ? `Через ${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}` : 'За рекламу';
  }

  setInteraction(action: string | null): void {
    if (action === this.lastAction) return;
    this.lastAction = action;
    const button = this.root.querySelector<HTMLButtonElement>('#interact-object')!;
    this.root.querySelector('#interaction-label')!.textContent = action ?? '';
    button.hidden = action === null;
  }

  syncPlayer(player: ExplorationPlayer, delta: number): void {
    this.rewardElapsed += delta;
    if (this.rewardElapsed >= 1000) { this.rewardElapsed = 0; this.refreshRewardButton(); }
    this.elapsed += delta;
    if (this.elapsed < 80) return;
    this.elapsed = 0;
    this.region.dataset.playerX = player.x.toFixed(2);
    this.region.dataset.facing = player.direction;
    this.region.dataset.animation = player.animationKey;
    this.region.dataset.footY = String(player.sprite.y);
  }

  showStyles(): void {
    const current = this.services.saves.lobbyState.style;
    const touch = this.root.dataset.touch==='true';
    const guidingStyle = this.services.saves.needsClubGuide && this.services.saves.clubGuide.step === 'style';
    const dialog = this.openDialog(`
      <div class="dialog-top"><span class="eyebrow">ЛИЧНОЕ ДЕЛО / ТЕХНИКА</span><button class="icon-button" data-close aria-label="Закрыть выбор стиля">${icons.close}</button></div>
      <div class="styles-heading"><h2 id="dialog-title">Боевой стиль</h2><span>05 <small>ВАРИАНТОВ</small></span></div>
      ${guidingStyle ? '' : '<p class="dialog-description">Стиль меняет анимации атак. Характеристики и боевые параметры остаются прежними.</p>'}
      <nav class="style-mobile-tabs" aria-label="Разделы техники"><button type="button" data-style-panel="styles" aria-pressed="true">Стили</button><button type="button" data-style-panel="loadout" id="style-custom-tab" ${current==='freestyle'?'':'disabled'} aria-pressed="false">Свой набор</button><button type="button" data-style-panel="info" aria-pressed="false">Правила</button></nav>
      ${guidingStyle ? '<p id="style-guide" class="style-guide">Выбери стиль · меняются только анимации</p>' : ''}
      <div class="style-workspace">
        <fieldset id="style-options" class="style-options"><legend class="sr-only">Боевой стиль</legend>${STYLES.map((style) => `<label class="style-option"><input type="radio" name="style" value="${style.id}" ${current === style.id ? 'checked' : ''} /><span class="style-choice"><span class="style-number">${style.number}</span><span class="style-choice-name"><strong>${style.name}</strong><small>${(style.id === 'freestyle' ? this.services.saves.freestyle.map(move => moveById(move).name) : style.moves).join(' · ')}</small></span><span class="style-check">${icons.check}</span></span></label>`).join('')}</fieldset>
        <div class="style-notes">
          <div class="style-rules"><span class="eyebrow">НА ПРАКТИКЕ</span><dl><div><dt>Q / W / E</dt><dd>Три атакующих приёма${touch?'':' в бою'}</dd></div><div><dt>УРОН</dt><dd>${touch?'Общий для всех атак':'Общая характеристика бойца'}</dd></div><div><dt>КОМБО</dt><dd>${touch?'До трёх ударов подряд':'Следующая атака в конце восстановления'}</dd></div></dl></div>
          <section id="freestyle-editor" class="freestyle-editor" ${current === 'freestyle' ? '' : 'hidden'}>
            <h3>Свой набор</h3><p>Три приёма из двенадцати. Занятые приёмы меняются местами.</p>
            ${this.services.saves.freestyle.map((selected, slot) => `<label for="custom-slot-${slot}"><span><kbd>${['Q','W','E'][slot]}</kbd> Слот ${slot + 1}</span><select id="custom-slot-${slot}" data-custom-slot="${slot}">${MOVES.map(move => `<option value="${move.id}" ${move.id === selected ? 'selected' : ''}>${move.name} · ${getStyle(move.style).name}</option>`).join('')}</select></label>`).join('')}
            <small>Урон, дальность, расход выносливости и время атаки не зависят от выбранной анимации.</small>
          </section>
        </div>
      </div>
      <p class="style-info">${touch?'Все стили имеют одинаковые характеристики.':'Любой из пяти стилей использует те же HP, выносливость, скорость и защиту.'}<span id="style-selected-moves">${(current==='freestyle'?this.services.saves.freestyle.map(move=>moveById(move).name):getStyle(current).moves).join(' · ')}</span></p>
      <button class="button primary dialog-done" id="styles-done">Готово ${icons.arrow}</button>
    `, 'styles-dialog');
    if(dialog)dialog.dataset.stylePanel='styles';
    const showPanel=(panel:string):void=>{
      if(!dialog)return;
      dialog.dataset.stylePanel=panel;
      dialog.querySelectorAll<HTMLButtonElement>('[data-style-panel]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.stylePanel===panel)));
    };
    dialog?.querySelector('.style-mobile-tabs')?.addEventListener('click',event=>{
      const button=(event.target as HTMLElement).closest<HTMLButtonElement>('button[data-style-panel]');
      if(button&&!button.disabled)showPanel(button.dataset.stylePanel!);
    });
    dialog?.querySelector('#styles-done')?.addEventListener('click', () => {
      if(inputSuspended())return;
      if(guidingStyle)this.services.saves.advanceClubGuide('style');
      this.services.audio.play();this.closeDialog();
      if(guidingStyle)this.focusWorld();
    });
    dialog?.querySelector('#style-options')?.addEventListener('change', (event) => {
      const value = (event.target as HTMLInputElement).value;
      if (!isStyleId(value)) return;
      this.services.saves.updateLobby({ style: value });
      dialog!.querySelector<HTMLButtonElement>('#style-custom-tab')!.disabled=value!=='freestyle';
      if(touch&&value==='freestyle')showPanel('loadout');
      this.root.querySelector<HTMLElement>('#freestyle-editor')!.hidden = value !== 'freestyle';
      this.root.querySelector('#current-style')!.textContent = getStyle(value).name;
      dialog!.querySelector('#style-selected-moves')!.textContent=(value==='freestyle'?this.services.saves.freestyle.map(move=>moveById(move).name):getStyle(value).moves).join(' · ');
      this.services.audio.play();
      this.warnIfTemporary();
    });
    dialog?.querySelector('#freestyle-editor')?.addEventListener('change', event => {
      const select = event.target as HTMLSelectElement;
      if (!select.matches('[data-custom-slot]')) return;
      const slot = Number(select.dataset.customSlot), moves = this.services.saves.freestyle;
      const chosen = MOVES.find(move => move.id === select.value);
      if (!chosen || slot < 0 || slot > 2) return;
      const other = moves.indexOf(chosen.id);
      if (other >= 0) moves[other] = moves[slot];
      moves[slot] = chosen.id;
      if (!this.services.saves.updateFreestyle(moves)) return;
      moves.forEach((move, index) => { dialog.querySelector<HTMLSelectElement>(`#custom-slot-${index}`)!.value = move; });
      const freeChoice = dialog.querySelector<HTMLInputElement>('input[value="freestyle"]')?.closest('label')?.querySelector('small');
      if (freeChoice) freeChoice.textContent = moves.map(move => moveById(move).name).join(' · ');
      dialog.querySelector('#style-selected-moves')!.textContent=moves.map(move=>moveById(move).name).join(' · ');
      this.services.audio.play();
    });
  }
}
