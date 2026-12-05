# FLIGHT SCHEDULE PLANNER

TOKI AIRのダイヤ検討ツール。Vite + Vue 3 + TypeScript。

新しい設計(データモデル・画面構成・実装の構成)は [docs/design.md](docs/design.md) を参照。
旧画面(元の `FLIGHTPLANNER.html` を分割したもの)は、移行が終わるまで URL に `?legacy` を付けると開ける。

## コマンド

```sh
npm install
npm run dev        # 開発サーバー(legacy配下を編集すると自動で再読み込みされる)
npm run build      # 型チェックのあと、dist/index.html(単一ファイル)を出力する
npm run typecheck  # 型チェックのみ
npm test           # テスト(旧データの変換、操作の規則、大きなデータでの処理時間)
npm run format     # src配下のTS・CSSを整形する
```

`dist/index.html`は元のアプリと同じく、ファイルを開くだけで動く。

## フォルダ構成

```
├─ index.html                  Viteの入口(#appだけを持つ)
├─ vite.config.ts              Vite設定
├─ build/legacy-scripts.ts     legacyスクリプトを実行可能な形に変換するViteプラグイン
└─ src/
   ├─ main.ts                  Vueをマウントし、legacyスクリプトを起動する
   ├─ App.vue                  元の<body>直下の要素を、元と同じ順序で並べる
   ├─ startup/                 起動処理(型付き)
   ├─ types/                   仮想モジュール・グローバルの型定義
   ├─ assets/                  ロゴ画像(元はbase64埋め込み)
   ├─ components/              画面の静的マークアップ
   │  ├─ layout/               サイドバー・ヘッダー・メイン領域
   │  ├─ pages/                定期便・設定・統合スケジュールの各ページ(planner/にパネル)
   │  ├─ dialogs/              ダイアログ
   │  └─ overlays/             右クリックメニュー・パレット・トースト
   ├─ styles/                  CSS。index.cssが読み込み順を定義する
   └─ legacy/                  元のスクリプトを機能別に分割したもの
      ├─ load-order.ts         実行順の定義(最重要)
      ├─ storage/ core/ calendar/ library/ season/ period/ plan/ timeline/
      ├─ charter/ aog/ aircraft/ integrated/ palette/ reports/ export/ import/
      └─ settings/ events/ flights/ seats/ sidebar/ header/ backup/ history/ notes/ i18n/ …
```

## 重要な前提: legacyスクリプトの扱い

元のアプリは、約100本のスクリプトがグローバルスコープを共有し、前のスクリプトの関数やイベントハンドラを後のスクリプトが
上書き・拡張する作りになっている(例: `$('create-plan').onclick`を包み直す)。
この構造を保つため、`src/legacy`配下は次のように扱っている。

- ES Moduleではなく、元と同じ**通常スクリプト**として、`load-order.ts`の順に実行する。
- 各ファイルは`// @ts-nocheck`付きで、型チェックの対象外である。型付きなのは`startup/`・`build/`・`types/`のみ。
- **`load-order.ts`の順序を変えると動作が変わる。** 新しいファイルは、依存する側を後ろに置く。
- CSSも同様に、後勝ちの上書きに依存する。`styles/index.css`の順序を保つこと。

段階的に型付きへ移行するときは、他のファイルから参照されない末端のファイルから、`@ts-nocheck`を外して型を付ける。
