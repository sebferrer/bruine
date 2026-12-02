import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { PLAY_STORE_URL } from '../../src/app/core/links';
import { PRIVACY } from '../../src/app/site/privacy';
import { RELEASES } from '../../src/app/site/releases';
import { TERMS } from '../../src/app/site/terms';

// Les contenus des pages annexes du site : journal des versions et pages légales.

test('the changelog is ordered, dated and written in both languages', () => {
  const { version } = JSON.parse(readFileSync('package.json', 'utf8')) as { version: string };
  expect(RELEASES[0].version, 'la version en cours doit être en tête du journal').toBe(version);

  const versions = RELEASES.map((r) => r.version);
  expect(new Set(versions).size).toBe(versions.length);
  const dates = RELEASES.map((r) => r.date);
  expect(dates, 'de la plus récente à la plus ancienne').toEqual([...dates].sort().reverse());

  for (const release of RELEASES) {
    expect(release.version).toMatch(/^\d+\.\d+\.\d+$/);
    expect(release.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(Number.isNaN(Date.parse(release.date)), release.date).toBe(false);
    expect(release.notes.en.length, release.version).toBeGreaterThan(0);
    expect(release.notes.fr.length, release.version).toBe(release.notes.en.length);
  }
});

test('the legal pages have the same outline in both languages', () => {
  for (const doc of [PRIVACY, TERMS]) {
    expect(doc.fr.blocks.length, doc.en.title).toBe(doc.en.blocks.length);
    doc.en.blocks.forEach((block, i) => {
      const other = doc.fr.blocks[i];
      const where = `${doc.en.title}, ${block.heading ?? 'introduction'}`;
      expect(!!other.heading, where).toBe(!!block.heading);
      expect(other.text?.length, where).toBe(block.text?.length);
      expect(other.list?.length, where).toBe(block.list?.length);
      expect(other.links?.map((l) => l.href), where).toEqual(block.links?.map((l) => l.href));
    });
  }
});

test('the Google Play link carries the Android application id', () => {
  test.skip(!PLAY_STORE_URL, 'pas encore de lien vers Google Play');
  const gradle = readFileSync('android/app/build.gradle', 'utf8');
  const applicationId = /applicationId\s+"([^"]+)"/.exec(gradle)?.[1];
  expect(applicationId).toBeTruthy();
  // La fiche d'une appli est toujours à cette adresse : un autre identifiant mène à une page introuvable
  expect(PLAY_STORE_URL).toBe(`https://play.google.com/store/apps/details?id=${applicationId}`);
});

test('the privacy policy accounts for every Android permission', () => {
  const manifest = readFileSync('android/app/src/main/AndroidManifest.xml', 'utf8');
  const permissions = [...manifest.matchAll(/<uses-permission android:name="android\.permission\.(\w+)"/g)].map((m) => m[1]).sort();
  // La politique annonce : pas d'accès à Internet, et un micro déclaré mais pas encore utilisé.
  // Si cette liste change, mettre à jour src/app/site/privacy.ts (les deux langues), puis cette liste.
  expect(permissions).toEqual(['FOREGROUND_SERVICE', 'FOREGROUND_SERVICE_MEDIA_PLAYBACK', 'MODIFY_AUDIO_SETTINGS', 'RECORD_AUDIO', 'WAKE_LOCK']);
});
