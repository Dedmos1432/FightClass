import type Phaser from 'phaser';
import { WORLD, LOBBY_OBJECTS } from '../config/lobby';
import { BENCH } from '../config/training';
import { COMBAT } from '../config/combat';
import type { ExplorationPlayer } from '../characters/ExplorationPlayer';
import type { ExplorationView } from '../ui/ExplorationView';
import type { BenchTrainingController } from '../training/BenchTrainingController';
import { clubGuideTarget, observedClubStep, type ClubGuideStep, type ClubInteraction, type ClubRoom } from './ClubGuide';

type Cue = 'style' | 'left' | 'right' | 'action' | 'press' | 'finish' | 'wait';
type WorldTarget = Exclude<ClubInteraction, 'style'>;
interface Prompt { title: string; detail?: string; cue: Cue }
interface Landmark { x: number; pinY: number; radius: number; title: string; detail?: string }

const LANDMARKS: Record<WorldTarget, Landmark> = {
  gym: { x: LOBBY_OBJECTS[0].x, pinY: 510, radius: WORLD.interactionRadius, title: 'Войди в качалку', detail: 'HP и выносливость' },
  board: { x: LOBBY_OBJECTS[1].x, pinY: 544, radius: WORLD.interactionRadius, title: 'Открой доску соперников', detail: 'Победы открывают классы' },
  dojo: { x: LOBBY_OBJECTS[2].x, pinY: 510, radius: WORLD.interactionRadius, title: 'Войди в зал единоборств', detail: 'Урон за победы' },
  bench: { x: BENCH.x, pinY: 609, radius: BENCH.radius, title: 'Начни жим лёжа' },
  series: { x: COMBAT.centerX, pinY: 625, radius: COMBAT.startRadius, title: 'Начни серию боёв' },
  exit: { x: 160, pinY: 683, radius: WORLD.interactionRadius, title: 'Вернись в лобби' },
};

const CONTROL_HINTS: Record<Cue, { key: string; touch: string; label: string }> = {
  style: { key: 'E', touch: '↖', label: 'Кнопка «Техника» или клавиша E' },
  left: { key: 'A', touch: '←', label: 'Движение влево' },
  right: { key: 'D', touch: '→', label: 'Движение вправо' },
  action: { key: 'E', touch: 'E', label: 'Действие' },
  press: { key: 'E', touch: 'Тап', label: 'Жим' },
  finish: { key: 'Esc', touch: 'Стоп', label: 'Завершить подход' },
  wait: { key: '…', touch: '…', label: 'Ожидание' },
};

const GUIDE_MILESTONES: readonly (readonly ClubGuideStep[])[] = [
  ['style'], ['gym-door', 'bench', 'press', 'gym-exit'], ['career-board', 'career-review'], ['dojo-door', 'dojo-start'],
];
const WAYPOINT_SIZE = 28;

/** Continue onboarding through one visible objective and its next available input. */
export class ClubGuideController {
  private readonly panel: HTMLElement;
  private readonly title: HTMLElement;
  private readonly detail: HTMLElement;
  private readonly route: HTMLElement;
  private readonly workout: HTMLElement | null;
  private readonly milestones: NodeListOf<HTMLElement>;
  private readonly floorGuide: Phaser.GameObjects.Graphics;
  private readonly waypoint: Phaser.GameObjects.Graphics;
  private milestone = -1;
  private lastPrompt = '';
  private reminderUntil = 0;

  constructor(private readonly scene: Phaser.Scene, private readonly view: ExplorationView, private readonly room: ClubRoom,
    private readonly player: ExplorationPlayer, private readonly bench: BenchTrainingController | null) {
    view.root.querySelector('.room-hud-line')!.insertAdjacentHTML('beforeend', `
      <aside id="club-guide" class="club-guide" aria-labelledby="club-guide-title">
        <div class="club-guide-copy">
          <div role="status" aria-atomic="true"><h2 id="club-guide-title"></h2><p id="club-guide-text" hidden></p></div>
          <div class="club-guide-milestones" aria-hidden="true">${GUIDE_MILESTONES.map(() => '<i></i>').join('')}</div>
        </div>
        <kbd id="club-guide-route" class="club-guide-route"></kbd>
        <button type="button" id="club-guide-skip" class="club-guide-skip" aria-label="Пропустить обучение в клубе" title="Пропустить обучение в клубе">×</button>
      </aside>`);
    this.panel = view.root.querySelector('#club-guide')!;
    this.title = this.panel.querySelector('#club-guide-title')!;
    this.detail = this.panel.querySelector('#club-guide-text')!;
    this.route = this.panel.querySelector('#club-guide-route')!;
    this.workout = view.root.querySelector('#bench-workout');
    this.milestones = this.panel.querySelectorAll('.club-guide-milestones i');
    this.floorGuide = scene.add.graphics().setDepth(5).setY(WORLD.floorY + 6).setVisible(false);
    const floorBrackets = (width: number, color: number, alpha: number) => {
      this.floorGuide.lineStyle(width, color, alpha).beginPath()
        .moveTo(-40, -9).lineTo(-57, -9).lineTo(-66, 8).lineTo(-45, 8)
        .moveTo(40, -9).lineTo(57, -9).lineTo(66, 8).lineTo(45, 8).strokePath();
    };
    floorBrackets(10, 0x171210, .8);
    floorBrackets(4, 0xe7aa7d, .92);

    this.waypoint = scene.add.graphics().setDepth(8).setVisible(false);
    const pin = [{ x: 0, y: -40 }, { x: 18, y: -24 }, { x: 18, y: -16 },
      { x: 0, y: 0 }, { x: -18, y: -16 }, { x: -18, y: -24 }];
    this.waypoint.lineStyle(5, 0x090909, .8).strokePoints(pin, true);
    this.waypoint.fillStyle(0x211a16, .98).fillPoints(pin, true);
    this.waypoint.lineStyle(2, 0xe7aa7d, .95).strokePoints(pin, true);
    this.waypoint.fillStyle(0xf8e3ce, 1).fillPoints([
      { x: 0, y: -29 }, { x: 8, y: -20 }, { x: 0, y: -11 }, { x: -8, y: -20 },
    ], true);
    this.resizeWaypoint();
    scene.scale.on('resize', this.resizeWaypoint, this);
    view.on('#club-guide-skip', 'click', () => {
      view.services.saves.skipClubGuide();
      this.update();
      view.focusWorld();
    });
    this.update();
    if (view.services.saves.clubGuide.step === 'style') view.focus('#choose-style');
  }

  remind(): void {
    this.reminderUntil = performance.now() + 1400;
    this.panel.dataset.reminding = 'true';
  }

  update(): void {
    const saves = this.view.services.saves;
    if (saves.needsClubGuide) {
      const progress = saves.clubGuide;
      const next = observedClubStep(progress, this.room, Boolean(this.bench?.active), saves.training.totalReps);
      if (next !== progress.step) saves.advanceClubGuide(progress.step);
    }
    const step = saves.clubGuide.step;
    const target = clubGuideTarget(step, this.room);
    if (!saves.needsClubGuide || target === null) {
      this.panel.hidden = true;
      this.showLandmark(null);
      delete this.view.root.dataset.clubGuide;
      return;
    }

    const hidden = this.view.hasDialog;
    const working = Boolean(this.bench?.active);
    this.view.root.dataset.clubGuide = step;
    this.panel.dataset.step = step;
    this.panel.dataset.reminding = String(performance.now() < this.reminderUntil);
    this.panel.hidden = hidden;

    if (working) delete this.panel.dataset.target;
    else this.panel.dataset.target = target;
    const prompt = this.prompt(target, step, working);
    this.showLandmark(hidden || working || target === 'style' ? null : LANDMARKS[target], prompt.cue === 'action');
    this.renderPrompt(prompt);
    this.renderMilestones(step);
  }

  private resizeWaypoint(): void {
    // The canvas backing store can be denser than CSS pixels, so use the displayed size.
    const { clientWidth, clientHeight } = this.scene.game.canvas;
    const displayZoom = Math.min(clientWidth / WORLD.width, clientHeight / WORLD.height);
    if (displayZoom > 0) this.waypoint.setScale(WAYPOINT_SIZE / (40 * displayZoom));
  }

  private showLandmark(landmark: Landmark | null, nearby = false): void {
    this.floorGuide.setVisible(landmark !== null && !nearby);
    this.waypoint.setVisible(landmark !== null);
    if (!landmark) return;
    this.floorGuide.x = landmark.x;
    this.waypoint.setPosition(landmark.x, landmark.pinY);
  }

  private renderMilestones(step: ClubGuideStep): void {
    const milestone = GUIDE_MILESTONES.findIndex(steps => steps.includes(step));
    if (milestone === this.milestone) return;
    this.milestone = milestone;
    this.milestones.forEach((mark, index) => {
      mark.dataset.state = index < milestone ? 'done' : index === milestone ? 'current' : 'pending';
    });
  }

  private prompt(target: ClubInteraction, step: ClubGuideStep, working: boolean): Prompt {
    if (target === 'style') return { cue: 'style', title: 'Открой «Технику»' };
    if (working) {
      const phase = this.workout?.dataset.phase;
      if (phase === 'cancel-preparing' || phase === 'racking' || phase === 'getting-up') {
        return { cue: 'wait', title: 'Подход завершается' };
      }
      if (step === 'gym-exit') return { cue: 'finish', title: 'Заверши подход', detail: 'Повторение засчитано' };
      if (phase === 'pressing') return { cue: 'press', title: 'Сделай одно повторение', detail: this.view.root.dataset.touch === 'true' ? 'Тапай по экрану' : 'Нажимай и отпускай' };
      return { cue: 'wait', title: 'Подготовка к жиму' };
    }
    const landmark = LANDMARKS[target];
    const distance = landmark.x - this.player.x;
    const cue = Math.abs(distance) <= landmark.radius ? 'action' : distance < 0 ? 'left' : 'right';
    const title = target === 'series' && this.view.services.saves.activeRun ? 'Продолжи серию боёв' : landmark.title;
    return { cue, title, detail: landmark.detail };
  }

  private renderPrompt({ cue, title, detail = '' }: Prompt): void {
    const key = `${cue}|${title}|${detail}`;
    if (this.lastPrompt === key) return;
    this.lastPrompt = key;
    this.panel.dataset.cue = cue;
    this.title.textContent = title;
    this.detail.textContent = detail;
    this.detail.hidden = detail.length === 0;
    const hint = CONTROL_HINTS[cue];
    this.route.textContent = this.view.root.dataset.touch === 'true' ? hint.touch : hint.key;
    this.route.setAttribute('aria-label', hint.label);
  }

  destroy(): void {
    this.panel.remove();
    this.scene.scale.off('resize', this.resizeWaypoint, this);
    this.floorGuide.destroy();
    this.waypoint.destroy();
    delete this.view.root.dataset.clubGuide;
  }
}
