import { createApp } from 'vue';
import legacyCss from '../styles/index.css?inline';
import additionsCss from '../ui/additions.css?inline';
import App from '../ui/App.vue';
import { seasonContaining, seasonKey } from '../domain/season.ts';
import { openScheduleRepository } from '../repository/openScheduleRepository.ts';
import { appContextKey, createNotifier, createUiState } from './appContext.ts';
import { createScheduleStore } from './scheduleStore.ts';

/** 日本時間の今日。 */
const todayInJapan = () =>
  new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Tokyo' }).format(new Date());

/** 新しいアプリを起動する。保存データを開き(必要なら旧データを変換し)、画面を表示する。 */
export async function startApp(): Promise<void> {
  // 見た目は旧画面のスタイルをそのまま使い、旧画面にない要素のスタイルだけを後から足す。
  const style = document.createElement('style');
  style.textContent = `${legacyCss}
${additionsCss}`;
  document.head.append(style);

  const root = document.getElementById('app')!;
  let opened;
  let data;
  try {
    opened = await openScheduleRepository(localStorage);
    data = await opened.repository.load();
  } catch (error) {
    root.textContent = `保存データを開けませんでした。${(error as Error).message}`;
    return;
  }
  if (!data) {
    root.textContent = '保存データが見つかりません。';
    return;
  }

  const store = createScheduleStore(opened.repository, data);
  const ui = createUiState();
  const notifier = createNotifier();

  // 初期表示: 今日を含むシーズンがあればそれ、なければ最も新しいシーズン。
  const today = todayInJapan();
  const current = seasonContaining(today);
  const season =
    data.seasons.find((s) => s.key === seasonKey(current.kind, current.year)) ??
    data.seasons.at(-1);
  if (season) {
    ui.seasonKey = season.key;
    ui.date = today >= season.start && today <= season.end ? today : season.start;
  }

  window.addEventListener('beforeunload', () => void store.flush());

  createApp(App, { migration: opened.migration })
    .provide(appContextKey, {
      store,
      ui,
      notify: notifier.show,
      toastMessage: notifier.message,
      newId: () => crypto.randomUUID(),
    })
    .mount(root);
}
