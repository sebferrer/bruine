// Construit le site web dans dist/web : page d'accueil, puis l'appli complète dans le navigateur.
// Le contenu de dist/web se dépose tel quel à la racine du site (FTP), sans rien configurer.
// Usage : npm run build:web
//         npm run build:web -- --base-href /sous-dossier/   (si le site n'est pas à la racine du domaine)
import { execSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const OUT = 'dist/web';
/** Les adresses de l'appli et des pages du site (src/app/start.routes.web.ts et app.routes.ts). */
const ROUTES = ['listen', 'studio', 'settings', 'shared', 'updates', 'privacy', 'terms-conditions'];

/**
 * Empreintes (SHA-256) des certificats qui signent l'appli Android : un lien https://bruine.app/shared
 * ouvre l'appli au lieu du navigateur si elle est signée par l'un d'eux.
 * - la clé de débogage de cette machine (~/.android/debug.keystore), pour les APK de test ;
 * - à la publication, ajouter celle de la signature Google Play (Play Console > Intégrité de l'appli).
 */
const ANDROID_CERTS = ['9A:C9:CB:F0:4A:89:91:B0:AB:9C:A3:FF:FF:C8:F8:BC:E3:BB:E5:AB:52:E5:E6:CE:CC:A2:B5:D8:04:53:39:7B'];

const extra = process.argv.slice(2).join(' ');
const run = (cmd) => execSync(cmd, { stdio: 'inherit' });

run('node scripts/build-worklet.mjs --minify');

// Le moteur audio est le seul fichier de code dont le nom ne change pas d'un build à l'autre : son
// empreinte passe dans son adresse (?v=..., voir audio-engine.service.ts), pour qu'aucun navigateur
// ne garde l'ancien moteur en cache. Les autres fichiers ont déjà leur empreinte dans leur nom.
const workletVersion = createHash('sha256').update(readFileSync('public/worklet/bruine-processor.js')).digest('hex').slice(0, 8);
run(`npx ng build --configuration production,web --define "WORKLET_VERSION='${workletVersion}'" ${extra}`.trim());

// Une copie de la page par adresse : /studio ouvert directement marche sur n'importe quel serveur,
// même sans le fichier .htaccess ci-dessous (Apache, nginx, hébergement mutualisé...)
for (const route of ROUTES) {
  mkdirSync(join(OUT, route), { recursive: true });
  copyFileSync(join(OUT, 'index.html'), join(OUT, route, 'index.html'));
}
copyFileSync(join(OUT, 'index.html'), join(OUT, '404.html'));

// Le lien entre le site et l'appli Android (App Links)
mkdirSync(join(OUT, '.well-known'), { recursive: true });
writeFileSync(
  join(OUT, '.well-known', 'assetlinks.json'),
  JSON.stringify(
    [
      {
        relation: ['delegate_permission/common.handle_all_urls'],
        target: { namespace: 'android_app', package_name: 'app.bruine', sha256_cert_fingerprints: ANDROID_CERTS },
      },
    ],
    null,
    2,
  ) + '\n',
);

// L'icône des partages (aperçu d'un lien) et de l'écran d'accueil d'iOS : celle du Play Store
copyFileSync('android/app/src/main/ic_launcher-playstore.png', join(OUT, 'icon-512.png'));

// Apache (OVH et la plupart des hébergements mutualisés). Chaque bloc ne s'applique que si le module
// est actif : sans lui, le fichier est ignoré plutôt que de casser le site.
writeFileSync(
  join(OUT, '.htaccess'),
  `# Bruine : site statique. Généré par scripts/build-web.mjs.

# Une adresse inconnue renvoie vers l'appli, qui affiche la bonne page
ErrorDocument 404 /404.html
<IfModule mod_rewrite.c>
  RewriteEngine On
  RewriteCond %{REQUEST_FILENAME} !-f
  RewriteCond %{REQUEST_FILENAME} !-d
  RewriteRule ^ index.html [L]
</IfModule>

<IfModule mod_headers.c>
  # Les pages et le moteur audio se rechargent à chaque mise à jour du site
  <FilesMatch "\\.(html|js)$">
    Header set Cache-Control "no-cache"
  </FilesMatch>
  # Les fichiers dont le nom finit par une empreinte (main-AB12CD34.js, chunk-BaKXUq-9.js) ne changent jamais
  <FilesMatch "-[A-Za-z0-9_-]{8}\\.(js|css|woff2?)$">
    Header set Cache-Control "public, max-age=31536000, immutable"
  </FilesMatch>
</IfModule>

<IfModule mod_deflate.c>
  AddOutputFilterByType DEFLATE text/html text/css text/javascript application/javascript image/svg+xml application/json
</IfModule>
`,
);

const size = (dir) =>
  readdirSync(dir).reduce((sum, name) => {
    const path = join(dir, name);
    const info = statSync(path);
    return sum + (info.isDirectory() ? size(path) : info.size);
  }, 0);

console.log(`
Site prêt dans ${OUT} (${(size(OUT) / 1e6).toFixed(1)} Mo).
Dépose tout son contenu (le fichier .htaccess et le dossier .well-known compris) à la racine du site, en HTTPS :
le son passe par un AudioWorklet, que les navigateurs réservent aux pages sécurisées.
`);
