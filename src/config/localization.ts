export const DEFAULT_GAME_LOCALE = {
  language: 'ru',
  loading: 'ПОДГОТОВКА ИГРЫ',
  menu: {
    label: 'Главное меню',
    newGame: 'Новая игра',
    continueGame: 'Продолжить',
    settings: 'Настройки',
    lastGame: 'Последняя игра',
    noSave: 'Нет сохранения',
  },
};

export type GameLocale = typeof DEFAULT_GAME_LOCALE;

const locales = new Map<string, GameLocale>([[DEFAULT_GAME_LOCALE.language, DEFAULT_GAME_LOCALE]]);

export function resolveGameLocale(language?: string): GameLocale {
  return locales.get(language ?? '') ?? DEFAULT_GAME_LOCALE;
}
