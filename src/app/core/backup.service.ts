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
 * Sauvegarde des mélanges et des favoris dans un fichier JSON, et retour depuis ce fichier. L'import
 * ajoute sans rien effacer : un mélange déjà là n'est remplacé que par une version plus récente.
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

  /** Le nombre de mélanges et de favoris ajoutés (ou mis à jour), ou null si le fichier n'est pas une sauvegarde. */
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
    // Seuls les favoris qui désignent un son qui existe (couleur, ambiance ou mélange)
    const known = new Set(this.store.favorites());
    const added = backup.favorites.filter((id) => !known.has(id) && this.library.find(id));
    if (added.length) this.store.favorites.update((f) => [...f, ...added]);
    return { mixes, favorites: added.length };
  }
}
