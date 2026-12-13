# LingYing Drama — Android & iOS Mobile Apps

Native Android and iOS apps powered by Capacitor 7 (`com.hknovaxrproduction.lingying`), synced in real time with **https://lingyingdrama.com** (same account database, login sessions, USD wallet, unlocked episodes, watch history, comments, and Cloudflare R2 video catalogue).

## How Live Sync Works
- **API & Database Sync:** Inside the native Android (`https://localhost`) and iOS (`capacitor://localhost`) apps, `src/api.ts` routes all `/api/*` requests directly to `https://lingyingdrama.com/api/*`.
- **Login & Account Sync:** `POST /api/auth/login` and `/api/auth/register` from the native app mint a session in the shared SQLite `sessions` table and return a Bearer token stored locally (`lingying-native-session`). Logging in or out syncs immediately across Web, Android, and iOS.
- **Video Database Sync:** Free episodes stream directly from `https://lingyingdrama.com/api/episodes/:id/stream`. Paid/unlocked episodes request a 2-hour, episode-scoped media ticket (`POST /api/episodes/:id/media-token`) so native `<video>` players stream with full byte-range support without exposing session tokens in URLs or failing iOS cross-site cookie rules.
- **Account & Wallet Refresh:** Stripe Checkout and external auth open via `@capacitor/browser` and automatically call `/api/auth/me` whenever the app returns to the foreground.

## Build & Sync Commands

### 1. Rebuild web assets and sync into Android & iOS
```bash
npm run build:cloudflare
cd mobile
npm install
npx cap sync
```

### 2. Android (Windows / macOS / Linux)
Requires JDK 21 and Android SDK (API 35/36).
```bash
cd mobile/android
./gradlew assembleDebug bundleRelease
```
- Debug APK: `mobile/android/app/build/outputs/apk/debug/app-debug.apk`
- Release AAB: `mobile/android/app/build/outputs/bundle/release/app-release.aab` (sign with your Google Play upload keystore before uploading to Play Console)

### 3. iOS (macOS + Xcode 15+ or GitHub Actions `.github/workflows/build-mobile.yml`)
```bash
cd mobile/ios/App
pod install
open App.xcworkspace
```
Select your Apple Developer Team under **Signing & Capabilities** (`com.hknovaxrproduction.lingying`), then choose **Product → Archive** to distribute to TestFlight / App Store Connect.
