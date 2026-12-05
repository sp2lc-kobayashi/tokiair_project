// @ts-nocheck
/**
 * 編集画面での日付移動を、選択中の運航シーズンの範囲内に制限する。
 */

function editorSeasonBounds() {
  return chosenEventSeason() || state.season || calendarSeason();
}
function refreshEditorDateBounds() {
  const season = editorSeasonBounds();
  $('date').min = season.from;
  $('date').max = season.to;
  $('prev').disabled = date <= season.from;
  $('next').disabled = date >= season.to;
}
const selectDateBeforeSeasonBounds = selectAppliedDate;
selectAppliedDate = function (day, ...args) {
  const season = editorSeasonBounds();
  if (day < season.from || day > season.to) {
    $('date').value = date;
    toast(
      `${season.kind}${String(season.year).slice(-2)} の期間（${season.from}〜${season.to}）内の日付を選択してください。`
    );
    return;
  }
  return selectDateBeforeSeasonBounds(day, ...args);
};
const renderBeforeSeasonBounds = render;
render = function () {
  renderBeforeSeasonBounds();
  refreshEditorDateBounds();
};
function alignEditorToSelectedSeason() {
  const season = editorSeasonBounds();
  if (date < season.from || date > season.to) selectAppliedDate(season.from);
  refreshEditorDateBounds();
}
const openSeasonBeforeDateBounds = openSeason;
openSeason = function (...args) {
  openSeasonBeforeDateBounds(...args);
  alignEditorToSelectedSeason();
};
const changeYearBeforeDateBounds = $('season-year').onchange;
$('season-year').onchange = function (...args) {
  changeYearBeforeDateBounds.apply(this, args);
  alignEditorToSelectedSeason();
};
alignEditorToSelectedSeason();
