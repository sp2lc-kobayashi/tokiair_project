// @ts-nocheck
/**
 * 別パターンのコードを取り込む。
 * 取り込み元のライブラリは、有効化も編集もしない。
 */

const derivedPatternFields = document.createElement('div');
derivedPatternFields.id = 'derive-pattern-fields';
derivedPatternFields.hidden = true;
derivedPatternFields.innerHTML =
  '<label>コピー元のパターン<select id="derive-pattern-source" style="width:100%"></select></label><label>コピー元のダイヤコード<select id="derive-pattern-code" style="width:100%"></select></label>';
$('derive-palette-field').before(derivedPatternFields);
function derivedPatternCatalog() {
  const store = readSeasonPatterns(),
    keys = [...new Set([...planLibrary.items.map(patternSeasonKey), ...Object.keys(store.seasons)])]
      .filter((key) => /^[SW]20\d{2}$/.test(key))
      .sort(),
    records = [];
  for (const key of keys) {
    const active = store.active[key] ?? 1,
      numbers = [...new Set([active, ...Object.keys(store.seasons[key] || {}).map(Number)])].sort(
        (a, b) => a - b
      );
    for (const number of numbers) {
      const snapshot = number === active ? captureSeasonPattern(key) : store.seasons[key]?.[number];
      if (snapshot?.items?.length)
        records.push({
          key,
          number,
          value: key + '|' + number,
          label: key.slice(1) + '年 ' + seasonPatternLabel(key, number),
          plans: snapshot.items,
        });
    }
  }
  return records;
}
function renderDerivedPatternSources(mode) {
  derivedPatternFields.hidden = mode !== 'pattern';
  if (mode !== 'pattern') return;
  const choices = derivedPatternCatalog(),
    currentKey = Toki.planListSeasonKey,
    currentNumber = seasonPatternNumber(currentKey);
  $('derive-pattern-source').replaceChildren(...choices.map((c) => new Option(c.label, c.value)));
  const other =
    choices.find((c) => c.key === currentKey && c.number !== currentNumber) ||
    choices.find((c) => c.key !== currentKey) ||
    choices[0];
  if (other) $('derive-pattern-source').value = other.value;
  renderDerivedPatternCodes();
}
function renderDerivedPatternCodes() {
  const record = derivedPatternCatalog().find((c) => c.value === $('derive-pattern-source').value),
    previous = $('derive-pattern-code').value;
  const plans = [...(record?.plans || [])].sort((a, b) =>
    a.name.localeCompare(b.name, 'ja', { numeric: true })
  );
  $('derive-pattern-code').replaceChildren(
    ...plans.map((p) => new Option(p.name + (p.locked ? '（ロック）' : ''), p.id))
  );
  if (plans.some((p) => p.id === previous)) $('derive-pattern-code').value = previous;
}
function selectedDerivedPatternSource() {
  const record = derivedPatternCatalog().find((c) => c.value === $('derive-pattern-source').value),
    plan = record?.plans.find((p) => p.id === $('derive-pattern-code').value);
  return plan ? { ...record, plan } : null;
}
function derivedPatternFlights(data) {
  const candidates = data.aogViewingDay ? data.aogTemplateFlights : data.flights;
  return structuredClone(
    (
      candidates ??
      data.periods?.[0]?.flights ??
      Object.values(data.days || {}).find((fs) => fs.length) ??
      []
    ).filter((f) => !f.charter && !f.readOnlyCharter)
  );
}
function derivedPatternRanges(data, destination) {
  const source = data.season?.from ? data.season : destination,
    offset = Date.parse(destination.from) - Date.parse(source.from),
    shift = (day) => new Date(Date.parse(day) + offset).toISOString().slice(0, 10),
    ranges = (data.periods || []).flatMap((p) =>
      (p.ranges?.length ? p.ranges : [p]).map((r) => ({ ...r, weekdays: r.weekdays || p.weekdays }))
    );
  if (!ranges.length) ranges.push(...(data.copiedPeriodRanges || []));
  return ranges.flatMap((r) => {
    if (!validDate(r.start) || !validDate(r.end)) return [];
    const start = shift(r.start),
      end = shift(r.end);
    if (start > destination.to || end < destination.from) return [];
    return [
      {
        start: start < destination.from ? destination.from : start,
        end: end > destination.to ? destination.to : end,
        weekdays: [...(r.weekdays || [0, 1, 2, 3, 4, 5, 6])],
      },
    ];
  });
}
$('derive-pattern-source').onchange = () => {
  renderDerivedPatternCodes();
  suggestDerivedCode();
};
$('derive-pattern-code').onchange = suggestDerivedCode;
