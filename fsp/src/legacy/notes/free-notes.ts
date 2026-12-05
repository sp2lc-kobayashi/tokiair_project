// @ts-nocheck
/**
 * 日付ごとのメモを保持する。
 * メモはダイヤコードをまたいで共有され、フルバックアップにも含まれる。
 */

const FREE_NOTE_KEY = 'toki-daily-timeline-notes-v1';
function freeNoteRecords(day) {
  try {
    const records = JSON.parse(localStorage.getItem(FREE_NOTE_KEY) || '{}');
    return Array.isArray(records[day]) ? records[day] : [];
  } catch (error) {
    return [];
  }
}
function saveFreeNoteRecords(day, notes) {
  const records = JSON.parse(localStorage.getItem(FREE_NOTE_KEY) || '{}');
  records[day] = notes;
  localStorage.setItem(FREE_NOTE_KEY, JSON.stringify(records));
}
Toki.timelineNotesForDay = freeNoteRecords;
// Free-position notes belong to the regular schedule, independently of flights.
const freeNoteDialog = document.createElement('dialog');
freeNoteDialog.className = 'create-plan-dialog';
freeNoteDialog.innerHTML =
  '<h2>エリアのメモ</h2><label>内容<textarea id="free-note-text" rows="4" maxlength="500" style="width:100%;box-sizing:border-box"></textarea></label><label style="display:flex;align-items:center;gap:8px"><input id="free-note-issue" type="checkbox" style="width:auto;margin:0">要確認としてエラーに数える（1件）</label><p id="free-note-error" role="alert"></p><div class="actions"><button id="free-note-delete">削除</button><button id="free-note-close">閉じる</button><button id="free-note-save">保存</button></div>';
document.body.append(freeNoteDialog);
let freeNoteTarget = null,
  freeNoteSuppressClick = false;
function openFreeNote(note) {
  freeNoteTarget = { ...note, plan: currentBarPlan(), day: date };
  freeNoteDialog.querySelector('h2').textContent = date.replaceAll('-', '/') + ' のメモ';
  const locked = isCurrentPlanLocked();
  $('free-note-text').value = note.text || '';
  $('free-note-text').readOnly = locked;
  $('free-note-issue').checked = note.issue !== false;
  $('free-note-issue').disabled = locked;
  $('free-note-delete').hidden = locked || !note.id;
  $('free-note-save').hidden = locked;
  $('free-note-error').textContent = '';
  freeNoteDialog.showModal();
}
function validFreeNoteTarget() {
  return (
    freeNoteTarget &&
    !Toki.charterMode &&
    !isCurrentPlanLocked() &&
    currentBarPlan() === freeNoteTarget.plan &&
    date === freeNoteTarget.day
  );
}
$('free-note-close').onclick = () => freeNoteDialog.close();
$('free-note-save').onclick = () => {
  if (!validFreeNoteTarget()) return;
  const text = $('free-note-text').value.trim();
  if (!text) {
    $('free-note-error').textContent = 'メモの内容を入力してください。';
    return;
  }
  const { plan, day, ...note } = freeNoteTarget;
  note.id ||= 'N' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  note.aircraftName ||= state.machines.find((m) => m.id === note.aircraft)?.name || '';
  note.text = text;
  note.issue = $('free-note-issue').checked;
  try {
    saveFreeNoteRecords(day, [
      ...freeNoteRecords(day).filter((n) => n.id !== note.id),
      { ...note, day },
    ]);
  } catch (error) {
    $('free-note-error').textContent = 'メモを保存できませんでした。';
    return;
  }
  commit();
  freeNoteDialog.close();
};
$('free-note-delete').onclick = () => {
  if (!validFreeNoteTarget()) return;
  saveFreeNoteRecords(
    date,
    freeNoteRecords(date).filter((n) => n.id !== freeNoteTarget.id)
  );
  commit();
  freeNoteDialog.close();
};
function renderFreeNotes() {
  if (Toki.charterMode || Toki.dateViewUnset) return;
  if (state.timelineNotes?.length) {
    const previous = freeNoteRecords(date),
      seen = new Set(previous.map((n) => n.id));
    saveFreeNoteRecords(date, [
      ...previous,
      ...state.timelineNotes.filter((n) => !seen.has(n.id)).map((n) => ({ ...n, day: date })),
    ]);
    delete state.timelineNotes;
    save();
  }
  for (const note of freeNoteRecords(date)) {
    const track = [...$('timeline').querySelectorAll('.track')].find(
      (el) => el.dataset.aircraft === note.aircraft
    );
    if (!track) continue;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'timeline-free-note' + (note.issue ? ' is-issue' : '');
    button.dataset.noteId = note.id;
    button.title = note.text + '（右クリックで編集・ドラッグで移動）';
    button.textContent = (note.issue ? '⚠ ' : '✎ ') + note.text;
    button.style.left = Math.min(98, Math.max(0, note.x || 0)) + '%';
    button.style.top = Math.max(0, note.y || 0) + 'px';
    track.append(button);
    button.style.left =
      Math.max(
        0,
        Math.min(
          parseFloat(button.style.left),
          100 - (button.offsetWidth / track.clientWidth) * 100
        )
      ) + '%';
  }
}
const renderBeforeFreeNotes = render;
render = function () {
  renderBeforeFreeNotes();
  renderFreeNotes();
};
$('timeline').addEventListener(
  'contextmenu',
  (event) => {
    if (Toki.charterMode) return;
    const memo = event.target.closest('.timeline-free-note'),
      track = event.target.closest('.track');
    if (!track || event.target.closest('[data-focus]')) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    closeBarMenu();
    if (memo) {
      const note = freeNoteRecords(date).find((n) => n.id === memo.dataset.noteId);
      if (note) openFreeNote(note);
      return;
    }
    if (isCurrentPlanLocked()) {
      toast('メモを追加するにはロックを解除してください。');
      return;
    }
    if (Toki.dateViewUnset || !selectedPlan()) {
      toast('ダイヤコードを開いてからメモを追加してください。');
      return;
    }
    const rect = track.getBoundingClientRect();
    openFreeNote({
      aircraft: track.dataset.aircraft,
      x: Math.max(0, Math.min(100, ((event.clientX - rect.left) / rect.width) * 100)),
      y: Math.max(0, event.clientY - rect.top),
      issue: true,
    });
  },
  true
);
$('timeline').addEventListener(
  'click',
  (event) => {
    if (freeNoteSuppressClick) {
      freeNoteSuppressClick = false;
      event.preventDefault();
      event.stopImmediatePropagation();
      return;
    }
    const memo = event.target.closest('.timeline-free-note');
    if (!memo) return;
    event.stopImmediatePropagation();
    const note = freeNoteRecords(date).find((n) => n.id === memo.dataset.noteId);
    if (note) openFreeNote(note);
  },
  true
);
$('timeline').addEventListener(
  'pointerdown',
  (event) => {
    const button = event.target.closest('.timeline-free-note');
    if (!button || event.button !== 0) return;
    event.stopImmediatePropagation();
    if (isCurrentPlanLocked()) return;
    const note = freeNoteRecords(date).find((n) => n.id === button.dataset.noteId);
    if (!note) return;
    const rect = button.parentElement.getBoundingClientRect(),
      origin = { x: event.clientX, y: event.clientY },
      start = { x: note.x, y: note.y };
    let moved = false;
    const move = (e) => {
      if (Math.hypot(e.clientX - origin.x, e.clientY - origin.y) < 4 && !moved) return;
      moved = true;
      event.preventDefault();
      note.x = Math.max(
        0,
        Math.min(
          Math.max(0, 100 - (button.offsetWidth / rect.width) * 100),
          start.x + ((e.clientX - origin.x) / rect.width) * 100
        )
      );
      note.y = Math.max(0, Math.min(rect.height - 24, start.y + e.clientY - origin.y));
      button.style.left = note.x + '%';
      button.style.top = note.y + 'px';
    };
    const end = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      if (moved) {
        saveFreeNoteRecords(
          date,
          freeNoteRecords(date).map((n) => (n.id === note.id ? note : n))
        );
        freeNoteSuppressClick = true;
        setTimeout(() => {
          freeNoteSuppressClick = false;
        }, 400);
        commit();
      }
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end, { once: true });
  },
  true
);
render();

function renderIntegratedFreeNotes(day, start = 360, end = 1320) {
  const chart = $('integrated-preview-timeline'),
    tracks = [...chart.querySelectorAll('[data-preview-aircraft]')];
  for (const note of freeNoteRecords(day)) {
    const name = note.aircraftName || state.machines.find((m) => m.id === note.aircraft)?.name;
    const track =
      tracks.find((t) =>
        name ? t.dataset.previewMachine === name : t.dataset.previewAircraft === note.aircraft
      ) || tracks.find((t) => t.dataset.previewAircraft === '');
    if (!track) continue;
    const label = document.createElement('div');
    label.className = 'integrated-free-note' + (note.issue ? ' is-issue' : '');
    label.textContent = (note.issue ? '⚠ ' : '✎ ') + note.text;
    label.title = note.text;
    const minute = 360 + (Math.min(100, Math.max(0, note.x || 0)) / 100) * 960;
    label.style.left =
      Math.max(0, Math.min(98, ((minute - start) / Math.max(60, end - start)) * 100)) + '%';
    label.style.top = Math.max(0, note.y || 0) + 'px';
    track.append(label);
    label.style.left =
      Math.max(
        0,
        Math.min(parseFloat(label.style.left), 100 - (label.offsetWidth / track.clientWidth) * 100)
      ) + '%';
    const lane = track.closest('.lane');
    lane.style.minHeight =
      Math.max(parseFloat(lane.style.minHeight) || 100, (note.y || 0) + label.offsetHeight + 8) +
      'px';
  }
}
