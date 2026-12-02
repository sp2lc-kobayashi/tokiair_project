import { migrateLegacy } from '../migration/migrateLegacy.ts';
import type { MigrationReport } from '../migration/migrateLegacy.ts';
import { LocalStorageScheduleRepository } from './localStorageScheduleRepository.ts';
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
  if (repository.isInitialized()) return { repository, migration: null };
  const { data, report } = migrateLegacy(storage, newId);
  await repository.save(data);
  return { repository, migration: report };
}
