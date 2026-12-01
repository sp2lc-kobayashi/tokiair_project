import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { transformWithEsbuild, type Plugin } from 'vite';
import { appScripts, earlyScripts } from '../src/legacy/load-order';

/** 仮想モジュールの名前。型は src/types/virtual-modules.d.ts にある。 */
const VIRTUAL_ID = 'virtual:legacy-scripts';
const RESOLVED_ID = `\0${VIRTUAL_ID}`;

/**
 * src/legacy 配下のTypeScriptを、通常スクリプトとして実行できるJavaScriptへ変換するVite用プラグイン。
 *
 * legacyスクリプトは、元のHTMLの <script> と同じく、ES Moduleではなくグローバルスコープを共有する。
 * そのためバンドラーには通さず、型を取り除いただけの文字列として `virtual:legacy-scripts` から渡す。
 * 実行は src/startup/startLegacyApp.ts が行う。
 */
export function legacyScripts(): Plugin {
  let legacyDir = '';

  /** 1ファイルを読み込み、型を取り除いたJavaScriptへ変換する。 */
  async function compile(name: string) {
    const file = path.join(legacyDir, `${name}.ts`);
    const source = await readFile(file, 'utf8');
    const { code } = await transformWithEsbuild(source, file, {
      loader: 'ts',
      target: 'esnext',
      tsconfigRaw: { compilerOptions: {} },
    });
    // 開発者ツールで、元のファイル名が表示されるようにする。
    return { file, script: { name, code: `${code}\n//# sourceURL=legacy/${name}.ts\n` } };
  }

  return {
    name: 'legacy-scripts',

    configResolved(config) {
      legacyDir = path.join(config.root, 'src', 'legacy');
    },

    resolveId(id) {
      return id === VIRTUAL_ID ? RESOLVED_ID : null;
    },

    async load(id) {
      if (id !== RESOLVED_ID) return null;
      const compileAll = async (names: readonly string[]) => {
        const results = await Promise.all(names.map(compile));
        // 開発サーバーが、ファイルの変更を検知できるようにする。
        results.forEach(({ file }) => this.addWatchFile(file));
        return results.map(({ script }) => script);
      };
      const early = await compileAll(earlyScripts);
      const app = await compileAll(appScripts.map(([, name]) => name));
      return [
        `export const earlyScripts = ${JSON.stringify(early)};`,
        `export const appScripts = ${JSON.stringify(app)};`,
      ].join('\n');
    },

    handleHotUpdate({ file, server }) {
      if (!file.startsWith(legacyDir) || !file.endsWith('.ts')) return;
      // 実行済みのスクリプトは差し替えられないため、変更時はページ全体を読み込み直す。
      const mod = server.moduleGraph.getModuleById(RESOLVED_ID);
      if (mod) server.moduleGraph.invalidateModule(mod);
      server.ws.send({ type: 'full-reload' });
      return [];
    },
  };
}
