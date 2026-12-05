// @ts-nocheck
/**
 * 日本の空港カタログ(所在地・滑走路など)を保持する。
 * 空港の表示名と、空港の運用制約を管理する。
 */

const japanAirportCatalog = [
  {
    code: 'HND',
    iata: 'HND',
    name: '東京国際空港',
    location: '東京都大田区',
    runway: '(A)3,000m×60m : (B)2,500m×60m : (C)3,360m×60m : (D)2,500m×60m',
    lengths: [3000, 2500, 3360, 2500],
    hours: '24時間(24時間)',
    source: 'https://www.mlit.go.jp/koku/content/002021263.pdf#page=1',
    checked: '2026-10-25',
    notes: '',
  },
  {
    code: 'CTS',
    iata: 'CTS',
    name: '新千歳空港',
    location: '北海道千歳市',
    runway: '(A)3,000m×60m : (B)3,000m×60m',
    lengths: [3000, 3000],
    hours: '24時間(24時間)',
    source: 'https://www.mlit.go.jp/koku/content/002021263.pdf#page=2',
    checked: '2026-10-25',
    notes: '',
  },
  {
    code: 'WKJ',
    iata: 'WKJ',
    name: '稚内空港',
    location: '北海道稚内市',
    runway: '2,200m×45m',
    lengths: [2200],
    hours: '10時間(8:30~18:30)',
    source: 'https://www.mlit.go.jp/koku/content/002021263.pdf#page=3',
    checked: '2026-10-25',
    notes: '',
  },
  {
    code: 'KUH',
    iata: 'KUH',
    name: '釧路空港',
    location: '北海道釧路市',
    runway: '2,500m×45m',
    lengths: [2500],
    hours: '13時間(8:00~21:00)',
    source: 'https://www.mlit.go.jp/koku/content/002021263.pdf#page=4',
    checked: '2026-10-25',
    notes: '',
  },
  {
    code: 'HKD',
    iata: 'HKD',
    name: '函館空港',
    location: '北海道函館市',
    runway: '3,000m×45m',
    lengths: [3000],
    hours: '13時間(7:30~20:30)',
    source: 'https://www.mlit.go.jp/koku/content/002021263.pdf#page=5',
    checked: '2026-10-25',
    notes: '',
  },
  {
    code: 'SDJ',
    iata: 'SDJ',
    name: '仙台空港',
    location: '宮城県名取市',
    runway: '(A)1,200m×45m : (B)3,000m×45m',
    lengths: [1200, 3000],
    hours: '14.5時間(7:30~22:00)',
    source: 'https://www.mlit.go.jp/koku/content/002021263.pdf#page=6',
    checked: '2026-10-25',
    notes: '',
  },
  {
    code: 'KIJ',
    iata: 'KIJ',
    name: '新潟空港',
    location: '新潟県新潟市',
    runway: '(A)1,314m×45m : (B)2,500m×45m',
    lengths: [1314, 2500],
    hours: '14時間(7:30~21:30)',
    source: 'https://www.mlit.go.jp/koku/content/002021263.pdf#page=7',
    checked: '2026-10-25',
    notes: '',
  },
  {
    code: 'HIJ',
    iata: 'HIJ',
    name: '広島空港',
    location: '広島県三原市',
    runway: '3,000m×60m',
    lengths: [3000],
    hours: '15時間(7:30~22:30)',
    source: 'https://www.mlit.go.jp/koku/content/002021263.pdf#page=8',
    checked: '2026-10-25',
    notes: '',
  },
  {
    code: 'TAK',
    iata: 'TAK',
    name: '高松空港',
    location: '香川県高松市',
    runway: '2,500m×60m',
    lengths: [2500],
    hours: '15時間(7:00~22:00)',
    source: 'https://www.mlit.go.jp/koku/content/002021263.pdf#page=9',
    checked: '2026-10-25',
    notes: '',
  },
  {
    code: 'MYJ',
    iata: 'MYJ',
    name: '松山空港',
    location: '愛媛県松山市',
    runway: '2,500m×45m',
    lengths: [2500],
    hours: '15時間(7:00~22:00)',
    source: 'https://www.mlit.go.jp/koku/content/002021263.pdf#page=10',
    checked: '2026-10-25',
    notes: '',
  },
  {
    code: 'KCZ',
    iata: 'KCZ',
    name: '高知空港',
    location: '高知県南国市',
    runway: '2,500m×45m',
    lengths: [2500],
    hours: '14時間(7:00~21:00)',
    source: 'https://www.mlit.go.jp/koku/content/002021263.pdf#page=11',
    checked: '2026-10-25',
    notes: '',
  },
  {
    code: 'FUK',
    iata: 'FUK',
    name: '福岡空港',
    location: '福岡県福岡市',
    runway: '(A)2,800m×60m : (B)2,500m×60m : (C)35m×30m(奈多地区) : (D)35m×30m(奈多地区)',
    lengths: [2800, 2500],
    hours: '24時間(7:00~22:00)',
    source: 'https://www.mlit.go.jp/koku/content/002021263.pdf#page=12',
    checked: '2026-10-25',
    notes: '',
  },
  {
    code: 'KKJ',
    iata: 'KKJ',
    name: '北九州空港',
    location: '福岡県北九州市',
    runway: '2,500m×60m',
    lengths: [2500],
    hours: '24時間(24時間)',
    source: 'https://www.mlit.go.jp/koku/content/002021263.pdf#page=13',
    checked: '2026-10-25',
    notes: '',
  },
  {
    code: 'NGS',
    iata: 'NGS',
    name: '長崎空港',
    location: '長崎県大村市',
    runway: '3,000m×60m',
    lengths: [3000],
    hours: '15時間(7:00~22:00)',
    source: 'https://www.mlit.go.jp/koku/content/002021263.pdf#page=14',
    checked: '2026-10-25',
    notes: '',
  },
  {
    code: 'KMJ',
    iata: 'KMJ',
    name: '熊本空港',
    location: '熊本県菊池郡菊陽町',
    runway: '3,000m×45m',
    lengths: [3000],
    hours: '14時間(7:30~21:30)',
    source: 'https://www.mlit.go.jp/koku/content/002021263.pdf#page=15',
    checked: '2026-10-25',
    notes: '',
  },
  {
    code: 'OIT',
    iata: 'OIT',
    name: '大分空港',
    location: '大分県国東市',
    runway: '3,000m×45m',
    lengths: [3000],
    hours: '15時間(7:30~22:30)',
    source: 'https://www.mlit.go.jp/koku/content/002021263.pdf#page=16',
    checked: '2026-10-25',
    notes: '',
  },
  {
    code: 'KMI',
    iata: 'KMI',
    name: '宮崎空港',
    location: '宮崎県宮崎市',
    runway: '2,500m×45m',
    lengths: [2500],
    hours: '14時間(7:30~21:30)',
    source: 'https://www.mlit.go.jp/koku/content/002021263.pdf#page=17',
    checked: '2026-10-25',
    notes: '',
  },
  {
    code: 'KOJ',
    iata: 'KOJ',
    name: '鹿児島空港',
    location: '鹿児島県霧島市',
    runway: '3,000m×45m',
    lengths: [3000],
    hours: '15時間 (7:00~22:00)',
    source: 'https://www.mlit.go.jp/koku/content/002021263.pdf#page=18',
    checked: '2026-10-25',
    notes: '',
  },
  {
    code: 'OKA',
    iata: 'OKA',
    name: '那覇空港',
    location: '沖縄県那覇市',
    runway: '(A)3,000m×45m : (B)2,700m×60m',
    lengths: [3000, 2700],
    hours: '24時間(24時間)',
    source: 'https://www.mlit.go.jp/koku/content/002021263.pdf#page=19',
    checked: '2026-10-25',
    notes: '',
  },
  {
    code: 'AKJ',
    iata: 'AKJ',
    name: '旭川空港',
    location: '北海道上川郡東神楽町',
    runway: '2,500m×60m',
    lengths: [2500],
    hours: '13時間(8:00~21:00)',
    source: 'https://www.mlit.go.jp/koku/content/002021264.pdf#page=1',
    checked: '2026-10-25',
    notes: '',
  },
  {
    code: 'OBO',
    iata: 'OBO',
    name: '帯広空港',
    location: '北海道帯広市',
    runway: '2,500m×45m',
    lengths: [2500],
    hours: '13時間(8:00~21:00)',
    source: 'https://www.mlit.go.jp/koku/content/002021264.pdf#page=2',
    checked: '2026-10-25',
    notes: '',
  },
  {
    code: 'AXT',
    iata: 'AXT',
    name: '秋田空港',
    location: '秋田県秋田市',
    runway: '2,500m×60m',
    lengths: [2500],
    hours: '15時間(7:00~22:00)',
    source: 'https://www.mlit.go.jp/koku/content/002021264.pdf#page=3',
    checked: '2026-10-25',
    notes: '',
  },
  {
    code: 'GAJ',
    iata: 'GAJ',
    name: '山形空港',
    location: '山形県東根市',
    runway: '2,000m×45m',
    lengths: [2000],
    hours: '12時間(8:00~20:00)',
    source: 'https://www.mlit.go.jp/koku/content/002021264.pdf#page=4',
    checked: '2026-10-25',
    notes: '',
  },
  {
    code: 'UBJ',
    iata: 'UBJ',
    name: '山口宇部空港',
    location: '山口県宇部市',
    runway: '2,500m×45m',
    lengths: [2500],
    hours: '14時間(7:30~21:30)',
    source: 'https://www.mlit.go.jp/koku/content/002021264.pdf#page=5',
    checked: '2026-10-25',
    notes: '',
  },
  {
    code: 'RIS',
    iata: 'RIS',
    name: '利尻空港',
    location: '北海道利尻郡利尻富士町',
    runway: '1,800m×45m',
    lengths: [1800],
    hours: '8時間(9:00~17:00) : [3/25 ~10/30 8時間30分(8:30~17:00)]',
    source: 'https://www.mlit.go.jp/koku/content/002021265.pdf#page=1',
    checked: '2026-10-25',
    notes: '',
  },
  {
    code: 'RBJ',
    iata: 'RBJ',
    name: '礼文空港',
    location: '北海道礼文郡礼文町',
    runway: '800m×25m',
    lengths: [800],
    hours: '供用休止中',
    source: 'https://www.mlit.go.jp/koku/content/002021265.pdf#page=2',
    checked: '2026-10-25',
    notes: '',
  },
  {
    code: 'OIR',
    iata: 'OIR',
    name: '奥尻空港',
    location: '北海道奥尻郡奥尻町',
    runway: '1,500m×45m',
    lengths: [1500],
    hours: '8時間(9:00~17:00)',
    source: 'https://www.mlit.go.jp/koku/content/002021265.pdf#page=3',
    checked: '2026-10-25',
    notes: '',
  },
  {
    code: 'SHB',
    iata: 'SHB',
    name: '中標津空港',
    location: '北海道標津郡中標津町',
    runway: '2,000m×45m',
    lengths: [2000],
    hours: '10時間 (8:30~18:30)',
    source: 'https://www.mlit.go.jp/koku/content/002021265.pdf#page=4',
    checked: '2026-10-25',
    notes: '',
  },
  {
    code: 'MBE',
    iata: 'MBE',
    name: '紋別空港',
    location: '北海道紋別市',
    runway: '2,000m×45m',
    lengths: [2000],
    hours: '8時間(9:00~17:00)',
    source: 'https://www.mlit.go.jp/koku/content/002021265.pdf#page=5',
    checked: '2026-10-25',
    notes: '',
  },
  {
    code: 'MMB',
    iata: 'MMB',
    name: '女満別空港',
    location: '北海道網走郡大空町',
    runway: '2,500m×45m',
    lengths: [2500],
    hours: '13時間(8:00~21:00)',
    source: 'https://www.mlit.go.jp/koku/content/002021265.pdf#page=6',
    checked: '2026-10-25',
    notes: '',
  },
  {
    code: 'AOJ',
    iata: 'AOJ',
    name: '青森空港',
    location: '青森県青森市',
    runway: '3,000m×60m',
    lengths: [3000],
    hours: '14.5時間(7:30~22:00)',
    source: 'https://www.mlit.go.jp/koku/content/002021265.pdf#page=7',
    checked: '2026-10-25',
    notes: '',
  },
  {
    code: 'HNA',
    iata: 'HNA',
    name: '花巻空港',
    location: '岩手県花巻市',
    runway: '2,500m×45m',
    lengths: [2500],
    hours: '11.5時間(8:00~19:30)',
    source: 'https://www.mlit.go.jp/koku/content/002021265.pdf#page=8',
    checked: '2026-10-25',
    notes: '',
  },
  {
    code: 'ONJ',
    iata: 'ONJ',
    name: '大館能代空港',
    location: '秋田県北秋田市',
    runway: '2,000m×45m',
    lengths: [2000],
    hours: '11.5時間(8:00~19:30)',
    source: 'https://www.mlit.go.jp/koku/content/002021265.pdf#page=9',
    checked: '2026-10-25',
    notes: '',
  },
  {
    code: 'SYO',
    iata: 'SYO',
    name: '庄内空港',
    location: '山形県酒田市',
    runway: '2,000m×45m',
    lengths: [2000],
    hours: '15時間(7:00~22:00)',
    source: 'https://www.mlit.go.jp/koku/content/002021265.pdf#page=10',
    checked: '2026-10-25',
    notes: '',
  },
  {
    code: 'FKS',
    iata: 'FKS',
    name: '福島空港',
    location: '福島県石川郡玉川村',
    runway: '2,500m×60m',
    lengths: [2500],
    hours: '13時間(8:00~21:00)',
    source: 'https://www.mlit.go.jp/koku/content/002021265.pdf#page=11',
    checked: '2026-10-25',
    notes: '',
  },
  {
    code: 'OIM',
    iata: 'OIM',
    name: '大島空港',
    location: '東京都大島支庁管内大島町',
    runway: '1,800m×45m',
    lengths: [1800],
    hours: '8時間(8:30~16:30) : [3/1~9/30 9時間(8:30~17:30)]',
    source: 'https://www.mlit.go.jp/koku/content/002021265.pdf#page=12',
    checked: '2026-10-25',
    notes: '',
  },
  {
    code: 'JP001',
    iata: '',
    name: '新島空港',
    location: '東京都大島支庁管内新島村',
    runway: '800m×25m',
    lengths: [800],
    hours: '8時間(8:30~16:30) : [4/21~5/10、7/16~8/31 8時間45分(8:30~17:15)]',
    source: 'https://www.mlit.go.jp/koku/content/002021265.pdf#page=13',
    checked: '2026-10-25',
    notes: '',
  },
  {
    code: 'JP002',
    iata: '',
    name: '神津島空港',
    location: '東京都大島支庁管内神津島村',
    runway: '800m×25m',
    lengths: [800],
    hours: '8時間(8:30~16:30) : [4/21~5/10、7/16~8/31 8時間45分(8:30~17:15)]',
    source: 'https://www.mlit.go.jp/koku/content/002021265.pdf#page=14',
    checked: '2026-10-25',
    notes: '',
  },
  {
    code: 'MYE',
    iata: 'MYE',
    name: '三宅島空港',
    location: '東京都三宅支庁管内三宅村',
    runway: '1,200m×30m',
    lengths: [1200],
    hours: '8時間(9:00~17:00) : [4/21~5/10、7/16~8/31 8時間15分(9:00~17:15)]',
    source: 'https://www.mlit.go.jp/koku/content/002021265.pdf#page=15',
    checked: '2026-10-25',
    notes: '',
  },
  {
    code: 'HAC',
    iata: 'HAC',
    name: '八丈島空港',
    location: '東京都八丈支庁管内八丈町',
    runway: '2,000m×45m',
    lengths: [2000],
    hours: '10時間(8:00~18:00)',
    source: 'https://www.mlit.go.jp/koku/content/002021265.pdf#page=16',
    checked: '2026-10-25',
    notes: '',
  },
  {
    code: 'SDS',
    iata: 'SDS',
    name: '佐渡空港',
    location: '新潟県佐渡市',
    runway: '890m×25m',
    lengths: [890],
    hours: '8.5時間(8:45~17:15)',
    source: 'https://www.mlit.go.jp/koku/content/002021265.pdf#page=17',
    checked: '2026-10-25',
    notes: '',
  },
  {
    code: 'TOY',
    iata: 'TOY',
    name: '富山空港',
    location: '富山県富山市',
    runway: '2,000m×45m',
    lengths: [2000],
    hours: '14.5時間 (7:00~21:30)',
    source: 'https://www.mlit.go.jp/koku/content/002021265.pdf#page=18',
    checked: '2026-10-25',
    notes: '',
  },
  {
    code: 'NTQ',
    iata: 'NTQ',
    name: '能登空港',
    location: '石川県鳳珠郡穴水町',
    runway: '2,000m×45m',
    lengths: [2000],
    hours: '11.5時間 (8:00~19:30)',
    source: 'https://www.mlit.go.jp/koku/content/002021265.pdf#page=19',
    checked: '2026-10-25',
    notes: '',
  },
  {
    code: 'FKJ',
    iata: 'FKJ',
    name: '福井空港',
    location: '福井県坂井市',
    runway: '1,200m×30m',
    lengths: [1200],
    hours: '8時間 (9:00~17:00)',
    source: 'https://www.mlit.go.jp/koku/content/002021265.pdf#page=20',
    checked: '2026-10-25',
    notes: '',
  },
  {
    code: 'MMJ',
    iata: 'MMJ',
    name: '松本空港',
    location: '長野県松本市',
    runway: '2,000m×45m',
    lengths: [2000],
    hours: '10.5時間 (8:30~19:00)',
    source: 'https://www.mlit.go.jp/koku/content/002021265.pdf#page=21',
    checked: '2026-10-25',
    notes: '',
  },
  {
    code: 'FSZ',
    iata: 'FSZ',
    name: '静岡空港',
    location: '静岡県牧之原市',
    runway: '2,500m×60m',
    lengths: [2500],
    hours: '14.5時間(7:30~22:00)',
    source: 'https://www.mlit.go.jp/koku/content/002021265.pdf#page=22',
    checked: '2026-10-25',
    notes: '',
  },
  {
    code: 'UKB',
    iata: 'UKB',
    name: '神戸空港',
    location: '兵庫県神戸市',
    runway: '2,500m×60m',
    lengths: [2500],
    hours: '16時間 (7:00~23:00)',
    source: 'https://www.mlit.go.jp/koku/content/002021265.pdf#page=23',
    checked: '2026-10-25',
    notes: '',
  },
  {
    code: 'SHM',
    iata: 'SHM',
    name: '南紀白浜空港',
    location: '和歌山県西牟婁郡白浜町',
    runway: '2,000m×45m',
    lengths: [2000],
    hours: '11.5時間 (8:30~20:00)',
    source: 'https://www.mlit.go.jp/koku/content/002021265.pdf#page=24',
    checked: '2026-10-25',
    notes: '',
  },
  {
    code: 'TTJ',
    iata: 'TTJ',
    name: '鳥取空港',
    location: '鳥取県鳥取市',
    runway: '2,000m×45m',
    lengths: [2000],
    hours: '14.5時間 (7:00~21:30)',
    source: 'https://www.mlit.go.jp/koku/content/002021265.pdf#page=25',
    checked: '2026-10-25',
    notes: '',
  },
  {
    code: 'OKI',
    iata: 'OKI',
    name: '隠岐空港',
    location: '島根県隠岐郡隠岐の島町',
    runway: '2,000m×45m',
    lengths: [2000],
    hours: '8時間(9:00~17:00)',
    source: 'https://www.mlit.go.jp/koku/content/002021265.pdf#page=26',
    checked: '2026-10-25',
    notes: '',
  },
  {
    code: 'IZO',
    iata: 'IZO',
    name: '出雲空港',
    location: '島根県簸川郡斐川町',
    runway: '2,000m×45m',
    lengths: [2000],
    hours: '13時間(7:30~20:30)',
    source: 'https://www.mlit.go.jp/koku/content/002021265.pdf#page=27',
    checked: '2026-10-25',
    notes: '',
  },
  {
    code: 'IWJ',
    iata: 'IWJ',
    name: '石見空港',
    location: '島根県益田市',
    runway: '2,000m×45m',
    lengths: [2000],
    hours: '11.5時間(8:00~19:30)',
    source: 'https://www.mlit.go.jp/koku/content/002021265.pdf#page=28',
    checked: '2026-10-25',
    notes: '',
  },
  {
    code: 'OKJ',
    iata: 'OKJ',
    name: '岡山空港',
    location: '岡山県岡山市',
    runway: '3,000m×45m',
    lengths: [3000],
    hours: '15時間(7:00~22:00)',
    source: 'https://www.mlit.go.jp/koku/content/002021265.pdf#page=29',
    checked: '2026-10-25',
    notes: '',
  },
  {
    code: 'HSG',
    iata: 'HSG',
    name: '佐賀空港',
    location: '佐賀県佐賀市',
    runway: '2,000m×45m',
    lengths: [2000],
    hours: '17.5時間 (6:30~24:00)',
    source: 'https://www.mlit.go.jp/koku/content/002021265.pdf#page=30',
    checked: '2026-10-25',
    notes: '',
  },
  {
    code: 'TSJ',
    iata: 'TSJ',
    name: '対馬空港',
    location: '長崎県対馬市',
    runway: '1,900m×45m',
    lengths: [1900],
    hours: '13.5時間(7:30~21:00)',
    source: 'https://www.mlit.go.jp/koku/content/002021265.pdf#page=31',
    checked: '2026-10-25',
    notes: '',
  },
  {
    code: 'JP003',
    iata: '',
    name: '小値賀空港',
    location: '長崎県北松浦郡小値賀町',
    runway: '800m×25m',
    lengths: [800],
    hours: '6時間 (10:00~16:00)',
    source: 'https://www.mlit.go.jp/koku/content/002021265.pdf#page=32',
    checked: '2026-10-25',
    notes: '',
  },
  {
    code: 'FUJ',
    iata: 'FUJ',
    name: '福江空港',
    location: '長崎県五島市',
    runway: '2,000m×45m',
    lengths: [2000],
    hours: '11.5時間(8:00~19:30)',
    source: 'https://www.mlit.go.jp/koku/content/002021265.pdf#page=33',
    checked: '2026-10-25',
    notes: '',
  },
  {
    code: 'JP004',
    iata: '',
    name: '上五島空港',
    location: '長崎県南松浦郡新上五島町',
    runway: '800m×25m',
    lengths: [800],
    hours: '6時間(10:00~16:00)',
    source: 'https://www.mlit.go.jp/koku/content/002021265.pdf#page=34',
    checked: '2026-10-25',
    notes: '',
  },
  {
    code: 'IKI',
    iata: 'IKI',
    name: '壱岐空港',
    location: '長崎県壱岐市',
    runway: '1,200m×30m',
    lengths: [1200],
    hours: '11時間(8:00~19:00)',
    source: 'https://www.mlit.go.jp/koku/content/002021265.pdf#page=35',
    checked: '2026-10-25',
    notes: '',
  },
  {
    code: 'TNE',
    iata: 'TNE',
    name: '種子島空港',
    location: '鹿児島県熊毛郡中種子町',
    runway: '2,000m×45m',
    lengths: [2000],
    hours: '10時間(8:30~18:30)',
    source: 'https://www.mlit.go.jp/koku/content/002021265.pdf#page=36',
    checked: '2026-10-25',
    notes: '',
  },
  {
    code: 'KUM',
    iata: 'KUM',
    name: '屋久島空港',
    location: '鹿児島県熊毛郡屋久島町',
    runway: '1,500m×45m',
    lengths: [1500],
    hours: '11時間(8:30~19:30)',
    source: 'https://www.mlit.go.jp/koku/content/002021265.pdf#page=37',
    checked: '2026-10-25',
    notes: '',
  },
  {
    code: 'ASJ',
    iata: 'ASJ',
    name: '奄美空港',
    location: '鹿児島奄美市',
    runway: '2,000m×45m',
    lengths: [2000],
    hours: '11.5時間(8:00~19:30)',
    source: 'https://www.mlit.go.jp/koku/content/002021265.pdf#page=38',
    checked: '2026-10-25',
    notes: '',
  },
  {
    code: 'KKX',
    iata: 'KKX',
    name: '喜界空港',
    location: '鹿児島県大島郡喜界町',
    runway: '1,200m×30m',
    lengths: [1200],
    hours: '4/1~9/30 10時間(8:30~18:30) 10/1~3/31  9時間(8:30~17:30)',
    source: 'https://www.mlit.go.jp/koku/content/002021265.pdf#page=39',
    checked: '2026-10-25',
    notes: '',
  },
  {
    code: 'TKN',
    iata: 'TKN',
    name: '徳之島空港',
    location: '鹿児島県大島郡天城町',
    runway: '2,000m×45m',
    lengths: [2000],
    hours: '11時間(8:30~19:30)',
    source: 'https://www.mlit.go.jp/koku/content/002021265.pdf#page=40',
    checked: '2026-10-25',
    notes: '',
  },
  {
    code: 'OKE',
    iata: 'OKE',
    name: '沖永良部空港',
    location: '鹿児島県大島郡和泊町',
    runway: '1,350m×45m',
    lengths: [1350],
    hours: '4/1~9/30 10時間(8:30~18:30) 10/1~3/31  9時間(8:30~17:30)',
    source: 'https://www.mlit.go.jp/koku/content/002021265.pdf#page=41',
    checked: '2026-10-25',
    notes: '',
  },
  {
    code: 'RNJ',
    iata: 'RNJ',
    name: '与論空港',
    location: '鹿児島県大島郡与論町',
    runway: '1,200m×30m',
    lengths: [1200],
    hours: '4/1~9/30 10時間(8:30~18:30) 10/1~3/31  9時間(8:30~17:30)',
    source: 'https://www.mlit.go.jp/koku/content/002021265.pdf#page=42',
    checked: '2026-10-25',
    notes: '',
  },
  {
    code: 'AGJ',
    iata: 'AGJ',
    name: '粟国空港',
    location: '沖縄県島尻郡粟国村',
    runway: '800m×25m',
    lengths: [800],
    hours: '10時間(8:00~18:00)',
    source: 'https://www.mlit.go.jp/koku/content/002021265.pdf#page=43',
    checked: '2026-10-25',
    notes: '',
  },
  {
    code: 'UEO',
    iata: 'UEO',
    name: '久米島空港',
    location: '沖縄県島尻郡久米島町',
    runway: '2,000m×45m',
    lengths: [2000],
    hours: '11.5時間(8:00~19:30)',
    source: 'https://www.mlit.go.jp/koku/content/002021265.pdf#page=44',
    checked: '2026-10-25',
    notes: '',
  },
  {
    code: 'KJP',
    iata: 'KJP',
    name: '慶良間空港',
    location: '沖縄県島尻郡座間味村',
    runway: '800m×25m',
    lengths: [800],
    hours: '8時間(9:00~17:00)',
    source: 'https://www.mlit.go.jp/koku/content/002021265.pdf#page=45',
    checked: '2026-10-25',
    notes: '',
  },
  {
    code: 'MMD',
    iata: 'MMD',
    name: '南大東空港',
    location: '沖縄県島尻郡南大東村',
    runway: '1,500m×45m',
    lengths: [1500],
    hours: '10時間(8:00~18:00)',
    source: 'https://www.mlit.go.jp/koku/content/002021265.pdf#page=46',
    checked: '2026-10-25',
    notes: '',
  },
  {
    code: 'KTD',
    iata: 'KTD',
    name: '北大東空港',
    location: '沖縄県島尻郡北大東村',
    runway: '1,500m×45m',
    lengths: [1500],
    hours: '10時間(8:00~18:00)',
    source: 'https://www.mlit.go.jp/koku/content/002021265.pdf#page=47',
    checked: '2026-10-25',
    notes: '',
  },
  {
    code: 'IEJ',
    iata: 'IEJ',
    name: '伊江島空港',
    location: '沖縄県国頭郡伊江村',
    runway: '1,500m×45m',
    lengths: [1500],
    hours: '土曜日 4.5時間(12:15~16:45) 日曜日 7.5時間(9:15~16:45)',
    source: 'https://www.mlit.go.jp/koku/content/002021265.pdf#page=48',
    checked: '2026-10-25',
    notes: '',
  },
  {
    code: 'MMY',
    iata: 'MMY',
    name: '宮古空港',
    location: '沖縄県宮古島市',
    runway: '2,000m×45m',
    lengths: [2000],
    hours: '13時間(8:00~21:00)',
    source: 'https://www.mlit.go.jp/koku/content/002021265.pdf#page=49',
    checked: '2026-10-25',
    notes: '',
  },
  {
    code: 'SHI',
    iata: 'SHI',
    name: '下地島空港',
    location: '沖縄県宮古島市',
    runway: '3,000m×60m',
    lengths: [3000],
    hours: '11.5時間(8:00~19:30)',
    source: 'https://www.mlit.go.jp/koku/content/002021265.pdf#page=50',
    checked: '2026-10-25',
    notes: '',
  },
  {
    code: 'TRA',
    iata: 'TRA',
    name: '多良間空港',
    location: '沖縄県宮古郡多良間村',
    runway: '1,500m×45m',
    lengths: [1500],
    hours: '10時間(8:00~18:00)',
    source: 'https://www.mlit.go.jp/koku/content/002021265.pdf#page=51',
    checked: '2026-10-25',
    notes: '',
  },
  {
    code: 'ISG',
    iata: 'ISG',
    name: '石垣空港',
    location: '沖縄県石垣市',
    runway: '2,000m×45m',
    lengths: [2000],
    hours: '13時間(8:00~21:00)',
    source: 'https://www.mlit.go.jp/koku/content/002021265.pdf#page=52',
    checked: '2026-10-25',
    notes: '',
  },
  {
    code: 'HTR',
    iata: 'HTR',
    name: '波照間空港',
    location: '沖縄県八重山郡竹富町',
    runway: '800m×25m',
    lengths: [800],
    hours: '10時間(8:00~18:00)',
    source: 'https://www.mlit.go.jp/koku/content/002021265.pdf#page=53',
    checked: '2026-10-25',
    notes: '',
  },
  {
    code: 'OGN',
    iata: 'OGN',
    name: '与那国空港',
    location: '沖縄県八重山郡与那国町',
    runway: '2,000m×45m',
    lengths: [2000],
    hours: '11.5時間(8:00~19:30)',
    source: 'https://www.mlit.go.jp/koku/content/002021265.pdf#page=54',
    checked: '2026-10-25',
    notes: '',
  },
  {
    code: 'JP005',
    iata: '',
    name: '調布飛行場',
    location: '東京都調布市',
    runway: '800m×30m',
    lengths: [800],
    hours:
      '平日 8.5時間(8:30~17:00) 休日 7時間(10:00~17:00) 航空運送事業者については、上記の定めにかかわらず、 4/1~8/31 9.5時間(8:30~18:00)',
    source: 'https://www.mlit.go.jp/koku/content/002021266.pdf#page=1',
    checked: '2026-10-25',
    notes: '',
  },
  {
    code: 'NKM',
    iata: 'NKM',
    name: '名古屋飛行場',
    location: '愛知県西春日井郡豊山町',
    runway: '2,740m×45m',
    lengths: [2740],
    hours: '15時間(7:00~22:00)',
    source: 'https://www.mlit.go.jp/koku/content/002021266.pdf#page=2',
    checked: '2026-10-25',
    notes: '',
  },
  {
    code: 'TJH',
    iata: 'TJH',
    name: '但馬飛行場',
    location: '兵庫県豊岡市',
    runway: '1,200m×30m',
    lengths: [1200],
    hours: '10時間(8:30~18:30)',
    source: 'https://www.mlit.go.jp/koku/content/002021266.pdf#page=3',
    checked: '2026-10-25',
    notes: '',
  },
  {
    code: 'JP006',
    iata: '',
    name: '岡南飛行場',
    location: '岡山県岡山市',
    runway: '1,200m×30m',
    lengths: [1200],
    hours: '10時間(8:30~18:30)',
    source: 'https://www.mlit.go.jp/koku/content/002021266.pdf#page=4',
    checked: '2026-10-25',
    notes: '',
  },
  {
    code: 'AXJ',
    iata: 'AXJ',
    name: '天草飛行場',
    location: '熊本県天草市',
    runway: '1,000m×30m',
    lengths: [1000],
    hours: '12時間50分(7:40~20:30)',
    source: 'https://www.mlit.go.jp/koku/content/002021266.pdf#page=5',
    checked: '2026-10-25',
    notes: '',
  },
  {
    code: 'JP007',
    iata: '',
    name: '大分県央飛行場',
    location: '大分県豊後大野市',
    runway: '800m×25m',
    lengths: [800],
    hours: '7.5時間(9:00~16:30)',
    source: 'https://www.mlit.go.jp/koku/content/002021266.pdf#page=6',
    checked: '2026-10-25',
    notes: '',
  },
  {
    code: 'JP008',
    iata: '',
    name: '八尾空港',
    location: '大阪府八尾市',
    runway: '(A)1,490m×45m : (B)955m×30m',
    lengths: [1490, 955],
    hours: '11.5時間(8:00~19:30)',
    source: 'https://www.mlit.go.jp/koku/content/002021266.pdf#page=7',
    checked: '2026-10-25',
    notes: '',
  },
  {
    code: 'OKD',
    iata: 'OKD',
    name: '札幌飛行場',
    location: '北海道札幌市',
    runway: '1,500m×45m',
    lengths: [1500],
    hours: '13時間 (7:30~20:30)',
    source: 'https://www.mlit.go.jp/koku/content/002021267.pdf#page=1',
    checked: '2026-10-25',
    notes: '',
  },
  {
    code: 'MSJ',
    iata: 'MSJ',
    name: '三沢飛行場',
    location: '青森県三沢市',
    runway: '3,050m×45m',
    lengths: [3050],
    hours: '11.5時間(8:30~20:00)',
    source: 'https://www.mlit.go.jp/koku/content/002021267.pdf#page=2',
    checked: '2026-10-25',
    notes: '',
  },
  {
    code: 'IBR',
    iata: 'IBR',
    name: '百里飛行場',
    location: '茨城県小美玉市',
    runway: '(A)2,700m×45m : (B)2,700m×45m',
    lengths: [2700, 2700],
    hours: '13.5時間(7:30~21:00)',
    source: 'https://www.mlit.go.jp/koku/content/002021267.pdf#page=3',
    checked: '2026-10-25',
    notes: '',
  },
  {
    code: 'KMQ',
    iata: 'KMQ',
    name: '小松飛行場',
    location: '石川県小松市',
    runway: '2,700m×45m',
    lengths: [2700],
    hours: '15時間(7:30~22:30)',
    source: 'https://www.mlit.go.jp/koku/content/002021267.pdf#page=4',
    checked: '2026-10-25',
    notes: '',
  },
  {
    code: 'YGJ',
    iata: 'YGJ',
    name: '美保飛行場',
    location: '鳥取県境港市',
    runway: '2,500m×45m',
    lengths: [2500],
    hours: '15時間 (7:00~22:00)',
    source: 'https://www.mlit.go.jp/koku/content/002021267.pdf#page=5',
    checked: '2026-10-25',
    notes: '',
  },
  {
    code: 'IWK',
    iata: 'IWK',
    name: '岩国飛行場',
    location: '山口県岩国市',
    runway: '2,440m×60m',
    lengths: [2440],
    hours: '15時間(7:30~22:30)',
    source: 'https://www.mlit.go.jp/koku/content/002021267.pdf#page=6',
    checked: '2026-10-25',
    notes: '',
  },
  {
    code: 'TKS',
    iata: 'TKS',
    name: '徳島飛行場',
    location: '徳島県板野郡松茂町',
    runway: '2,500m×45m',
    lengths: [2500],
    hours: '14.5時間(7:00~21:30)',
    source: 'https://www.mlit.go.jp/koku/content/002021267.pdf#page=7',
    checked: '2026-10-25',
    notes: '',
  },
  {
    code: 'NRT',
    iata: 'NRT',
    name: '成田国際空港',
    location: '千葉県成田市',
    runway: 'A: 4,000m × 60m ／ B: 2,500m × 60m',
    lengths: [4000, 2500],
    hours: '6:00〜23:00',
    source: 'https://www.mlit.go.jp/koku/content/001875594.pdf',
    checked: '2026-10-25',
    notes:
      'ダイヤ作成上は23:00までとして扱います（利用者指定）。資料上はA滑走路6:00〜24:00、B滑走路6:00〜23:00。',
  },
  {
    code: 'NGO',
    iata: 'NGO',
    name: '中部国際空港',
    location: '愛知県常滑市',
    runway: '3,500m × 60m',
    lengths: [3500],
    hours: '24時間（維持作業による滑走路閉鎖を除く）',
    source: 'https://www.pref.aichi.jp/soshiki/kouku/0000005832.html',
    checked: '2026-10-25',
    notes: '',
  },
  {
    code: 'KIX',
    iata: 'KIX',
    name: '関西国際空港',
    location: '大阪府泉佐野市ほか',
    runway: 'A: 3,500m ／ B: 4,000m',
    lengths: [3500, 4000],
    hours: '24時間',
    source: 'https://www.pref.osaka.lg.jp/documents/32422/siryou4_1.pdf',
    checked: '2026-10-25',
    notes: '',
  },
  {
    code: 'ITM',
    iata: 'ITM',
    name: '大阪国際空港（伊丹）',
    location: '大阪府豊中市・池田市、兵庫県伊丹市',
    runway: 'A: 1,828m × 45m ／ B: 3,000m × 60m',
    lengths: [1828, 3000],
    hours: '7:00〜21:00',
    source: 'https://www.pref.osaka.lg.jp/o020060/kutai/kuusen/osakakokusai_gaiyou.html',
    checked: '2026-10-25',
    notes: '',
  },
  {
    code: 'JP099',
    iata: '',
    name: '千歳飛行場',
    location: '北海道千歳市',
    runway: '未確認',
    lengths: [],
    hours: '未確認',
    source: 'https://www.mlit.go.jp/koku/15_bf_000310.html',
    checked: '2026-10-25',
    notes: '新千歳空港とは別の共用飛行場。運用条件は管理者に確認。',
  },
];
// Display labels are independent from the official airport catalog.
let airportDisplayNames = {};
try {
  airportDisplayNames =
    JSON.parse(localStorage.getItem('toki-airport-display-names-v1') || '{}') || {};
} catch (e) {}
function airportPlaceName(a) {
  const places = {
    KIJ: '新潟',
    OKD: '札幌',
    CTS: '札幌',
    NGO: '名古屋',
    NKM: '名古屋',
    UKB: '神戸',
    HND: '東京',
    NRT: '成田',
    KIX: '大阪',
    ITM: '大阪',
    MSJ: '三沢',
    IBR: '茨城',
    KMQ: '小松',
    YGJ: '米子',
    IWK: '岩国',
    TKS: '徳島',
  };
  return (
    places[a.code] ||
    a.name
      .replace(/（[^）]*）/g, '')
      .replace(/国際空港|空港|飛行場/g, '')
      .trim()
  );
}
function airportDisplayName(a) {
  return airportDisplayNames[a.code] || airports[a.code] || airportPlaceName(a);
}
for (const a of japanAirportCatalog)
  if (airports[a.code]) {
    if (typeof airportDisplayNames[a.code] === 'string' && airportDisplayNames[a.code].trim())
      airports[a.code] = airportDisplayNames[a.code];
    else if (
      airports[a.code] === a.name ||
      ['札幌（丘珠）', '名古屋（中部）'].includes(airports[a.code])
    )
      airports[a.code] = airportPlaceName(a);
  }
function saveAirportDisplayName(code, name) {
  name = name.trim();
  if (!name || name.length > 60) throw Error('表示名は1〜60文字で入力してください。');
  const previousNames = localStorage.getItem('toki-airport-display-names-v1'),
    previousAirports = localStorage.getItem('toki-airports-v1');
  const names = { ...airportDisplayNames, [code]: name },
    next = { ...airports };
  if (next[code]) next[code] = name;
  try {
    localStorage.setItem('toki-airport-display-names-v1', JSON.stringify(names));
    localStorage.setItem('toki-airports-v1', JSON.stringify(next));
  } catch (error) {
    try {
      if (previousNames === null) localStorage.removeItem('toki-airport-display-names-v1');
      else localStorage.setItem('toki-airport-display-names-v1', previousNames);
      if (previousAirports === null) localStorage.removeItem('toki-airports-v1');
      else localStorage.setItem('toki-airports-v1', previousAirports);
    } catch (ignore) {}
    throw Error('表示名を保存できませんでした。');
  }
  airportDisplayNames = names;
  Object.assign(airports, next);
  render();
  renderAirportMaster();
  renderAirportChoices();
  renderJapanAirportList();
  renderJapanAirportDetail();
}
// Airport catalog hours are also operational constraints, unless explicitly overridden.
function catalogAirportConstraints() {
  return japanAirportCatalog.flatMap((a) => {
    const text = a.hours.normalize('NFKC'),
      matches = [...text.matchAll(/(\d{1,2}):([0-5]\d)\s*[~〜～―–-]\s*(\d{1,2}):([0-5]\d)/g)];
    if (!matches.length && text.includes('24時間')) return [];
    if (matches.length === 1 && !/季節|曜日|土日|平日|休日|祝日/.test(text)) {
      const m = matches[0],
        start = m[1].padStart(2, '0') + ':' + m[2],
        end = m[3].padStart(2, '0') + ':' + m[4];
      if (Number(m[1]) < 24 && Number(m[3]) <= 24 && (m[3] !== '24' || m[4] === '00'))
        return [{ kind: 'airport', airport: a.code, start, end, name: '空港一覧の運用時間' }];
    }
    return [
      {
        kind: 'airport-note',
        airport: a.code,
        name: matches.length > 1 ? '季節・曜日などにより異なります' : text || '未確認です',
      },
    ];
  });
}
const catalogOperatingConstraints = catalogAirportConstraints();
Toki.setAirportHoursProvider(() => catalogOperatingConstraints);
const catalogSection = document.createElement('div');
catalogSection.className = 'japan-airport-catalog';
catalogSection.innerHTML = `<div class="actions"><input id="japan-airport-search" placeholder="空港名・空港コード・都道府県で検索" aria-label="日本の空港を検索"><span id="japan-airport-count"></span></div><div class="japan-airport-layout"><div class="japan-airport-list" id="japan-airport-list"></div><div id="japan-airport-detail"></div></div>`;
const airportForm = $('airport-master-list').parentNode;
airportForm.insertBefore(catalogSection, airportForm.querySelector('.airport-register-form'));
let selectedJapanAirport = 'KIJ';
function renderJapanAirportList() {
  const query = $('japan-airport-search').value.trim().toLowerCase();
  const items = japanAirportCatalog.filter((a) =>
    (a.name + ' ' + airportDisplayName(a) + ' ' + a.iata + ' ' + a.location)
      .toLowerCase()
      .includes(query)
  );
  $('japan-airport-count').textContent = items.length + ' / 97空港';
  $('japan-airport-list').innerHTML = items
    .map(
      (a) =>
        `<button class="japan-airport-row ${selectedJapanAirport === a.code ? 'selected' : ''}" data-japan-airport="${a.code}"><b>${esc(a.iata || '—')}</b><span>${esc(airportDisplayName(a))}</span><small>${Toki.airportChoices.from.includes(a.code) || Toki.airportChoices.to.includes(a.code) ? '登録済' : ''}</small></button>`
    )
    .join('');
}
function renderJapanAirportDetail() {
  const a = japanAirportCatalog.find((a) => a.code === selectedJapanAirport);
  if (!a) return;
  $('japan-airport-detail').innerHTML =
    `<h3>${esc(a.name)} <small>${esc(a.iata || 'IATAコードなし')}</small></h3><div class="actions"><label>リストの表示名 <input id="japan-airport-display-name" maxlength="60" value="${esc(airportDisplayName(a))}"></label><button id="japan-airport-display-save" type="button">表示名を保存</button></div><p id="japan-airport-display-error" role="alert" style="color:#b91c1c"></p><dl><dt>所在地</dt><dd>${esc(a.location)}</dd><dt>運用時間・利用時間</dt><dd class="airport-hours">${esc(a.hours)}</dd><dt>滑走路長・幅</dt><dd>${esc(a.runway)}</dd>${a.notes ? `<dt>備考</dt><dd>${esc(a.notes)}</dd>` : ''}</dl><div class="airport-registration-state"><span>出発空港：${Toki.airportChoices.from.includes(a.code) ? '登録済み' : '未登録'}</span><span>到着空港：${Toki.airportChoices.to.includes(a.code) ? '登録済み' : '未登録'}</span></div><p class="airport-source"><a href="${a.source}" target="_blank" rel="noopener">出典資料を見る</a> ／ 確認日 ${a.checked}</p><div class="actions"><button id="japan-airport-register" class="primary">選択した空港を登録</button><button id="japan-airport-unregister">選択肢から外す</button></div>`;
  $('japan-airport-display-save').onclick = () => {
    try {
      saveAirportDisplayName(a.code, $('japan-airport-display-name').value);
    } catch (error) {
      $('japan-airport-display-error').textContent = error.message;
    }
  };
  $('japan-airport-register').onclick = () => registerJapanAirport(a.code);
  $('japan-airport-unregister').onclick = () => unregisterJapanAirport(a.code);
}
function registerJapanAirport(code) {
  const direction = 'both';
  const a = japanAirportCatalog.find((a) => a.code === code);
  if (!a) return;
  const previous = { ...airports },
    previousChoices = structuredClone(Toki.airportChoices),
    next = { ...airports, [code]: airportDisplayName(a) },
    choices = structuredClone(Toki.airportChoices);
  for (const key of direction === 'both' ? ['from', 'to'] : [direction])
    if (!choices[key].includes(code)) choices[key].push(code);
  try {
    localStorage.setItem('toki-airports-v1', JSON.stringify(next));
    localStorage.setItem('toki-airport-choices-v1', JSON.stringify(choices));
  } catch (e) {
    try {
      localStorage.setItem('toki-airports-v1', JSON.stringify(previous));
      localStorage.setItem('toki-airport-choices-v1', JSON.stringify(previousChoices));
    } catch (ignore) {}
    toast('空港を保存できませんでした。');
    return;
  }
  Object.assign(airports, next);
  Toki.airportChoices = choices;
  render();
  renderAirportMaster();
  renderAirportChoices();
  renderJapanAirportList();
  renderJapanAirportDetail();
  toast(a.name + 'を登録しました。');
}
$('japan-airport-search').oninput = renderJapanAirportList;
$('japan-airport-list').onclick = (e) => {
  const b = e.target.closest('[data-japan-airport]');
  if (!b) return;
  selectedJapanAirport = b.dataset.japanAirport;
  renderJapanAirportList();
  renderJapanAirportDetail();
};
const showSettingsBeforeCatalog = showSettingsPage;
showSettingsPage = function (show) {
  showSettingsBeforeCatalog(show);
  if (show) {
    renderJapanAirportList();
    renderJapanAirportDetail();
  }
};
renderJapanAirportList();
renderJapanAirportDetail();

function unregisterJapanAirport(code) {
  const direction = 'both';
  const next = structuredClone(Toki.airportChoices),
    directions = direction === 'both' ? ['from', 'to'] : [direction];
  for (const key of directions) {
    if (next[key].includes(code) && next[key].length <= 1) {
      toast('出発・到着それぞれ1空港以上残してください。');
      return;
    }
    next[key] = next[key].filter((c) => c !== code);
  }
  try {
    localStorage.setItem('toki-airport-choices-v1', JSON.stringify(next));
  } catch (e) {
    toast('保存できませんでした。');
    return;
  }
  Toki.airportChoices = next;
  render();
  renderAirportMaster();
  renderAirportChoices();
  renderJapanAirportList();
  renderJapanAirportDetail();
  toast('選択肢から外しました。作成済みの便はそのまま残ります。');
}
