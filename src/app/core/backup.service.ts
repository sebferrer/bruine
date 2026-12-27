import { inject, Injectable } from '@angular/core';
import { saveTextFile } from './files';
import { LibraryService } from './library.service';
import { makeBackup, parseBackup } from './mix-format';
import { SavedMix, StoreService } from './store.service';

export interface ImportResult {
  mixes: number;
  favorites: number;
}

/**
 * Backup of the mixes and favorites to a JSON file, and restore from that file. Importing adds without
 * erasing anything: an existing mix is only replaced by a more recent version.
 */
@Injectable({ providedIn: 'root' })
export class BackupService {
  private readonly store = inject(StoreService);
  private readonly library = inject(LibraryService);

  async export(dialogTitle: string): Promise<void> {
    const backup = makeBackup(this.store.mixes(), this.store.favorites());
    const day = new Date().toISOString().slice(0, 10);
    await saveTextFile(`bruine-backup-${day}.json`, JSON.stringify(backup, null, 2), 'application/json', dialogTitle);
  }

  /** The number of mixes and favorites added (or updated), or null if the file is not a backup. */
  import(text: string): ImportResult | null {
    const backup = parseBackup(text);
    if (!backup) return null;
    let mixes = 0;
    const all: SavedMix[] = [...this.store.mixes()];
    for (const mix of backup.mixes) {
      const i = all.findIndex((m) => m.id === mix.id);
      if (i < 0) {
        all.push(mix);
        mixes++;
      } else if (mix.updatedAt > all[i].updatedAt && JSON.stringify(all[i]) !== JSON.stringify(mix)) {
        all[i] = mix;
        mixes++;
      }
    }
    this.store.mixes.set(all);
    // Only the favorites that point to an existing sound (color, ambience or mix)
    const known = new Set(this.store.favorites());
    const added = backup.favorites.filter((id) => !known.has(id) && this.library.find(id));
    if (added.length) this.store.favorites.update((f) => [...f, ...added]);
    return { mixes, favorites: added.length };
  }
}
