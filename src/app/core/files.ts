import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { isNative } from './native-playback';

/**
 * Propose un fichier texte : téléchargement dans le navigateur, feuille de partage sur Android
 * (Drive, Fichiers, messagerie). Le fichier ne quitte l'appareil que si on choisit de l'envoyer.
 */
export async function saveTextFile(name: string, text: string, type: string, dialogTitle: string): Promise<void> {
  if (isNative()) {
    await Filesystem.writeFile({ path: name, data: text, directory: Directory.Cache, encoding: Encoding.UTF8 });
    const { uri } = await Filesystem.getUri({ path: name, directory: Directory.Cache });
    await Share.share({ title: name, url: uri, dialogTitle });
    return;
  }
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
