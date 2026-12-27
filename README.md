<div align="center">
  <img src="public/logo.svg" alt="Bruine logo" width="96">
  <h1>Bruine</h1>
  <p>Listen to colored noise, and mix your own. Free, offline, on Android and on the web.</p>
  <p>
    <a href="https://bruine.app">Website</a> ·
    <a href="https://play.google.com/store/apps/details?id=app.bruine">Google Play</a> ·
    <a href="https://bruine.app/updates">Changelog</a>
  </p>
</div>

## Features

- **Nine noise colors**: white, pink, brown, blue, violet, grey, green, black and velvet, plus ready-made ambiences
- **No loops**: the sound is computed live on the device, not played from a recording
- **Studio**: layer noises, filter them, pick the algorithm behind each one, and watch the spectrum live
- **Made for the night**: background playback on Android, sleep timer with fade-out, night screen
- **Save, share, export**: keep your mixes, send them as a link, or export them to WAV
- **Private**: no account, no tracking, your mixes stay on your device
- **Seven languages**: English, French, German, Spanish, Italian, Portuguese and Japanese

## Getting started

You need [Node.js](https://nodejs.org) 24.15 or later (the exact version used is in [`.nvmrc`](.nvmrc)).

```bash
git clone https://github.com/sebferrer/bruine.git
cd bruine
npm install
npm start
```

Then open http://localhost:4200.

### Android

You also need [Android Studio](https://developer.android.com/studio) and JDK 21 (bundled with it).

```bash
npm run android
```

This builds the app, syncs the Capacitor project and opens it in Android Studio. Run it from there on a device or an emulator.

## Scripts

| Command | Description |
|---|---|
| `npm start` | Start the app's dev server |
| `npm run start:web` | Same, for the website (landing page + app) |
| `npm run build` | Build the app into `dist/bruine/browser` |
| `npm run build:web` | Build the website into `dist/web` |
| `npm run build:android` | Build the app and sync it to the Android project |
| `npm test` | Build everything and run all the tests |
| `npm run test:unit` | Test the audio engine and core logic in Node (no build needed) |

Browser tests use [Playwright](https://playwright.dev) and require Google Chrome.

## How it works

The audio engine is plain TypeScript, with no dependency on Angular or the Web Audio API. It runs in an `AudioWorklet`, on the browser's audio thread. The interface is built with Angular, and Capacitor packages it for Android, where a foreground service keeps the sound playing with the screen off.

```
src/dsp/        Audio engine: generators, filters, mixing
src/worklet/    AudioWorklet processor that runs the engine
src/app/        Angular app and website
android/        Capacitor project and playback service
tests/          Unit, app and website tests
```

To learn more about noise colors, read [La couleur des bruits](https://blog.kimi.ovh/p/color-of-noises/) (in French), the article behind the project.

## License

[MIT](LICENSE) © Sébastien Ferrer
