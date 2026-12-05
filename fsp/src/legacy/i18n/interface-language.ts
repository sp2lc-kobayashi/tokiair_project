// @ts-nocheck
/**
 * 画面表示をオフラインで翻訳する。
 * 元の文言を保持するため、損失なく表示言語を切り替えられる。
 */

const languageMessages = {
  定期便: 'Scheduled flights',
  チャーター: 'Charter',
  イベント: 'Events',
  設定: 'Settings',
  統合スケジュール: 'Integrated schedule',
  路線別データ: 'Route data',
  機材別データ: 'Aircraft data',
  空港別データ: 'Airport data',
  便数データ: 'Flight counts',
  ダイヤ一覧: 'Timetable overview',
  ダイヤパレット: 'Timetable palette',
  乗員セット: 'Crew sets',
  '作成・編集': 'Create / Edit',
  '出力・確認': 'Reports',
  バックアップ: 'Backup',
  全データを保存: 'Save all data',
  全データを読込: 'Load all data',
  EXCEL出力: 'EXCEL export',
  Excel出力: 'Export to Excel',
  SSIM出力: 'SSIM export',
  作成したダイヤコード: 'Timetable codes',
  作成したチャーターコード: 'Charter codes',
  作成したイベント: 'Saved events',
  年度: 'Year',
  シーズン: 'Season',
  夏ダイヤ: 'Summer schedule',
  冬ダイヤ: 'Winter schedule',
  適用中: 'Applied',
  未適用: 'Unapplied',
  未設定: 'Not set',
  未割当: 'Unassigned',
  未割り当て: 'Unassigned',
  機種未設定: 'Aircraft type not set',
  新規作成: 'New',
  空のダイヤ: 'Empty timetable',
  表示中をコピー: 'Copy current',
  別パターン: 'Other pattern',
  パレット: 'Palette',
  閉じる: 'Close',
  キャンセル: 'Cancel',
  削除: 'Delete',
  編集: 'Edit',
  名前変更: 'Rename',
  追加: 'Add',
  コピー: 'Copy',
  保存: 'Save',
  変更: 'Change',
  '登録・更新': 'Save / Update',
  登録: 'Register',
  '登録・更新しました。': 'Saved.',
  '保存しました。': 'Saved.',
  入力をクリア: 'Clear',
  適用: 'Apply',
  適用済み: 'Applied',
  適用済みダイヤに戻す: 'Revert to applied timetable',
  ロック: 'Lock',
  ロック解除: 'Unlock',
  戻る: 'Undo',
  進む: 'Redo',
  今日: 'Today',
  適用期間: 'Application periods',
  運航カレンダー: 'Operating calendar',
  期間総便数: 'Total flights',
  総提供座席数: 'Total seats',
  総ブロックタイム: 'Total block time',
  総エラー件数: 'Total issues',
  総運航時間: 'Total operating time',
  運航便数: 'Flights',
  提供座席数: 'Seats offered',
  エラー: 'Issues',
  チェック: 'Issues',
  総便数: 'Total flights',
  確認済みの座席ブロックを反映: 'Confirmed seat blocks included',
  '機材別 総ブロックタイム': 'Total block time by aircraft',
  機材: 'Aircraft',
  機番: 'Registration',
  機種: 'Aircraft type',
  開始空港: 'Starting airport',
  出発空港: 'Departure airport',
  到着空港: 'Arrival airport',
  空港: 'Airport',
  空港名: 'Airport name',
  路線: 'Route',
  便名: 'Flight number',
  便数: 'Flights',
  タイトル: 'Title',
  メモ: 'Note',
  内容: 'Details',
  区分: 'Category',
  項目: 'Item',
  '内容・便名': 'Details / Flight',
  出発: 'Departure',
  到着: 'Arrival',
  '出発 JST': 'Departure JST',
  '到着 JST': 'Arrival JST',
  日付: 'Date',
  曜日: 'Weekday',
  開始日: 'Start date',
  終了日: 'End date',
  表示期間: 'Date range',
  '年度・シーズンで設定': 'Set by year / season',
  集計期間: 'Reporting period',
  ダイヤ期間: 'Schedule period',
  期間指定: 'Custom dates',
  日付で指定中: 'Custom date range',
  すべて: 'All',
  すべての路線: 'All routes',
  すべての便: 'All flights',
  すべての機材: 'All aircraft',
  すべての空港: 'All airports',
  すべての年度: 'All years',
  '夏・冬ダイヤ': 'Summer and winter',
  便の種類: 'Flight type',
  集計単位: 'Group by',
  路線別: 'By route',
  便別: 'By flight',
  表示: 'View',
  期間便数: 'Flights in period',
  期間提供席数: 'Seats in period',
  期間合計: 'Period total',
  便別合計: 'Flight total',
  路線別合計: 'Route total',
  合計: 'Total',
  運航日: 'Operating dates',
  運航曜日: 'Days',
  運航日数: 'Operating days',
  別ウィンドウで表示: 'Open in new window',
  配布用時刻表: 'Station timetable',
  運航便の編集: 'Edit flights',
  チャーター便の編集: 'Edit charter flights',
  機材変更: 'Change aircraft',
  機材一括変更: 'Batch aircraft change',
  当日の機材変更: 'Aircraft change for this date',
  元の機材に戻す: 'Restore original aircraft',
  対象機材: 'Target aircraft',
  使用不可機材: 'Unavailable aircraft',
  全日運航不可: 'Unavailable all day',
  '便数・稼働時間': 'Flights / Operating hours',
  '機材整備・イベント': 'Maintenance / Events',
  運航集計: 'Operating totals',
  計画提供座席数: 'Planned seats',
  予約座席数: 'Booked seats',
  予約データ未登録: 'Booking data unavailable',
  ダイヤ: 'Timetable',
  ダイヤコード: 'Timetable code',
  チャーターコード: 'Charter code',
  チャーター名: 'Charter name',
  全体: 'General',
  エリアのメモ: 'Area note',
  'メモ・手動エラー': 'Note / Manual issue',
  '要確認としてエラーに数える（1件）': 'Count as an issue requiring review (1)',
  'メモの内容を入力してください。': 'Enter a note.',
  'メモを追加するにはロックを解除してください。': 'Unlock the timetable to add a note.',
  'ダイヤコードを開いてからメモを追加してください。': 'Open a timetable code before adding a note.',
  要確認: 'Review required',
  手動メモ: 'Manual note',
  日別メモ: 'Daily notes',
  運航不可: 'Unavailable',
  欠航: 'Cancelled',
  遅延: 'Delayed',
  早発: 'Early departure',
  便名登録に追加: 'Add to flight register',
  この便を削除: 'Delete this flight',
  ダイヤコードを変更: 'Rename timetable code',
  コピーを作成: 'Create a copy',
  ダイヤの新規作成: 'New timetable',
  コピー元のパターン: 'Source pattern',
  コピー元のダイヤコード: 'Source timetable code',
  コピー元のパレット: 'Source palette',
  '作成先の年度・シーズン': 'Destination year / season',
  新しいダイヤコード: 'New timetable code',
  作成して編集: 'Create and edit',
  '便を入れていないダイヤコードを作成します。': 'Create an empty timetable code.',
  'パレットの便と機材設定をコピーします。': 'Copy flights and aircraft settings from a palette.',
  '別パターンのダイヤコードから便・機材・適用期間をコピーします。':
    'Copy flights, aircraft and application periods from another pattern.',
  '作成先で適用期間・曜日を設定し、「適用」を押すと反映されます。':
    'Set application dates and weekdays, then select Apply.',
  パターン名を変更: 'Rename pattern',
  名前: 'Name',
  別パターンを削除: 'Delete alternate pattern',
  '＋ 別パターンを作成': '+ Create another pattern',
  '＋ 期間を追加': '+ Add period',
  '＋ 適用期間を追加': '+ Add application period',
  '＋ 便を追加': '+ Add flight',
  '＋ チャーター便を追加': '+ Add charter flight',
  '＋ セットを追加': '+ Add crew set',
  '＋ 機材を追加': '+ Add aircraft',
  Excelからダイヤを作成: 'Create timetable from Excel',
  Excelから読込: 'Import from Excel',
  貼り付けたセルを取り込む: 'Import pasted cells',
  便を追加: 'Add flight',
  '年度・シーズン': 'Year / Season',
  表の段: 'Table row',
  新潟: 'Niigata',
  '札幌（丘珠）': 'Sapporo (Okadama)',
  札幌: 'Sapporo',
  '名古屋（中部）': 'Nagoya (Chubu)',
  名古屋: 'Nagoya',
  神戸: 'Kobe',
  佐渡: 'Sado',
  成田: 'Narita',
  米子: 'Yonago',
  松山: 'Matsuyama',
  佐賀: 'Saga',
  新潟空港: 'Niigata Airport',
  丘珠空港: 'Okadama Airport',
  神戸空港: 'Kobe Airport',
  成田国際空港: 'Narita International Airport',
  中部国際空港: 'Chubu Centrair International Airport',
  空港の登録: 'Airport registration',
  空港コード: 'Airport code',
  便名登録: 'Flight register',
  出発空港と到着空港を入れ替え: 'Swap departure and arrival airports',
  ブロックタイム: 'Block time',
  バー色: 'Bar color',
  新規便の初期出発空港: 'Default departure airport',
  新規便の初期到着空港: 'Default arrival airport',
  便を追加するときの初期空港: 'Default airports for new flights',
  '空港・委託先の時間制約': 'Airport / contractor time restrictions',
  最低折り返し時間: 'Minimum turnaround',
  検討機数: 'Number of aircraft',
  稼働開始日: 'In-service date',
  最近使った色: 'Recent colors',
  イベント名: 'Event name',
  対象機体: 'Aircraft',
  機体指定なし: 'No specific aircraft',
  枠の色: 'Border color',
  'この期間は運航不可（全日）': 'Unavailable for the whole day throughout this period',
  選択シーズンの全ダイヤ共通: 'Shared by all timetables in this season',
  イベント未設定: 'No events',
  '勤務開始〜終了': 'Duty start / End',
  '勤務時間（1日）': 'Daily duty time',
  最長勤務時間: 'Maximum duty time',
  '勤務時間別の便数・対象日': 'Flights and dates by duty hours',
  出発便: 'Departures',
  到着便: 'Arrivals',
  出発便提供席数: 'Departure seats',
  '出発便／到着便（1日）': 'Departures / Arrivals per day',
  シフト: 'Shift',
  空港別合計: 'Airport totals',
  日別勤務時間: 'Daily duty hours',
  発着一覧: 'Arrivals / Departures',
  発着: 'Arrivals / Departures',
  相手先空港: 'Other airport',
  運航なし: 'No flights',
  前日: 'Previous day',
  翌日: 'Next day',
  機材別合計: 'Aircraft totals',
  月別機材データ: 'Monthly aircraft data',
  月別便数: 'Monthly flights',
  月別コード内訳: 'Monthly breakdown by code',
  期間コード合計: 'Period totals by code',
  累積便数: 'Cumulative flights',
  累積BT: 'Cumulative BT',
  月別BT: 'Monthly BT',
  期間ブロックタイム: 'Block time in period',
  座席未設定便数: 'Flights with seat count not set',
  未設定便数: 'Incomplete flights',
  出力: 'Export',
  指定方法: 'Selection method',
  '出力しました。': 'Export completed.',
  運航日カレンダー: 'Operating date calendar',
  日別明細: 'Daily details',
  '1便の提供席数': 'Seats per flight',
  '運航期間（初日〜最終日）': 'Operating period (first to last)',
  確認済ブロック: 'Confirmed seat blocks',
  機材座席数: 'Aircraft seats',
  '座席数変更・確認記録': 'Seat changes / Review history',
  座席ブロック: 'Seat block',
  '座席数セル（右クリックで座席ブロック）': 'Seats (right-click for seat blocking)',
  申請: 'Request',
  承認: 'Approve',
  確認: 'Review',
  座席ブロック未確認: 'Unconfirmed seat block',
  座席未設定: 'Seat count not set',
  選択日: 'Selected date',
  復旧用データを書き出す: 'Export recovery data',
  AOG一覧: 'AOG list',
  対象日: 'Date',
  状態: 'Status',
  保存日時: 'Saved at',
  開く: 'Open',
  保存済み: 'Saved',
  検討中: 'Draft',
  対応日: 'Response date',
  AOG対応あり: 'AOG response available',
  AOG対応を開く: 'Open AOG response',
  AOG対応: 'AOG response',
  自動リダイヤ案: 'Automatic recovery proposals',
  リダイヤ案: 'Recovery proposal',
  当日のリダイヤ: 'Recovery timetable for the day',
  確定: 'Confirm',
  検討中に戻す: 'Return to draft',
  元ダイヤに戻す: 'Restore original timetable',
  オリジナルに戻す: 'Restore original',
  '理由・対応メモ': 'Reason / Response notes',
  元のダイヤ: 'Original timetable',
  フライトを追加: 'Add flight',
  '＋ フェリーフライト': '+ Ferry flight',
  '＋ 追加便': '+ Additional flight',
  元のダイヤへ戻す: 'Restore original timetable',
  ダイヤを比較: 'Compare timetables',
  編集するダイヤパレット: 'Edit timetable palette',
  '＋新規': '+ New',
  '＋ 新規': '+ New',
  名前を変更: 'Rename',
  定期便に貼付: 'Paste to scheduled timetable',
  パレットを選択: 'Select palette',
  選択したパレットをExcel出力: 'Export selected palettes to Excel',
  '出発・到着時刻': 'Departure / Arrival times',
  '便間 分': 'Turnaround (min)',
  次便: 'Next flight',
  新規: 'New',
  この案に読込: 'Load into this option',
  作成: 'Create',
  ダイヤを選択: 'Select timetable',
  機材を選択: 'Select aircraft',
  日付を選択: 'Select date',
  すべての日: 'All days',
  機材ID: 'Aircraft ID',
  'タイトル メモ': 'Title / Note',
  便間: 'Turnaround',
  乗員: 'Crew',
  セット: 'Set',
  勤務時間: 'Duty time',
  担当便: 'Assigned flights',
  適用日: 'Application dates',
  適用日数: 'Applied days',
  適用状態: 'Application status',
  'ロック状態を保存できませんでした。': 'Could not save the lock status.',
  'ロックを解除してからAcceptしてください。': 'Unlock the timetable before accepting issues.',
  'ロックを解除してから変更してください。': 'Unlock the timetable before editing.',
  'ロック中のダイヤは変更できません。': 'This timetable is locked.',
  'ロック中のダイヤは削除できません。先にロックを解除してください。':
    'Unlock the timetable before deleting it.',
  'ロック中です。編集するには上部のロックを解除してください。':
    'Locked. Unlock using the button above before editing.',
  '保存できませんでした。': 'Could not save.',
  'メモを保存できませんでした。': 'Could not save the note.',
  '選択した条件に出力できる便がありません。': 'No flights match the export conditions.',
  '開始日・終了日を確認してください。': 'Check the start and end dates.',
  '開始日・終了日を正しく指定してください。': 'Enter a valid start and end date.',
  'この条件に該当する適用済みの便はありません。': 'No applied flights match these conditions.',
  'この条件に該当する適用済みの運航便はありません。': 'No applied flights match these conditions.',
  'この日に適用されている定期便ダイヤがありません。':
    'No scheduled timetable is applied to this date.',
  '当日の機材変更を保存しました。': 'Aircraft changes for this date were saved.',
  '選択した便の当日の機材を変更しました。ダイヤコードはそのままです。':
    'Changed aircraft for the selected flights on this date. The timetable code is unchanged.',
  'パターン名を変更しました。': 'Pattern renamed.',
  '別パターンを削除しました。': 'Alternate pattern deleted.',
  '元のパターンは削除できません。': 'The original pattern cannot be deleted.',
  '名前は1〜40文字で入力してください。': 'Enter a name of 1–40 characters.',
  '同じシーズンに同名のパターンがあります。':
    'A pattern with that name already exists in this season.',
  'コピー元のパターンとダイヤコードを選択してください。':
    'Select a source pattern and timetable code.',
  'ダイヤは最大100件です。': 'Up to 100 timetable codes can be created.',
  'Excel出力に失敗しました：': 'Excel export failed:',
  'Excel出力に失敗しました。': 'Excel export failed.',
  '出力できません：': 'Export failed:',
  '読み込めません：': 'Import failed:',
  '保存できませんでした：': 'Save failed:',
  出力対象: 'Export selection',
  '選択した年度・シーズンに作成済みのダイヤコードがありません。':
    'No timetable codes exist for the selected year / season.',
  '選択した期間の運航カレンダーと各ダイヤのダイヤバーを出力します。':
    'Export operating calendars and timetable bars for the selected period.',
  '表示の言語を選択できます。設定はこのブラウザーに保存されます。':
    'Choose the display language. Your preference is saved in this browser.',
  日曜日: 'Sun',
  月曜日: 'Mon',
  火曜日: 'Tue',
  水曜日: 'Wed',
  木曜日: 'Thu',
  金曜日: 'Fri',
  土曜日: 'Sat',
  日: 'Sun',
  月: 'Mon',
  火: 'Tue',
  水: 'Wed',
  木: 'Thu',
  金: 'Fri',
  土: 'Sat',
  青: 'Blue',
  黄緑: 'Lime',
  黄: 'Yellow',
  紫: 'Purple',
  桃: 'Pink',
  橙: 'Orange',
  赤: 'Red',
  緑: 'Green',
  灰: 'Gray',
  白: 'White',
  黒: 'Black',
};

Object.assign(languageMessages, {
  ダイヤ編集に戻る: 'Back to timetable',
  登録済: 'Registered',
  登録済み: 'Registered',
  未登録: 'Not registered',
  リストの表示名: 'Display name in lists',
  表示名を保存: 'Save display name',
  所在地: 'Location',
  '運用時間・利用時間': 'Operating hours',
  '滑走路長・幅': 'Runway length / Width',
  備考: 'Notes',
  出典資料を見る: 'View source',
  確認日: 'Checked on',
  選択した空港を登録: 'Register selected airport',
  選択肢から外す: 'Remove from choices',
  日本の空港を検索: 'Search airports in Japan',
  '空港名・空港コード・都道府県で検索': 'Search by airport name, code or prefecture',
  IATAコードなし: 'No IATA code',
  時刻パターン: 'Time patterns',
  運航便: 'Flights',
  提供席: 'Seats offered',
  便: 'flights',
  件: 'issues',
  年: 'Year',
  '便間（分）': 'Turnaround (min)',
  '到着（自動）': 'Arrival (auto)',
  色: 'Color',
  配置: 'Layout',
  縦に並べる: 'Stack vertically',
  横に並べる: 'Place side by side',
  編集中: 'Editing',
  '整備・イベント': 'Maintenance / Events',
  '時間＋分': 'Hours + minutes',
  Accept済みを除く: 'Excluding accepted issues',
  '範囲選択 → 右クリックで機材変更': 'Drag to select → Right-click to change aircraft',
  定期便の設定へ: 'Open scheduled timetable',
  '機材 ／ 開始空港': 'Aircraft / Starting airport',
  '設定した条件内で不整合はありません。': 'No conflicts under the configured conditions.',
  '対象期間に運航便はありません。': 'No flights in the selected period.',
  '適用済みの便を集計しています。提供座席数は機種別座席設定と確認済み座席ブロックを反映します。「運航日」から各日を確認できます。':
    'Applied flights only. Seats reflect aircraft capacity and confirmed seat blocks. Expand Operating dates to view individual days.',
  '適用済みの便を当日の機材で集計。累積は選択期間の開始日から各月末まで。ブロックタイムは時間＋分で表示します。':
    'Applied flights are grouped by the aircraft used on each date. Cumulative totals run from the start date to each month-end. Block time is shown as hours + minutes.',
  '適用済みの運航便を集計。勤務時間は最初の出発便の90分前から最後の出発便の30分後まで（便間の待機を含む）です。出発便がない日は「—」と表示します。実際の勤務シフト・休憩は含めません。提供座席数は出発便分です。':
    'Applied flights only. Duty runs from 90 minutes before the first departure to 30 minutes after the last departure, including waiting time. Dates without departures show a dash. Actual shifts and breaks are not included. Seats cover departures only.',
  '「↑」「↓」または「⋮⋮」のドラッグで順番を変更できます。「編集」で上の編集画面に切り替えます。各案の便・時刻・機材は独立して設定できます。運航カレンダーには反映しません。':
    'Use ↑ / ↓ or drag ⋮⋮ to reorder. Edit opens the editor above. Each option has independent flights, times and aircraft. Changes are not applied to the operating calendar.',
  S27の復旧確認: 'S27 recovery review',
  '現在の保存データとバックアップにS27が見つかりません。復旧用データの確認が必要です。':
    'S27 was not found in the saved data or backups. Review the recovery data.',
  春分の日: 'Vernal Equinox Day',
  秋分の日: 'Autumnal Equinox Day',
  振替休日: 'Substitute holiday',
  昭和の日: 'Showa Day',
  憲法記念日: 'Constitution Memorial Day',
  みどりの日: 'Greenery Day',
  こどもの日: "Children's Day",
  海の日: 'Marine Day',
  山の日: 'Mountain Day',
  敬老の日: 'Respect for the Aged Day',
  スポーツの日: 'Sports Day',
  元日: "New Year's Day",
  成人の日: 'Coming of Age Day',
  建国記念の日: 'National Foundation Day',
  天皇誕生日: "Emperor's Birthday",
  文化の日: 'Culture Day',
  勤労感謝の日: 'Labor Thanksgiving Day',
  国民の休日: 'National holiday',
  'Language / 言語': 'Language',
  東京: 'Tokyo',
  稚内: 'Wakkanai',
  釧路: 'Kushiro',
  函館: 'Hakodate',
  仙台: 'Sendai',
  広島: 'Hiroshima',
  高松: 'Takamatsu',
  高知: 'Kochi',
  福岡: 'Fukuoka',
  北九州: 'Kitakyushu',
  長崎: 'Nagasaki',
  熊本: 'Kumamoto',
  大分: 'Oita',
  宮崎: 'Miyazaki',
  鹿児島: 'Kagoshima',
  那覇: 'Naha',
  旭川: 'Asahikawa',
  帯広: 'Obihiro',
  秋田: 'Akita',
  山形: 'Yamagata',
  山口宇部: 'Yamaguchi Ube',
  利尻: 'Rishiri',
  礼文: 'Rebun',
  奥尻: 'Okushiri',
  中標津: 'Nakashibetsu',
  紋別: 'Monbetsu',
  女満別: 'Memanbetsu',
  青森: 'Aomori',
  花巻: 'Hanamaki',
  大館能代: 'Odate Noshiro',
  庄内: 'Shonai',
  福島: 'Fukushima',
  大島: 'Oshima',
  新島: 'Niijima',
  神津島: 'Kozushima',
  三宅島: 'Miyakejima',
  八丈島: 'Hachijojima',
  富山: 'Toyama',
  能登: 'Noto',
  福井: 'Fukui',
  松本: 'Matsumoto',
  静岡: 'Shizuoka',
  南紀白浜: 'Nanki Shirahama',
  鳥取: 'Tottori',
  隠岐: 'Oki',
  出雲: 'Izumo',
  石見: 'Iwami',
  岡山: 'Okayama',
  対馬: 'Tsushima',
  小値賀: 'Ojika',
  福江: 'Fukue',
  上五島: 'Kamigoto',
  壱岐: 'Iki',
  種子島: 'Tanegashima',
  屋久島: 'Yakushima',
  奄美: 'Amami',
  喜界: 'Kikai',
  徳之島: 'Tokunoshima',
  沖永良部: 'Okinoerabu',
  与論: 'Yoron',
  粟国: 'Aguni',
  久米島: 'Kumejima',
  慶良間: 'Kerama',
  南大東: 'Minamidaito',
  北大東: 'Kitadaito',
  伊江島: 'Iejima',
  宮古: 'Miyako',
  下地島: 'Shimojishima',
  多良間: 'Tarama',
  石垣: 'Ishigaki',
  波照間: 'Hateruma',
  与那国: 'Yonaguni',
  調布: 'Chofu',
  但馬: 'Tajima',
  岡南: 'Konan',
  天草: 'Amakusa',
  大分県央: 'Oita Ken-o',
  八尾: 'Yao',
  三沢: 'Misawa',
  新千歳: 'New Chitose',
  関西: 'Kansai',
  大阪: 'Osaka',
  茨城: 'Ibaraki',
  百里: 'Hyakuri',
  '名古屋（小牧）': 'Nagoya (Komaki)',
  '東京（羽田）': 'Tokyo (Haneda)',
});
Object.assign(languageMessages, {
  プロペラ交換: 'Propeller replacement',
  '予備 プロペラ交換': 'Spare propeller replacement',
  予備プロペラ交換: 'Spare propeller replacement',
  耐空検査: 'Airworthiness inspection',
  重整備: 'Heavy maintenance',
  整備: 'Maintenance',
  定期整備: 'Scheduled maintenance',
  エンジン交換: 'Engine replacement',
  エンジン点検: 'Engine inspection',
  エンジン洗浄: 'Engine wash',
  予備: 'Spare',
  点検: 'Inspection',
  訓練: 'Training',
  機体点検: 'Aircraft inspection',
  ござれや花火大会: 'Gozareya Fireworks Festival',
  花火大会: 'Fireworks festival',
});
Object.assign(languageMessages, {
  '各ダイヤでセットを選び、担当する便をクリックしてください。もう一度押すと、その便をセットから外せます。':
    'Select a crew set for each timetable, then click the flights it operates. Click a flight again to remove it from that set.',
  '乗員セットを保存できませんでした。': 'Could not save the crew sets.',
  '先にこのダイヤの「＋ セットを追加」を押してください。':
    'Select + Add crew set for this timetable first.',
  '別のセットに割り当て済みです。そのセットから外してから選択してください。':
    'This flight is assigned to another crew set. Remove it from that set first.',
  'このシーズンにはダイヤコードがありません。': 'No timetable codes exist for this season.',
  '勤務 未確定': 'Duty not confirmed',
  勤務: 'Duty',
});
Object.assign(languageMessages, { 表示シーズン: 'Display season' });
Object.assign(languageMessages, {
  '使用不可の機材（当日）': 'Unavailable aircraft (this date)',
  'チェックした機材への割り当てを禁止します。': 'Selected aircraft cannot be assigned to flights.',
  AOG解除: 'Clear AOG restriction',
  リダイヤ案を追加: 'Add recovery proposal',
  過去のリダイヤ案: 'Previous recovery proposals',
  現在のプランを複製: 'Duplicate current proposal',
  リダイヤプラン: 'Recovery proposal',
  編集中のリダイヤプラン: 'Recovery proposal being edited',
  元ダイヤから新しいリダイヤプランを作成します:
    'Create a new recovery proposal from the original timetable',
  AOG変更後: 'After AOG changes',
  元ダイヤ: 'Original timetable',
  使用不可: 'Unavailable',
  運航なし: 'No flights',
  '機材重複・折り返し・運用時間のチェックに問題はありません。':
    'No aircraft overlaps, turnaround or operating-hours conflicts.',
  '整備・イベント': 'Maintenance / Events',
  この案を削除: 'Delete this proposal',
  '確定済みの案は「検討中に戻す」後に削除できます。':
    'Return the confirmed proposal to draft before deleting it.',
  'この案の使用不可指定を解除し、該当機材の欠航を解除します（整備・イベントによる制限は継続）':
    'Clear manual unavailability and restore cancelled flights for this proposal. Maintenance and event restrictions remain in effect.',
  '先に使用不可の機材を指定してください。': 'Select unavailable aircraft first.',
  '使用不可の機材には割り当てできません。': 'Flights cannot be assigned to unavailable aircraft.',
  対象日の案だけ表示: 'Show proposals for this date only',
  過去のリダイヤ案を検索: 'Search previous recovery proposals',
  '日付・プラン・コード・便名・メモで検索': 'Search by date, proposal, code, flight or note',
  プラン: 'Proposal',
  元コード: 'Original code',
  運航: 'Operating',
  '理由・メモ': 'Reason / Notes',
  採用するリダイヤプランを選択: 'Select a recovery proposal to confirm',
  採用プラン: 'Selected proposal',
  確定するプラン: 'Proposal to confirm',
  選択してください: 'Select an option',
  選んだプランで確定: 'Confirm selected proposal',
  'プランを明示的に選択してください。': 'Select a proposal explicitly.',
  '採用するプランを選択してください。': 'Select a proposal to confirm.',
  '元の機材は使用不可です。別の機材を選択してください。':
    'The original aircraft is unavailable. Select another aircraft.',
  '使用不可の機材のまま運航には戻せません。別の機材に変更してください。':
    'This flight cannot be restored on an unavailable aircraft. Select another aircraft.',
  '使用不可の機材のまま欠航を解除できません。機材を変更してください。':
    'Change the aircraft before restoring this cancelled flight.',
  '便名が空欄または重複しています。別の便名を入力してください。':
    'The flight number is empty or duplicated. Enter a different flight number.',
  '翌日到着になる変更はできません。': 'Changes resulting in next-day arrival are not supported.',
  '到着時刻は出発時刻より後の同日内で指定してください。':
    'Arrival must be after departure on the same day.',
  '対象日は変えず、新しいプランへコピーします。同じ便名に時刻・機材・欠航を引き継ぎ、追加便もコピーします。対象日にない定期便・チャーターは追加しません。運航への反映には「確定」が必要です。':
    'Copy into a new proposal for the current date. Matching flights retain their times, aircraft and cancellation status; additional flights are also copied. Scheduled or charter flights absent from the target date are not added. Confirm the proposal to apply it.',
  '当日のAOG機材変更・時刻変更・欠航を反映します。':
    'Apply aircraft changes, time changes and cancellations for this date.',
});
Object.assign(languageMessages, {
  運航便なし: 'No flights',
  所要時間: 'Duration',
  '便名（省略可）': 'Flight number (optional)',
  '＋ フライトを追加': '+ Add flight',
  操作: 'Actions',
  '未保存（検討中）': 'Unsaved (draft)',
  '出発・到着時刻、機材、経路を直接編集できます。出発時刻を変更すると所要時間を保って到着時刻も移動します。元の便は削除せず「欠航」にします。変更内容は検討データとして自動保存されます。':
    'Edit departure and arrival times, aircraft and routes directly. Changing departure preserves the duration and updates arrival. Cancel original flights instead of deleting them. Changes are saved automatically as a draft.',
});
Object.assign(languageMessages, {
  適用便なし: 'No applied flights',
  'この日の適用便はありません。対象日を確認するか、追加便を登録してください。':
    'No applied flights exist for this date. Check the date or add flights.',
});
Object.assign(languageMessages, {
  発着時刻表: 'Arrival / Departure timetable',
  勤務開始: 'Duty start',
  勤務終了: 'Duty end',
});
const LANGUAGE_KEY = 'toki-language-v1';
let interfaceLanguage = 'ja';
try {
  if (localStorage.getItem(LANGUAGE_KEY) === 'en') interfaceLanguage = 'en';
} catch (error) {}
const languagePanel = document.createElement('section');
languagePanel.id = 'language-settings';
languagePanel.className = 'panel';
languagePanel.innerHTML =
  '<h2>Language / 言語</h2><label style="display:flex;align-items:center;gap:12px;margin-top:14px">Language<select id="interface-language"><option value="ja">日本語</option><option value="en">English</option></select></label><p id="language-description" class="muted"></p>';
$('settings-page').append(languagePanel);
$('interface-language').value = interfaceLanguage;
const languageTexts = new WeakMap(),
  languageAttributes = new WeakMap(),
  languageInputValues = new WeakMap();
function translateInterfaceText(source) {
  if (!source || !/[ぁ-んァ-ヶ一-龯]/.test(source)) return source;
  const trimmed = source.trim(),
    exact = languageMessages[trimmed] || languageMessages[trimmed.replace(/\s+/g, ' ')];
  if (exact) return source.replace(trimmed, exact);
  let text = source;
  const shortWeekdays = {
    月: 'Mon',
    火: 'Tue',
    水: 'Wed',
    木: 'Thu',
    金: 'Fri',
    土: 'Sat',
    日: 'Sun',
  };
  text = text
    .replace(/[月火水木金土日]{2,7}/g, (value) =>
      [...value].map((day) => shortWeekdays[day]).join('/')
    )
    .replace(/(\d+)機(?:体制|材体制)/g, ' · $1-aircraft operation')
    .replace(/便数MAX/g, 'Max flights');
  text = text.replaceAll('（4月〜翌3月）', ' (Apr–Mar)');
  text = text
    .replace(/(\d+)便変更/g, '$1 flight changes')
    .replaceAll('未保存（検討中）', 'Unsaved (draft)');
  text = text
    .replace(/リダイヤ案([A-Z0-9]+)の便一覧/g, 'Recovery proposal $1 – Flights')
    .replace(/リダイヤ案([A-Z0-9]+)/g, 'Recovery proposal $1')
    .replace(/リダイヤ案/g, 'Recovery proposal')
    .replace(/運航\s*(\d+)/g, 'Operating $1')
    .replace(
      /：使用不可の機材に(\d+)便が残っています。機材変更または欠航にしてください。/g,
      ': $1 flights remain on an unavailable aircraft. Change aircraft or cancel those flights.'
    );
  text = text
    .replace(/乗員\s*(\d+)セット/g, 'Crew sets: $1')
    .replace(/勤務\s*未確定/g, 'Duty not confirmed')
    .replace(/勤務\s*/g, 'Duty ')
    .replace(/セット(\d+)を削除/g, 'Delete set $1');
  text = text
    .replace(
      /^(.+)：(.+)（([0-9-]+)〜([0-9-]+)）中に(\d+)便が割り当てられています。$/,
      '$1: $2 ($3–$4); $5 flights assigned during unavailability.'
    )
    .replace(/^(.+)：機材が未割り当てです。$/, '$1: No aircraft assigned.')
    .replace(
      /^(.+)：到着時刻は出発時刻より後にしてください（同日内）。$/,
      '$1: Arrival must be after departure on the same day.'
    )
    .replace(
      /^(.+)：出発・到着空港が同じです。$/,
      '$1: Departure and arrival airports are the same.'
    );
  text = text
    .replace(/編集中：/g, 'Editing: ')
    .replace(/総BT /g, 'Total BT ')
    .replace(/チェック (\d+)/g, 'Issues $1')
    .replace(/(\d[\d,]*\s*\/\s*\d[\d,]*)空港/g, '$1 airports')
    .replace(/\(日\)/g, '(Sun)')
    .replace(/（日）/g, '(Sun)')
    .replace(/（月）/g, '(Mon)')
    .replace(/（火）/g, '(Tue)')
    .replace(/（水）/g, '(Wed)')
    .replace(/（木）/g, '(Thu)')
    .replace(/（金）/g, '(Fri)')
    .replace(/（土）/g, '(Sat)');
  const prefixes = [
    ['↶ 戻る', '↶ Undo'],
    ['↷ 進む', '↷ Redo'],
    ['🔒 ロック解除', '🔒 Unlock'],
    ['🔓 ロック', '🔓 Lock'],
    ['🔒 ロック', '🔒 Lock'],
    ['🔓 ロック解除', '🔓 Unlock'],
  ];
  for (const [a, b] of prefixes) text = text.replaceAll(a, b);
  text = text
    .replace(/(\d{4})年\s*(\d{1,2})月\s*(\d{1,2})日/g, '$1/$2/$3')
    .replace(/(\d{4})年\s*(\d{1,2})月/g, '$1/$2')
    .replace(/(\d{4})年度/g, 'FY$1')
    .replace(/(\d{4})年/g, '$1');
  text = text
    .replace(/(\d+)時間(\d+)分/g, '$1h $2m')
    .replace(/(\d[\d,]*)\s*便/g, '$1 flights')
    .replace(/(\d[\d,]*)\s*席/g, '$1 seats')
    .replace(/(\d[\d,]*)\s*件/g, '$1')
    .replace(/(\d+)\s*日(?=\s|$|[／）)]|〜)/g, '$1 days')
    .replace(/(\d+)\s*分/g, '$1 min');
  text = text
    .replace(/適用期間\s*(\d+)/g, 'Period $1')
    .replace(/セット\s*(\d+)/g, 'Set $1')
    .replace(/画像の(\d+)段目/g, 'Image row $1')
    .replace(/表の(\d+)段目/g, 'Table row $1');
  const phrases = [
    '適用便なし',
    '元ダイヤ',
    '使用不可の機材（当日）',
    '整備・イベント',
    'AOG変更後',
    '運航なし',
    '使用不可',
    '表示シーズン',
    '予備 プロペラ交換',
    '予備プロペラ交換',
    'プロペラ交換',
    '耐空検査',
    '重整備',
    '定期整備',
    'エンジン交換',
    'エンジン点検',
    'エンジン洗浄',
    '機体点検',
    'ござれや花火大会',
    '花火大会',
    '期間総便数',
    '総提供座席数',
    '総ブロックタイム',
    '総エラー件数',
    '座席未設定便数',
    '期間提供席数',
    '期間便数',
    '運航便数',
    '提供座席数',
    '総運航時間',
    '出発便提供席数',
    '最長勤務時間',
    '機体指定なし',
    '便の種類',
    '適用済み',
    '未適用',
    '未設定',
    '未割り当て',
    '未割当',
    '定期便',
    'チャーター',
    'ダイヤコード',
    '当日の機材変更',
    '元の機材に戻す',
    '出発空港',
    '到着空港',
    'ブロックタイム',
    '便名',
    '機番',
    '機種',
    '運航曜日',
    '運航日数',
    '全日運航不可',
    '運航なし',
    '運航不可',
    '要確認',
    '手動メモ',
    'Accept履歴',
    '合計',
    '機材変更',
    '早発',
    '欠航',
    '新潟空港',
    '丘珠空港',
    '中部国際空港',
    '成田国際空港',
    '札幌（丘珠）',
    '名古屋（中部）',
    '新潟',
    '神戸',
    '成田',
    '佐渡',
    '米子',
    '松山',
    '札幌',
    '名古屋',
    '佐賀',
    '出発便',
    '到着便',
    '発着時刻表',
  ];
  for (const key of phrases) text = text.replaceAll(key, languageMessages[key] || key);
  text = text
    .replace(/（表示中）/g, ' (active)')
    .replace(/（ロック）/g, ' (locked)')
    .replace(/（暫定）/g, ' (draft)')
    .replace(/（未適用）/g, ' (unapplied)')
    .replace(/（使用済み）/g, ' (in use)')
    .replace(/（機材設定なし）/g, ' (aircraft not configured)')
    .replace(/Accept済/g, 'Accepted')
    .replace(/（定期 /g, ' (Scheduled ')
    .replace(/／チャーター /g, ' / Charter ');
  text = text
    .replace(/(.+) のパターン$/, '$1 patterns')
    .replace(/(.+) のメモ$/, '$1 note')
    .replace(/「(.+)」を削除しますか？/, 'Delete "$1"?')
    .replace(/「(.+)」を作成しました。/, 'Created "$1".')
    .replace(/「(.+)」のロックを設定しました。/, 'Locked "$1".')
    .replace(/「(.+)」のロックを解除しました。/, 'Unlocked "$1".');
  const weekdays = { 日: 'Sun', 月: 'Mon', 火: 'Tue', 水: 'Wed', 木: 'Thu', 金: 'Fri', 土: 'Sat' };
  if (/^[月火水木金土日](・[月火水木金土日])+$/.test(trimmed))
    return trimmed
      .split('・')
      .map((d) => weekdays[d])
      .join(' / ');
  if (/^[月火水木金土日]$/.test(trimmed)) return weekdays[trimmed];
  text = text
    .replace(/毎日/g, 'Daily')
    .replace(/表示中/g, 'Current')
    .replace(/夏ダイヤ/g, 'Summer schedule')
    .replace(/冬ダイヤ/g, 'Winter schedule');
  if (languageMessages[text.trim()])
    text = text.replace(text.trim(), languageMessages[text.trim()]);
  return text;
}
function languageProtected(element) {
  return element?.closest(
    'script,style,textarea,#language-settings select,.timeline-free-note,.integrated-free-note,#editing-season,[data-user-content],[contenteditable="true"]'
  );
}
let languageFrame = null;
const languageObserver = new MutationObserver(() => {
  if (interfaceLanguage !== 'en' || languageFrame !== null) return;
  languageFrame = requestAnimationFrame(() => {
    languageFrame = null;
    applyInterfaceLanguage();
  });
});
function observeLanguage() {
  languageObserver.observe(document.body, {
    subtree: true,
    childList: true,
    characterData: true,
    attributes: true,
    attributeFilter: ['title', 'aria-label', 'placeholder'],
  });
}
function applyInterfaceLanguage() {
  languageObserver.disconnect();
  document.documentElement.lang = interfaceLanguage;
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  let node;
  while ((node = walker.nextNode())) {
    if (languageProtected(node.parentElement)) continue;
    const previous = languageTexts.get(node),
      source =
        previous && node.nodeValue === previous.translated ? previous.source : node.nodeValue;
    let translated = interfaceLanguage === 'en' ? translateInterfaceText(source) : source;
    if (interfaceLanguage === 'en' && source.trim() === '月' && node.parentElement.closest('thead'))
      translated = 'Month';
    if (interfaceLanguage === 'en' && node.parentElement.closest('.calendar-month-card h3')) {
      if (source.trim() === '年') translated = '/';
      if (source.trim() === '月') translated = '';
    }
    if (interfaceLanguage === 'en' || previous) languageTexts.set(node, { source, translated });
    if (node.nodeValue !== translated) {
      if (node.parentElement.tagName === 'OPTION' && !node.parentElement.hasAttribute('value'))
        node.parentElement.setAttribute('value', source);
      node.nodeValue = translated;
    }
  }
  for (const el of document.body.querySelectorAll('[title],[aria-label],[placeholder]')) {
    if (languageProtected(el)) continue;
    const values = languageAttributes.get(el) || {};
    for (const key of ['title', 'aria-label', 'placeholder']) {
      if (!el.hasAttribute(key)) continue;
      const value = el.getAttribute(key),
        previous = values[key],
        source = previous && value === previous.translated ? previous.source : value,
        translated = interfaceLanguage === 'en' ? translateInterfaceText(source) : source;
      values[key] = { source, translated };
      if (value !== translated) el.setAttribute(key, translated);
    }
    languageAttributes.set(el, values);
  }
  const eventList = $('sidebar-event-list'),
    eventCards = eventList ? [...eventList.querySelectorAll('.sidebar-event-card')] : [];
  if (eventList) {
    eventList.style.maxHeight =
      eventCards.length > 10
        ? Math.ceil(
            eventCards
              .slice(0, 10)
              .reduce((sum, card) => sum + card.getBoundingClientRect().height, 0) +
              (parseFloat(getComputedStyle(eventList).rowGap) || 0) * 9
          ) + 'px'
        : 'none';
  }
  const paletteName = $('palette-name');
  if (paletteName && document.activeElement !== paletteName) {
    const previous = languageInputValues.get(paletteName),
      source =
        previous && paletteName.value === previous.translated ? previous.source : paletteName.value,
      translated = interfaceLanguage === 'en' ? translateInterfaceText(source) : source;
    languageInputValues.set(paletteName, { source, translated });
    if (paletteName.value !== translated) paletteName.value = translated;
  }
  $('language-description').textContent =
    interfaceLanguage === 'en'
      ? 'Choose the display language. Your preference is saved in this browser.'
      : '表示の言語を選択できます。設定はこのブラウザーに保存されます。';
  observeLanguage();
}
$('interface-language').onchange = () => {
  const language = $('interface-language').value;
  try {
    localStorage.setItem(LANGUAGE_KEY, language);
    interfaceLanguage = language;
    applyInterfaceLanguage();
  } catch (error) {
    $('interface-language').value = interfaceLanguage;
    toast(
      interfaceLanguage === 'en'
        ? 'Could not save the language setting.'
        : '言語設定を保存できませんでした。'
    );
  }
};
const originalLanguageConfirm = window.confirm.bind(window),
  originalLanguageAlert = window.alert.bind(window);
window.confirm = (message) =>
  originalLanguageConfirm(
    interfaceLanguage === 'en' ? translateInterfaceText(String(message)) : message
  );
window.alert = (message) =>
  originalLanguageAlert(
    interfaceLanguage === 'en' ? translateInterfaceText(String(message)) : message
  );
applyInterfaceLanguage();

// Palette names are localized for display, but editing and saving use the original text.
document.addEventListener(
  'focusin',
  (event) => {
    if (event.target.id !== 'palette-name') return;
    const value = languageInputValues.get(event.target);
    if (value && event.target.value === value.translated) event.target.value = value.source;
  },
  true
);
document.addEventListener(
  'change',
  (event) => {
    if (event.target.id !== 'palette-name') return;
    const value = languageInputValues.get(event.target);
    if (value && event.target.value === value.translated) event.target.value = value.source;
  },
  true
);
document.addEventListener('focusout', (event) => {
  if (event.target.id === 'palette-name') requestAnimationFrame(applyInterfaceLanguage);
});
