import type { GoalReporter } from '../services/GameAnalytics';

const COUNTER_ID = 114793165;
const TAG_URL = `https://mc.yandex.ru/metrika/tag.js?id=${COUNTER_ID}`;
type Metrica = ((...args: unknown[]) => void) & { a?: IArguments[]; l?: number };

export function initializeMetrica(pagesBuild: boolean): GoalReporter | undefined {
  if (!pagesBuild || location.origin !== 'https://dedmos1432.github.io' || !location.pathname.startsWith('/FightClass/')) return;

  const browser = window as Window & { ym?: Metrica };
  const script = document.createElement('script');
  script.async = true;
  script.src = TAG_URL;
  const queue: Metrica = function () {
    queue.a ??= [];
    if (queue.a.length < 400) queue.a.push(arguments);
  };
  if (!browser.ym) browser.ym = Object.assign(queue, { l: Date.now() });
  let available = true;
  script.addEventListener('error', () => {
    available = false;
    if (browser.ym === queue) queue.a = [];
  }, { once: true });

  try {
    browser.ym(COUNTER_ID, 'init', {
      ssr: true, webvisor: false, clickmap: false, ecommerce: false, trackLinks: false,
      url: location.href, referrer: document.referrer,
    });
    document.head.append(script);
  } catch { return; }

  return (goal, params) => { if (available) browser.ym?.(COUNTER_ID, 'reachGoal', goal, params); };
}
