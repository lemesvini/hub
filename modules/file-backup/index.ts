import { NativeModule, requireNativeModule } from "expo";

declare class FileBackupModule extends NativeModule<Record<never, never>> {
  /** Marca o arquivo como fora do backup do iCloud (`isExcludedFromBackup`). */
  exclude(uri: string): void;
  isExcluded(uri: string): boolean;
}

const FileBackup = requireNativeModule<FileBackupModule>("FileBackup");

export const excludeFromBackup = (uri: string) => FileBackup.exclude(uri);
export const isExcludedFromBackup = (uri: string) => FileBackup.isExcluded(uri);
