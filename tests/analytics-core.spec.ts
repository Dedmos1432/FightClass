import { expect, test } from '@playwright/test';
import { CAREER_ROSTER } from '../src/career/Roster';
import { GameAnalytics } from '../src/services/GameAnalytics';
import { SaveService } from '../src/services/SaveService';
import { StorageService } from '../src/services/StorageService';
import { TUTORIAL_STEPS } from '../src/tutorial/Progress';
import { settleCareerRound, winCareerMatch } from './helpers/career';

function tracker() {
  const memory = new Map<string, string>();
  const goals: Array<{ name: string; params: object }> = [];
  const open = () => {
    const storage = new StorageService({
      getItem: key => memory.get(key) ?? null,
      setItem: (key, value) => { memory.set(key, value); },
    });
    const analytics = new GameAnalytics(storage, (name, params) => goals.push({ name, params }));
    return { analytics, saves: new SaveService(storage, analytics) };
  };
  const payloads = (name: string) => goals.filter(goal => goal.name === name).map(goal => goal.params);
  return { open, payloads, goals };
}

test('первый карьерный матч отправляется один раз, даже если его старт восстановлен', () => {
  const { open, payloads } = tracker();
  const fight = { mode: 'career', opponent_id: 'kim' } as const;
  const { saves, analytics } = open();
  saves.startNew();
  const run = saves.beginCareer(fight.opponent_id)!;
  analytics.fightStarted(fight, run.id, 'boxing', false, true);
  open().analytics.fightStarted(fight, run.id, 'boxing', false, true);
  open().analytics.fightStarted(fight, 'retry', 'boxing', false);
  expect(payloads('career_first_match_started')).toEqual([{ opponent_id: 'kim' }]);
  expect(payloads('fight_started')).toHaveLength(2);
});

test('первые победы, классы и полное прохождение берутся из сохранённой карьеры', () => {
  const { open, payloads } = tracker();
  const { saves } = open();
  saves.startNew();
  const firstAttempt = saves.beginCareer('kim')!;
  settleCareerRound(saves, 'enemy');
  settleCareerRound(saves, 'enemy');
  saves.finishCareer(firstAttempt.id);
  expect(payloads('career_first_win')).toEqual([]);

  for (const opponent of CAREER_ROSTER) {
    winCareerMatch(saves, opponent.id);
    expect(payloads('career_completed')).toHaveLength(Number(opponent.id === 'maria'));
  }
  winCareerMatch(open().saves, 'shim');
  winCareerMatch(open().saves, 'maria');

  const firstWin = { opponent_id: 'kim', class_id: 1, attempts: 2 };
  expect(payloads('career_first_win')).toEqual([firstWin]);
  expect(payloads('career_opponent_defeated')).toEqual(CAREER_ROSTER.map(opponent => ({
    opponent_id: opponent.id, class_id: opponent.tier, attempts: opponent.id === 'kim' ? 2 : 1,
  })));
  expect(payloads('career_class_2_unlocked')).toEqual([{ opponent_id: 'shim' }]);
  expect(payloads('career_class_3_unlocked')).toEqual([{ opponent_id: 'young' }]);
  expect(payloads('career_completed')).toEqual([{ opponent_id: 'maria' }]);
});

test('первый исход обучения сохраняется, повторные уроки отсутствуют в воронке', () => {
  const { open, payloads } = tracker();
  const { saves } = open();
  saves.startNew();
  const lessons = TUTORIAL_STEPS.slice(0, -1);
  for (const step of lessons.slice(0, -1)) expect(saves.advanceTutorial(step)).toBe(true);
  expect(payloads('combat_tutorial_completed')).toEqual([]);
  expect(open().saves.advanceTutorial('club')).toBe(true);

  const replay = open().saves;
  replay.beginTutorial();
  const resumedReplay = open().saves;
  for (const step of lessons) expect(resumedReplay.advanceTutorial(step)).toBe(true);
  resumedReplay.beginTutorial();
  resumedReplay.skipTutorial();
  expect(payloads('combat_tutorial_completed')).toEqual([{}]);
  expect(payloads('combat_tutorial_skipped')).toEqual([]);

  resumedReplay.startNew();
  resumedReplay.advanceTutorial('movement');
  resumedReplay.skipTutorial();
  open().saves.skipTutorial();
  expect(payloads('combat_tutorial_skipped')).toEqual([{ step: 'attacks' }]);
});

test('первый успешный жим и новые рекорды фиксируются один раз на достижение', () => {
  const { open, payloads } = tracker();
  const { saves } = open();
  saves.startNew();
  const bench = saves.beginBenchSession()!;
  expect(payloads('bench_first_rep')).toEqual([]);
  expect(saves.completeBenchRep(bench, 1)).toBe(true);
  expect(saves.completeBenchRep(bench, 1)).toBe(false);
  saves.finishBenchSession(bench);
  const restored = open().saves;
  expect(restored.completeBenchRep(restored.beginBenchSession()!, 1)).toBe(true);
  expect(payloads('bench_first_rep')).toEqual([{ total_reps: 1 }]);

  for (const wins of [0, 1, 1, 3]) {
    const series = open().saves;
    const run = series.beginEndless()!;
    for (let i = 0; i < wins; i++) {
      series.checkpointEndless(run.id, { ...series.activeRun!, enemyHP: 0 });
      expect(series.advanceEndless(run.id)?.wins).toBe(i + 1);
    }
    series.checkpointEndless(run.id, { ...series.activeRun!, hp: 0 });
    expect(series.finishEndless(run.id)?.wins).toBe(wins);
  }
  expect(payloads('endless_first_record')).toEqual([{ wins: 1 }]);
  expect(payloads('endless_record_improved')).toEqual([{ wins: 3, previous_best: 1 }]);
});
