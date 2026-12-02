import { importLegacySettings } from '../migration/migrateLegacySettings.ts';
import { migrateLegacy } from '../migration/migrateLegacy.ts';
import type { MigrationReport } from '../migration/migrateLegacy.ts';
import { LocalStorageScheduleRepository, SCHEMA_VERSION } from './localStorageScheduleRepository.ts';
import type { KeyValueStorage } from './localStorageScheduleRepository.ts';

export interface OpenedRepository {
  repository: LocalStorageScheduleRepository;
  /** 今回の起動で旧データから変換した場合の結果。変換していなければ null。 */
  migration: MigrationReport | null;
}

/**
 * 保存先を開く。新形式のデータが無ければ、旧データ(あれば)を一度だけ変換して保存する。
 * 旧データは読むだけで、書き換えも削除もしない。旧アプリを開いても、旧データはそのまま残っている。
 * 変換に失敗した場合は例外を投げ、新形式のデータは何も作らない(次回の起動でやり直せる)。
 */
export async function openScheduleRepository(
  storage: KeyValueStorage,
  newId?: () => string
): Promise<OpenedRepository> {
  const repository = new LocalStorageScheduleRepository(storage);
  if (repository.isInitialized()) {
    // 古い版(v2)の保存データは、新しい項目を補い、旧データの設定を取り込んで、新しい版で保存し直す。
    if (repository.schemaVersion() !== SCHEMA_VERSION) {
      const old = await repository.load();
      if (old) {
        importLegacySettings(old, storage);
        await repository.save(old);
      }
    }
    return { repository, migration: null };
  }
  const { data, report } = migrateLegacy(storage, newId);
  importLegacySettings(data, storage);
  await repository.save(data);
  return { repository, migration: report };
}
