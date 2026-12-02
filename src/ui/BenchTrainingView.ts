import type { CharacterStats } from '../training/Progression';
import { repsToNextGain } from '../training/Progression';
import type { ExplorationView } from './ExplorationView';
import { icons } from './icons';
import { inputSuspended } from '../input/VirtualInput';

export type BenchPhase = 'idle' | 'approaching' | 'preparing' | 'cancel-preparing' | 'unracking' | 'pressing' | 'lowering' | 'racking' | 'getting-up';

const PHASE_LABELS: Record<BenchPhase, string> = {
  idle: '', approaching: 'Подходим к скамье', preparing: 'Принимаем положение', unracking: 'Снимаем штангу',
  pressing: 'Нажимай E несколько раз', lowering: 'Повторение выполнено — опускаем', racking: 'Возвращаем штангу', 'getting-up': 'Завершаем подход', 'cancel-preparing': 'Возвращаемся в исходное положение',
};

export class BenchTrainingView {
  private readonly panel: HTMLElement;
  private before: Readonly<CharacterStats>;
  private readonly events = new AbortController();
  private touchStart: { id: number; x: number; y: number; at: number } | null = null;

  constructor(private readonly view: ExplorationView, tap: () => void, stop: () => void) {
    this.before = view.services.saves.stats;
    this.panel = document.createElement('section');
    this.panel.id = 'bench-workout';
    this.panel.className = 'bench-panel';
    this.panel.hidden = true;
    this.panel.setAttribute('aria-label', 'Жим лёжа');
    this.panel.innerHTML = `
      <div class="bench-panel-top"><span class="eyebrow">ТРЕНИРОВОЧНЫЙ ЛИСТ</span><button class="bench-help" id="bench-help" aria-label="Обучение жиму">?</button></div>
      <h2 class="bench-title">Жим лёжа</h2>
      <div class="bench-rep-line"><strong id="bench-reps">00</strong><span>ПОВТОРЕНИЙ<small id="bench-gains">+0 HP · +0 выносливости</small></span></div>
      <p id="bench-status" role="status"></p>
      <div class="bench-progress-label"><span>ПОДЪЁМ ШТАНГИ</span><output id="bench-percent">0%</output></div>
      <div class="bench-progress" role="progressbar" aria-label="Прогресс жима" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><span id="bench-progress-fill"></span></div>
      <p id="bench-next-gain"></p>
      <div class="bench-panel-actions">${view.root.dataset.touch === 'true' ? '' : '<button class="button primary" id="bench-tap"><kbd>E</kbd> Жать</button>'}<button class="button secondary" id="bench-stop">Завершить <kbd>Esc</kbd></button></div>
      <p class="bench-footnote">Повторные нажатия E. Удержание не засчитывается.</p>`;
    view.root.querySelector('.exploration-layer')!.append(this.panel);
    this.panel.querySelector('#bench-tap')?.addEventListener('click', tap);
    this.panel.querySelector('#bench-tap')?.addEventListener('keydown', (event) => { if ((event as KeyboardEvent).repeat) event.preventDefault(); });
    this.panel.querySelector('#bench-stop')!.addEventListener('click', stop);
    this.panel.querySelector('#bench-help')!.addEventListener('click', () => this.showTutorial());
    if (view.root.dataset.touch === 'true') {
      this.panel.querySelector('.bench-panel-actions')!.prepend(this.panel.querySelector('#bench-help')!);
      const interactive = (target: EventTarget | null) => target instanceof Element && Boolean(target.closest('button,a,input,select,textarea,dialog,[role="button"]'));
      const canTap = () => !this.panel.hidden && this.panel.dataset.phase === 'pressing' && this.panel.dataset.paused !== 'true'
        && !view.hasDialog && !inputSuspended() && !document.hidden;
      view.root.addEventListener('pointerdown', event => {
        this.touchStart = null;
        if (!event.isPrimary || event.button !== 0 || interactive(event.target) || !canTap()) return;
        this.touchStart = { id: event.pointerId, x: event.clientX, y: event.clientY, at: performance.now() };
      }, { signal: this.events.signal });
      view.root.addEventListener('pointerup', event => {
        const start = this.touchStart;
        this.touchStart = null;
        if (!start || start.id !== event.pointerId || !canTap() || interactive(event.target)) return;
        if (performance.now() - start.at > 500 || Math.hypot(event.clientX - start.x, event.clientY - start.y) > 18) return;
        event.preventDefault();
        view.services.audio.unlock();
        tap();
      }, { signal: this.events.signal });
      const clearTap = () => { this.touchStart = null; };
      view.root.addEventListener('pointercancel', clearTap, { signal: this.events.signal });
      window.addEventListener('blur', clearTap, { signal: this.events.signal });
      window.addEventListener('fightclass-suspend', clearTap, { signal: this.events.signal });
    }
  }

  showTutorial(start?: () => void): void {
    this.touchStart = null;
    const touch = this.view.root.dataset.touch === 'true';
    const beat = '<kbd>E</kbd>';
    const dialog = this.view.openDialog(`
      <div class="bench-guide-heading"><h2 id="dialog-title">Жим лёжа</h2><button class="icon-button" data-close aria-label="Закрыть обучение">${icons.close}</button></div>
      <div class="bench-rhythm" aria-hidden="true">${touch ? '<svg class="bench-touch-demo" viewBox="0 0 160 80" fill="none" stroke="currentColor" stroke-width="2"><rect x="8" y="10" width="144" height="60" rx="10"/><circle cx="80" cy="40" r="20" opacity=".3"/><circle cx="80" cy="40" r="11"/><circle cx="80" cy="40" r="3" fill="currentColor"/></svg>' : `${beat}${icons.arrow}${beat}${icons.arrow}${beat}`}</div>
      <p>${touch ? 'Тапай по свободному месту экрана в ритме.' : 'Нажимай и отпускай E в ритме.'}</p>
      <button class="button dialog-done" id="bench-tutorial-start" autofocus>${start ? 'Начать подход' : 'Понятно'} ${icons.arrow}</button>
    `, 'bench-tutorial');
    dialog?.querySelector('#bench-tutorial-start')?.addEventListener('click', () => {
      this.view.closeDialog();
      this.view.services.audio.play();
      start?.();
    });
  }

  begin(): void {
    this.touchStart = null;
    this.before = this.view.services.saves.stats;
    this.panel.hidden = false;
    this.view.root.dataset.training = 'active';
    this.view.focusWorld();
  }

  update(phase: BenchPhase, progress: number, reps: number, paused: boolean): void {
    if (phase !== 'pressing' || paused) this.touchStart = null;
    this.panel.dataset.phase = phase;
    this.panel.dataset.paused = String(paused);
    this.panel.querySelector('#bench-reps')!.textContent = String(reps).padStart(2, '0');
    this.panel.querySelector('#bench-status')!.textContent = paused ? 'Пауза — вернись в игру или закрой окно' : phase==='pressing'&&this.view.root.dataset.touch==='true' ? 'Тапай по экрану в ритме' : PHASE_LABELS[phase];
    const percent = Math.round(progress * 100);
    this.panel.querySelector('#bench-percent')!.textContent = `${percent}%`;
    (this.panel.querySelector('#bench-progress-fill') as HTMLElement).style.width = `${percent}%`;
    this.panel.querySelector('.bench-progress')!.setAttribute('aria-valuenow', String(percent));
    const stats = this.view.services.saves.stats;
    const total = this.view.services.saves.trainingEffort;
    this.panel.querySelector('#bench-gains')!.textContent = `+${stats.maxHP - this.before.maxHP} HP · +${stats.stamina - this.before.stamina} выносливости`;
    this.panel.querySelector('#bench-next-gain')!.textContent = `До прироста HP: ещё ${repsToNextGain(total, 'hp')} повт. · Выносливости: ${repsToNextGain(total, 'stamina')}`;
    const tapButton = this.panel.querySelector<HTMLButtonElement>('#bench-tap');
    if (tapButton) tapButton.disabled = phase !== 'pressing' || paused;
    this.panel.querySelector<HTMLButtonElement>('#bench-stop')!.disabled = phase === 'racking' || phase === 'getting-up' || phase === 'cancel-preparing';
  }

  end(reps: number, showResult: boolean): void {
    this.touchStart = null;
    this.panel.hidden = true;
    delete this.view.root.dataset.training;
    if (!showResult) return;
    const stats = this.view.services.saves.stats;
    this.view.openDialog(`
      <div class="dialog-top"><span class="eyebrow">ТРЕНИРОВОЧНАЯ ЗАПИСЬ</span><button class="icon-button" data-close aria-label="Закрыть результат">${icons.close}</button></div>
      <h2 id="dialog-title">Подход завершён</h2>
      <div class="bench-result-count"><strong>${reps}</strong><span>ПОВТОРЕНИЙ</span></div>
      <div class="bench-result-stats"><div><span>МАКСИМУМ HP</span><strong>${stats.maxHP}<i>+${stats.maxHP - this.before.maxHP}</i></strong></div><div><span>ВЫНОСЛИВОСТЬ</span><strong>${stats.stamina}<i>+${stats.stamina - this.before.stamina}</i></strong></div></div>
      <p class="dialog-description">${reps ? 'Завершённые повторения и улучшения сохранены. Каждое следующее повторение приближает новый прирост.' : 'Ни одного полного повторения. Можно попробовать снова — прогресс не потерян.'}</p>
      <button class="button primary dialog-done" data-close>Вернуться к тренировкам ${icons.arrow}</button>
    `, 'bench-result');
  }

  destroy(): void { this.events.abort(); this.touchStart = null; this.panel.remove(); delete this.view.root.dataset.training; }
}
