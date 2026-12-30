# Fight Class — материалы к домашним заданиям

[Публичная игра](https://dedmos1432.github.io/FightClass/) · [Git-репозиторий](https://github.com/Dedmos1432/FightClass) · [Проверяемая ревизия](https://github.com/Dedmos1432/FightClass/tree/a193d67e7497a5fa46526d39ca13b3a5301ef405) · [Публикация](https://github.com/Dedmos1432/FightClass/actions/runs/46893935253)

[README опубликованной версии](https://github.com/Dedmos1432/FightClass/blob/a193d67e7497a5fa46526d39ca13b3a5301ef405/README.md) · [Обновлённый README](README.md) · [CHANGELOG](CHANGELOG.md) · [ДЗ 5. Отчёт по живым данным](ANALYTICS_PLAN.md#отчёт-по-живым-данным)

Каждая ссылка с хешем открывает изменения, соседние ссылки выделяют конкретные строки в той же исторической версии.

## ДЗ 1. Сборка, пауза, фаза 2 и настройки

| Пункт | Коммиты и блоки кода |
| --- | --- |
| Публичная сборка | [`e1da96f`](https://github.com/Dedmos1432/FightClass/commit/e1da96f2c85b67592c17e8b34d898ac9cd304daa) · [сборка и публикация Pages](https://github.com/Dedmos1432/FightClass/blob/e1da96f2c85b67592c17e8b34d898ac9cd304daa/.github/workflows/deploy-pages.yml#L19-L49) |
| Пауза и продолжение | [`c958624`](https://github.com/Dedmos1432/FightClass/commit/c95862404fd8171d95c6e48862de14641574fdac) · [остановка тактов боя](https://github.com/Dedmos1432/FightClass/blob/c95862404fd8171d95c6e48862de14641574fdac/src/scenes/CombatScene.ts#L79-L93) · [сохранение и открытие паузы](https://github.com/Dedmos1432/FightClass/blob/c95862404fd8171d95c6e48862de14641574fdac/src/scenes/CombatScene.ts#L122-L133) · [кнопка продолжения](https://github.com/Dedmos1432/FightClass/blob/c95862404fd8171d95c6e48862de14641574fdac/src/ui/CombatView.ts#L61-L70). [`b7ce110`](https://github.com/Dedmos1432/FightClass/commit/b7ce1103af93e693cbfb0020280109e96315c54c) · [пауза и звук при потере фокуса](https://github.com/Dedmos1432/FightClass/blob/b7ce1103af93e693cbfb0020280109e96315c54c/src/platform/PlatformRuntime.ts#L14-L39). |
| Вторая фаза | [`5047613`](https://github.com/Dedmos1432/FightClass/commit/504761322978064b222fdc71c7db5b39ecc5a799) · [порог и бонус урона](https://github.com/Dedmos1432/FightClass/blob/504761322978064b222fdc71c7db5b39ecc5a799/src/config/combat.ts#L15-L16) · [формула и исход по времени](https://github.com/Dedmos1432/FightClass/blob/504761322978064b222fdc71c7db5b39ecc5a799/src/combat/RoundRules.ts#L13-L31) · [применение и уведомление](https://github.com/Dedmos1432/FightClass/blob/504761322978064b222fdc71c7db5b39ecc5a799/src/scenes/CombatScene.ts#L94-L113) |
| Три настройки | [`45454cf`](https://github.com/Dedmos1432/FightClass/commit/45454cf2dd7d34afa90352064d24486755ffeaae) · [сохранение громкости, звука и анимации](https://github.com/Dedmos1432/FightClass/blob/45454cf2dd7d34afa90352064d24486755ffeaae/src/services/SettingsService.ts#L4-L43) · [элементы и обработчики](https://github.com/Dedmos1432/FightClass/blob/45454cf2dd7d34afa90352064d24486755ffeaae/src/ui/ScreenView.ts#L78-L109). [`b78d544`](https://github.com/Dedmos1432/FightClass/commit/b78d5440f6e806f9e90a8de7305d23abde88b839) · [управление звуком и эффектами всей игры](https://github.com/Dedmos1432/FightClass/blob/b78d5440f6e806f9e90a8de7305d23abde88b839/src/ui/ScreenView.ts#L88-L119). |

**Показ на 3–5 минут.** Открыть игру и изменить громкость, звук и анимацию/эффекты. Нажать «Новая игра», попробовать первые учебные действия или выйти из обучения в лобби. Войти в правую дверь, нажать E в центре зала. Открыть паузу через Esc, сверить остановку таймера и продолжить бой. На 15-й секунде активного боя показать уведомление и прибавку урона соперника на 10%. Два параметра второй фазы — порог и прибавка. Общий лимит отдельный, 90 секунд.

### Архитектура

```mermaid
flowchart TD
    Main["main.ts · запуск Phaser"] --> Scenes["Сцены · меню, обучение, лобби, тренировка, арены"]
    Input["Клавиатура и тач"] --> Scenes
    Scenes --> Combat["CombatWorld · правила боя"]
    Scenes --> Bot["BotBrain · решения соперника"]
    Scenes --> Bench["BenchTrainingController · жим"]
    Scenes --> UI["HTML/CSS · HUD и диалоги"]
    Scenes --> Assets["Атласы WebP по локациям"]
    Scenes --> Saves["SaveService · сессия и прогресс"]
    UI --> Settings["SettingsService · звук и эффекты"]
    Saves --> Storage["StorageService · локальные данные"]
    Settings --> Storage
    Scenes --> Analytics["GameAnalytics · Яндекс Метрика на Pages"]
    Platform["PlatformRuntime · фокус, ориентация и SDK"] --> Scenes
```

### Три коротких ответа

1. **Самое дорогое изменение.** Полноценная карьера. Нужно было связать 12 комплектов соперников, матчи разных форматов, сохранение счёта, разблокировку и повторный вход в бой. Это оценка по объёму работ, часы не записывались. [`110673c`](https://github.com/Dedmos1432/FightClass/commit/110673c90dd565e0c245a985b00bace6c034187a).
2. **Упрощённый код.** Правила таймера, усиления и сравнения долей HP вынесены в `RoundRules`. Карьера и бесконечный режим используют общую функцию определения исхода раунда. [RoundRules](https://github.com/Dedmos1432/FightClass/blob/504761322978064b222fdc71c7db5b39ecc5a799/src/combat/RoundRules.ts#L13-L31).
3. **Самая хрупкая часть.** Приостановка и возврат в бой при смене фокуса или ориентации. В этот момент надо согласовать состояние таймера, ввода, звука и открытых окон. [Обработчик приостановки](https://github.com/Dedmos1432/FightClass/blob/b7ce1103af93e693cbfb0020280109e96315c54c/src/platform/PlatformRuntime.ts#L14-L39).

## ДЗ 2. Вертикальный срез, UX и отклик

Вертикальный срез — `Новая игра → обучение → лобби → карьерная доска → первый матч → результат → лобби`. По пути можно выбрать стиль в «Технике» или сделать подход в качалке.

| Пункт | Коммиты и блоки кода |
| --- | --- |
| Вертикальный срез | [`110673c`](https://github.com/Dedmos1432/FightClass/commit/110673c90dd565e0c245a985b00bace6c034187a) · [формат матча и счёт](https://github.com/Dedmos1432/FightClass/blob/110673c90dd565e0c245a985b00bace6c034187a/src/career/Progress.ts#L5-L22) · [переход между соперниками и классами](https://github.com/Dedmos1432/FightClass/blob/110673c90dd565e0c245a985b00bace6c034187a/src/career/Progress.ts#L39-L57) |
| Исправления UX | [`f957b7c`](https://github.com/Dedmos1432/FightClass/commit/f957b7cc67158dca2e24486b3d827d8828c1c18d) · [клавиши на ПК и подсветка на телефоне](https://github.com/Dedmos1432/FightClass/blob/f957b7cc67158dca2e24486b3d827d8828c1c18d/src/ui/TutorialView.ts#L87-L114). [`c83518d`](https://github.com/Dedmos1432/FightClass/commit/c83518dfa5043ac26ac665277b1fd8629952fa3d) · [экскурсия ведёт по текущему шагу](https://github.com/Dedmos1432/FightClass/blob/c83518dfa5043ac26ac665277b1fd8629952fa3d/src/scenes/ExplorationScene.ts#L206-L216). [`65e082c`](https://github.com/Dedmos1432/FightClass/commit/65e082c86569c107661a5338f35c1bbaaea005cf) · [окна на мобильном экране](https://github.com/Dedmos1432/FightClass/blob/65e082c86569c107661a5338f35c1bbaaea005cf/src/ui/mobile.css#L2-L18). |
| Отклик действий | [`b7054af`](https://github.com/Dedmos1432/FightClass/commit/b7054af2240a04d0d563fb7ee8de7db949329116) · [буфер атаки и уклонения](https://github.com/Dedmos1432/FightClass/blob/b7054af2240a04d0d563fb7ee8de7db949329116/src/combat/CombatWorld.ts#L38-L72). [`0847a7a`](https://github.com/Dedmos1432/FightClass/commit/0847a7a282ee9dc2bf6024f6e4f924736c262906) · [связка подтверждённых атак](https://github.com/Dedmos1432/FightClass/blob/0847a7a282ee9dc2bf6024f6e4f924736c262906/src/combat/CombatWorld.ts#L26-L35) · [реакции на попадание, защиту и уклонение](https://github.com/Dedmos1432/FightClass/blob/0847a7a282ee9dc2bf6024f6e4f924736c262906/src/combat/CombatEffects.ts#L10-L39). |
| Единый стиль | [`3ec63e4`](https://github.com/Dedmos1432/FightClass/commit/3ec63e47f52728c7321a584ea22a543d112ddd91) · [общая палитра и шрифты](https://github.com/Dedmos1432/FightClass/blob/3ec63e47f52728c7321a584ea22a543d112ddd91/src/styles.css#L14-L30). [`0847a7a`](https://github.com/Dedmos1432/FightClass/commit/0847a7a282ee9dc2bf6024f6e4f924736c262906) · [типографика всей игры](https://github.com/Dedmos1432/FightClass/blob/0847a7a282ee9dc2bf6024f6e4f924736c262906/src/ui/lettering.css#L1-L58). |

[PLAYTEST_NOTES.md](PLAYTEST_NOTES.md) содержит наблюдения из браузерных проверок и форму для двух дополнительных молчаливых плейтестов.

## ДЗ 3. Альфа, прогрессия и производительность

Альфа включает 12 карьерных соперников в 3 классах, тренировку HP и выносливости в качалке, прокачку урона в бесконечных боях и пять визуальных стилей. Сложность растёт по классам. Матчи идут до двух побед в раундах с обычным соперником и до трёх с боссом.

**Маршрут на 10–15 минут.** 0–3 мин — пройти боевое обучение и попробовать связку. 3–6 мин — сменить стиль, сделать несколько повторений в качалке, сверить HP и выносливость. 6–10 мин — начать матч по карьерной доске и при поражении попробовать снова. 10–15 мин — начать бесконечную серию, посмотреть таймер и усиление. После завершения сверить урон, если удалось выиграть хотя бы один бой. Это сценарий показа, фактическое время зависит от игрока.

| Пункт | Коммиты и блоки кода |
| --- | --- |
| Три этапа прогрессии | [`110673c`](https://github.com/Dedmos1432/FightClass/commit/110673c90dd565e0c245a985b00bace6c034187a) · [характеристики 12 соперников](https://github.com/Dedmos1432/FightClass/blob/110673c90dd565e0c245a985b00bace6c034187a/src/career/Roster.ts#L20-L70) · [открытие классов](https://github.com/Dedmos1432/FightClass/blob/110673c90dd565e0c245a985b00bace6c034187a/src/career/Progress.ts#L39-L57) |
| Оптимизация | [`f96b012`](https://github.com/Dedmos1432/FightClass/commit/f96b012dab36bde09ea2ac853bf2626afac81f18) · [проверка RGBA после сжатия](https://github.com/Dedmos1432/FightClass/blob/f96b012dab36bde09ea2ac853bf2626afac81f18/tools/build_delivery_assets.py#L31-L36) · [загрузка выбранных атласов](https://github.com/Dedmos1432/FightClass/blob/f96b012dab36bde09ea2ac853bf2626afac81f18/src/assets/deliveryAssets.ts#L34-L48) |
| Сенсорная проверка | [`a193d67`](https://github.com/Dedmos1432/FightClass/commit/a193d67e7497a5fa46526d39ca13b3a5301ef405) · [маршрут через качалку и жим касаниями](https://github.com/Dedmos1432/FightClass/blob/a193d67e7497a5fa46526d39ca13b3a5301ef405/tests/touch.spec.ts#L43-L107) · [поворот посреди жима](https://github.com/Dedmos1432/FightClass/blob/a193d67e7497a5fa46526d39ca13b3a5301ef405/tests/orientation.spec.ts#L117-L129) |

[PERFORMANCE_NOTES.md](PERFORMANCE_NOTES.md) содержит замеры, статус проверки браузеров и телефона и [известные проблемы и ограничения](PERFORMANCE_NOTES.md#известные-проблемы-и-ограничения).

## ДЗ 5. Аналитика

[План и карта событий](ANALYTICS_PLAN.md) · [Отчёт и расчёты](ANALYTICS_PLAN.md#отчёт-по-живым-данным) · [Три вывода](ANALYTICS_PLAN.md#три-вывода) · [Посещения по псевдонимам](ANALYTICS_PLAN.md#участие-и-псевдонимы)

**1 октября — 30 декабря 2026 года**, GitHub Pages, счётчик Яндекс Метрики `114793165`. Зарегистрировано **11 уникальных посетителей**, 12 визитов и 14 просмотров.

[Приглашение в Telegram](ANALYTICS_PLAN.md#приглашение-в-telegram) опубликовано в учебной группе из **74 участников** по данным на момент снимка. Сколько участников прочитали сообщение и перешли в игру, установить нельзя.

**Воронка по посетителям** — 11 открыли страницу → 8 начали или продолжили игру → 2 начали первый карьерный матч → 1 впервые победил. Итоговая конверсия — **9,09 %**. Наибольшая потеря — 6 из 8 (75 %) между стартом игры и первым карьерным матчем. В число стартов входят 3 продолжения сохранения.

Снимки из Метрики — [посещаемость и период](docs/analytics/traffic-2026-10-01--12-30.jpg) · [воронка по шагам](docs/analytics/funnel-2026-10-01--12-30.jpg) · [события и параметры](docs/analytics/events-2026-10-01--12-30.jpg).

[`3fc9e20`](https://github.com/Dedmos1432/FightClass/commit/3fc9e2080ae872d2cdd21206874bfb413ec95470) · [инициализация счётчика и reachGoal](https://github.com/Dedmos1432/FightClass/blob/3fc9e2080ae872d2cdd21206874bfb413ec95470/src/platform/YandexMetrica.ts#L3-L34) · [старт, повтор, серия, время и стиль](https://github.com/Dedmos1432/FightClass/blob/3fc9e2080ae872d2cdd21206874bfb413ec95470/src/services/GameAnalytics.ts#L40-L98). [`e83180d`](https://github.com/Dedmos1432/FightClass/commit/e83180ddf92aa7c9c57147567fd7a42db3eb2d3a) · [вехи карьеры, обучения и тренировок](https://github.com/Dedmos1432/FightClass/blob/e83180ddf92aa7c9c57147567fd7a42db3eb2d3a/src/services/GameAnalytics.ts#L89-L107).
