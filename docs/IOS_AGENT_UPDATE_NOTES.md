# LingYing Cross-Platform Update Notes (iOS Agent Handoff)

> **Audience:** macOS / Xcode agent maintaining `mobile/ios/` for **LingYingDrama** (`com.hknovaxrproduction.lingying`).
> **Purpose:** Timestamped, version-by-version record of every **Website / Backend** and **Android App** update pushed to GitHub `main`, plus exact sync actions required to keep the iOS app in parity and App Store compliant.
> **Companion Log (iOS → Windows / Android):** [docs/ANDROID_AGENT_UPDATE_NOTES.md](./ANDROID_AGENT_UPDATE_NOTES.md)
> **Timezone:** Hong Kong Time (`UTC+8` / `+08:00`).

---

## Current Platform Sync Status (as of `2026-12-18 21:52 +08:00`)

| Platform | Current Version | Build / Deploy Ref | Last Updated (`+08:00`) | Status |
|---|---|---|---|---|
| **Website / API (`lingyingdrama.com`)** | `1.2.9` web bundle | Worker `38128323-f416-4013-bc35-33ec9d30d877` / `e7143b85-1260-44b4-b088-651cc662fa9b` | `2026-12-18 19:53:00 +08:00` | **Live in production** (Discover Home smart promotions avoiding finished series & switching in-progress hero CTA to `Continue watching` → `/series/:id`, `GET /api/series?unlocked=true`, My List unlocked series, fullscreen auto-fade episode controls) |
| **Android App (`mobile/android`)** | `1.2.9` (`versionCode 15`) | Play `alpha` + `internal` (`editId 10657869908011832399`) | `2026-12-18 19:55:43 +08:00` | **Up to date with `main` — Discover Home smart promotions + `Continue watching` → `/series/:id` + `LingYing - Watch Drama Freely` 5-locale listing; published to Closed Testing (`alpha`) & `internal`** |
| **iOS App (`mobile/ios`)** | `1.2.6` (`CURRENT_PROJECT_VERSION = 14`) | App Store Connect (`6847164600`) — Build `14` (`VALID`) attached to `1.2.6 Prepare for Submission` | `2026-12-18 21:52:00 +08:00` | **Build `14` (`1.2.6`) attached & `VALID`; all 60 App Store visual assets redesigned with ParthJadhav `Midnight Glow Pro` + official Apple bezels + peer short-drama craft (50/50 screenshots `COMPLETE` via ASC API + 10 pure-art Header/Search Results banners updated)** |

---

## Action Checklist for the iOS Agent (Catch Up `v1.2.3` → `v1.2.5`)

1. **Wire `AppleBilling` (StoreKit 2) into `/shop` (`src/pages/Shop.tsx`) — DONE:**
   - Exported `getAppleBilling()` / `AppleBillingBridge` from `src/native.ts` (shared by `MobilePass.tsx` and `Shop.tsx`).
   - Wired `Shop.tsx` Mobile Pass subscribe & restore buttons on `isIOSApp()` to `AppleBilling` (`AppleBillingPlugin.swift` → `/api/mobile-subscription/apple/verify`) with Apple auto-renewal disclosure & `/terms` / `/privacy` links (Guideline 3.1.2).
   - Replaced `<GooglePlayWalletPackages />` on `isIOSApp()` with a synced wallet balance notice until Apple consumable wallet IAPs are configured in App Store Connect.
   - Enforced **App Store Guideline 3.1.1**: hid external `openExternalUrl('https://lingyingdrama.com/studio')` CTAs on `isIOSApp()` in both `Shop.tsx` and `Catalog.tsx`; when a signed-in iOS user already owns Creator Pass, displays the synced Android Creator Pass icon (`/images/creator-pass-icon.png?v=2`) linking internally to `/studio`.
2. **Verify App-Open Auth Gate & Native Google OAuth on iOS (`82cb677`) — VERIFIED:**
   - Confirmed `mobile/ios/App/App/Info.plist` (`CFBundleURLSchemes = ["lingying"]`) and `AppDelegate.swift` (`ApplicationDelegateProxy.shared.application(app, open: url, options: options)`) match `server/google.ts` and `src/context.tsx` (`lingying://auth-callback`).
3. **Sync New Creator Pass Assets (`e560b0d`) — DONE:**
   - Rebuilt client bundle and ran `cap sync ios` so `public/images/creator-pass-icon.png` (`1024×1024`) and `public/images/creator-pass-banner.jpg` (`1344×756`) are bundled into `mobile/ios/App/App/public/images/`.
4. **Review `v1.2.5` Mobile UI Polish on iPhone Safe Areas (`08b8a36`) — DONE:**
   - Upgraded `.genre-bar` and `.continue-grid` in `src/native-app.css` to safe-area-aware edge insets (`max(14px, env(safe-area-inset-left/right))`), restored 44 pt HIG touch targets on genre pills and `.poster-save`, and added `@media (prefers-reduced-motion: reduce)`.
5. **Bump iOS Version & Build Number — DONE (archive/TestFlight pending in Xcode):**
   - Updated `mobile/ios/App/App.xcodeproj/project.pbxproj` to **`MARKETING_VERSION = 1.2.5`** and **`CURRENT_PROJECT_VERSION = 11`** (matching Android `1.2.5` / `versionCode 11`).
   - Remaining manual release step: confirm Auto-Renewable Subscription `lingying_mobile_monthly_88hkd` (HK$88/mo) is active/attached in App Store Connect, then Archive & upload to TestFlight from Xcode.

---

## Chronological Version & Timestamped Update Log

### `2026-12-18 21:52:00 +08:00` — ParthJadhav Studio Redesign of All 60 iOS Store Assets (50 Screenshots + 10 Pure-Art Headers/Search Results)
- **Targets:** iOS App Store Connect Listing (`6847164600`, Version `1.2.6`) + Store Assets (`marketing/store-listing/ios-2026-12-18/`, `ios-2026-12-18-ipad/`, `ios-2026-12-18-placements/`) + Global Skill (`~/.gemini/config/skills/ios-store-listing/`)
- **Summary:**
  - Integrated the [ParthJadhav/app-store-screenshots](https://github.com/ParthJadhav/app-store-screenshots) visual craft standard (official Apple iPhone 6.9" & iPad Pro 13" product bezels, `Midnight Glow Pro` directional studio beams, rim lighting, subtle 4.8% film grain, mixed-emphasis 2-line headlines, varied 5-slide framing, cross-screen floor seam, dark-glass accent callouts, feature-palette closer, and 220px thumbnail readability test) into `~/.gemini/config/skills/ios-store-listing/SKILL.md` and `references/parth-screenshot-craft.md`.
  - Benchmarked top-charting short-drama peers (**ReelShort**, **DramaBox**, **ShortMax**) and regenerated all **60 localized iOS assets** across `en-US`, `zh-Hant`, `zh-Hans`, `ja`, and `ko` from live signed-in Build `14` native iOS captures (`drama-language` localized per locale, authentic `9:41` status bar clearing Dynamic Island, zero web-only sidebar chrome, zero half-decoded posters, top-right App Icon branding, zero hardcoded marketing prices, and zero `"Original"` terms).
  - Upgraded all **10 Header (`3840×1646`) & Search Results (`3840×2560`)** creative banners with Midnight Glow studio lighting and 3D fanned drama key art (strictly zero device frames, zero UI chrome/pills, zero prices/free claims, opaque RGB).
  - Verified `0` errors / `0` warnings in `validate_ios_assets.py`, passed 220px thumbnail visual QA, and uploaded **50/50 screenshots (`COMPLETE`)** via App Store Connect REST API + replaced all 10 Header/Search Results placements on Version `1.2.6`.

### `2026-12-18 20:12:00 +08:00` — iOS Build `14` Attached & Apple-Policy Header/Screenshot Overhaul (`38128323-f416-4013-bc35-33ec9d30d877`)
- **Targets:** Website / API (`https://lingyingdrama.com`) + Shared UI (`src/components/SuggestedHero.tsx`, `src/pages/Catalog.tsx`, `server/app.ts`, `shared/config.ts`) + iOS App (`1.2.6`, Build `14` attached on App Store Connect `6847164600`) + Store Assets (`marketing/store-listing/ios-2026-12-18*`, `mobile/release/ios-store-listing.json`) + Global Skill (`~/.gemini/config/skills/ios-store-listing/`)
- **Cloudflare Worker Version ID:** `38128323-f416-4013-bc35-33ec9d30d877` (`wrangler deploy --keep-vars`)
- **Summary:**
  - **Discover Home Promotion Smart Watch-Status:** Merged with `v1.2.9` (`shared/home-promotions.ts` + `watch_status`) and hid `"Free to start. No sign-in needed."` on `isNativeApp()`.
  - **iOS Build `14` (`1.2.6 (14)`) Archived, Uploaded & Attached:** Synced `cap sync ios`, bumped `CURRENT_PROJECT_VERSION` to `14`, uploaded via Xcode 26.6 (`34386860-4f71-44bf-ac82-572387cdcf1d`, `VALID`), and attached Build `14` to Version `1.2.6 (Prepare for Submission)`.
  - **Apple Policy Overhaul for Header, Search Results & Screenshots:** Regenerated 10 pure-art **Header (`3840×1646`)** & **Search Results (`3840×2560`)** assets (zero device frames, zero UI pills/buttons, zero prices, zero `"Free"` claims, zero `"Original"` text) and 50 fresh signed-in Build `14` native-iOS screenshots (25 iPhone `1290×2796` + 25 iPad `2048×2732`, unclipped custom bottom nav, zero web-only features, zero hardcoded prices in marketing copy, 1-to-1 screen/headline parity), cleaned `promotionalText` & Chinese `keywords` in App Store Connect, and permanently codified all rules into `ios-store-listing/SKILL.md` and `validate_ios_assets.py`.

### `v1.2.9` (`versionCode 15`) — `2026-12-18 19:55:43 +08:00` · Smart Discover Home Promotions (Skip Finished Series & `Continue watching` → `/series/:id`)
- **Targets:** Website / API (`https://lingyingdrama.com`) + Android App (`1.2.9`, `versionCode 15`) + Shared Web/Mobile UI (`shared/home-promotions.ts`, `shared/config.ts`, `server/app.ts`, `src/components/SuggestedHero.tsx`, `src/pages/Catalog.tsx`, `src/pages/Watch.tsx`, `tests/home-promotions.test.ts`)
- **Cloudflare Worker Version ID:** `e7143b85-1260-44b4-b088-651cc662fa9b`
- **Google Play Edit ID:** `10657869908011832399` (`alpha` Closed Testing & `internal` tracks, `status=completed`, `versionCode 15`)
- **Summary:**
  - Updated `GET /api/history` (`server/app.ts`) to deduplicate per distinct series in SQL and return `watched_episodes`, `finished_episodes`, and `series_completed` (true when all episodes or the final episode have been finished), and ensured `Watch.tsx` flushes full episode duration on `ended`.
  - Added `shared/home-promotions.ts` and updated `Home` (`Catalog.tsx`) + `SuggestedHero.tsx` so Discover Home promotions avoid recommending series the user has already finished (with graceful fallback when all series are finished), hide finished series from the Home `Continue watching` strip, and show **`Continue watching`** (linking to `/series/:id`) instead of **`Watch now`** when promoting an already-started, unfinished series.
  - Added `tests/home-promotions.test.ts` (`35/35` tests + `tsc` passed), deployed live to Cloudflare, built/signed Android `v1.2.9` (`versionCode 15`), published to Google Play Closed Testing (`alpha`) & `internal`, and updated the central shared test-link Google Doc.

### `v1.2.8` (`versionCode 14`) — `2026-12-18 19:13:29 +08:00` · Android Sync of `4b302e5` / `39b518e` (My List Unlocked Series, Fullscreen Auto-Fade Controls & `LingYing - Watch Drama Freely` Play Store Listing)
- **Targets:** Android App (`1.2.8`, `versionCode 14`) + Google Play 5-Locale Store Listing (`en-US`, `zh-TW`, `zh-CN`, `ja-JP`, `ko-KR`)
- **Google Play Edit ID:** `16249876917913333513` (`alpha` Closed Testing & `internal` tracks, `status=completed`, `versionCode 14`)
- **Summary:**
  - Pulled `4b302e5` & `39b518e`, verified `33/33` unit tests (including `tests/library-unlocked.test.ts`), built and signed `lingying-1.2.8-signed.aab` & `.apk`.
  - Synced all 5 localized Play Store listings to **`LingYing - Watch Drama Freely`** (`靈映 - 自由看短劇`, `灵映 - 自由看短剧`, `LingYing - 自由にドラマ視聴`, `LingYing - 자유롭게 드라마 감상`) and published `versionCode 14` to Google Play Closed Testing (`alpha`) & `internal`.
  - Updated central shared test-link Google Doc to `LingYing - Watch Drama Freely (com.hknovaxrproduction.lingying) | v1.2.8 (versionCode 14) | Updated 2026-12-18`.

### `2026-12-18 18:56:00 +08:00` — Live Deploy (`e54ce80d-16e4-4e05-b50f-7bd075f53e3d`), My List Unlocked Series, Fullscreen Auto-Fade Episode Controls, App Rename & TestFlight Setup
- **Targets:** Website / API (`https://lingyingdrama.com`) + Shared Web/Mobile UI (`src/pages/Catalog.tsx`, `src/pages/Watch.tsx`, `src/components/BrandedVideo.tsx`, `src/branded-video.css`, `src/ui.tsx`, `src/i18n.tsx`, `src/series-card-access.css`) + iOS Capacitor Sync (`mobile/ios`) + App Store Connect (`6847164600`) + Store Metadata (`mobile/release/ios-store-listing.json`, `mobile/release/store-listing.json`, `mobile/release/app-content-declarations.md`)
- **Cloudflare Worker Version ID:** `e54ce80d-16e4-4e05-b50f-7bd075f53e3d` (`wrangler deploy --keep-vars`, verified `GET /api/health` 200 & `GET /api/series?unlocked=true` 401 `AUTH_REQUIRED`)
- **Summary:**
  - **My List Unlocked Series:** Added `GET /api/series?unlocked=true` and `unlocked_episodes` count (`server/app.ts`, `shared/config.ts`) for published series where the user has paid to unlock at least one episode (`purchases` / `test_purchases` with `price_micros > 0`, sorted most recently unlocked). Updated **My List** (`Catalog.tsx`) with an **Unlocked series** tab (`?tab=unlocked`) plus an inline **Unlocked series** section on the default My List tab, `{count} unlocked` badge on `SeriesCard` (`ui.tsx`, `series-card-access.css`), and 21-language translations (`i18n.tsx`). Tested in `tests/library-unlocked.test.ts` + 40/40 Cloudflare smoke checks.
  - **Fullscreen Episode Controls Auto-Fade & Tap-to-Reveal:** Updated `BrandedVideo` (`BrandedVideo.tsx`, `branded-video.css`, `Watch.tsx`) so fullscreen episode controls (`Previous`, episode label, `Speed`, `Next`) fade out (`opacity: 0`, `pointer-events: none`) after 2.5s of playback, stay visible while paused/locked/ended/selecting speed, and reveal on tap without accidentally triggering hidden controls. Verified in `tests/browser/watch-transitions.spec.ts` (13/13 passed).
  - **App Store Connect & Store Listing Correction:** Renamed app in App Store Connect **App Information** (`6847164600`), Version `1.2.6` Store Listing, `LingYing Mobile Pass` Subscription Group (`Custom App Name: LingYing`), and local release JSONs to **`LingYing - Watch Drama Freely`** (`灵映 - 自由看短剧`, `靈映 - 自由看短劇`, `LingYing - 自由にドラマ視聴`, `LingYing - 자유롭게 드라마 감상`) with zero `"Original"` / `"原創"` / `"原创"` wording.
  - **TestFlight & iOS Build 13 Upload:** Created `Internal Team` TestFlight group (automatic distribution enabled, Account Holder invited), ran `npx cap sync ios`, bumped `CURRENT_PROJECT_VERSION` to **`13`** (`MARKETING_VERSION = 1.2.6`), archived with Xcode 26.6, and uploaded **Build 13** to App Store Connect (`** EXPORT SUCCEEDED **` at `19:02:32 +08:00`) for automatic TestFlight distribution.

### `v1.2.7` (`versionCode 13`) — `2026-12-18 18:28:00 +08:00` · Android Sync of `18e53e9` / `7976ebb` / `7ec0cce`, Active `$20/$50/$99` Play Billing SKUs & Closed Testing Publish
- **Targets:** Android App (`1.2.7`, `versionCode 13`) + Website (`https://lingyingdrama.com`) + Google Play Store Listing (`marketing/store-listing/2026-12-18/`)
- **Cloudflare Worker Version ID:** `e258c875-1f00-4a65-ad01-cc30e761d875`
- **Google Play Edit ID:** `06419715255291021192` (`alpha` Closed Testing & `internal` tracks, `status=completed`, `versionCode 13`)
- **Summary:**
  - Pulled and synced `7976ebb` (`Catalog.tsx` JSX `Boolean(...)` fix), `18e53e9` (8 custom amethyst-and-gold bottom-nav icons, horizontal Mobile Pass icon, Shop Corner `Add Funding` CTA, unified `$20/$50/$99` mobile funding tiers), and `7ec0cce` (Mobile Pass admin all-free/paid filter & bulk add).
  - Created and activated Google Play one-time products `lingying_wallet_20usd` (`US$20 → US$18.00`) and `lingying_wallet_99usd` (`US$99 → US$89.10`) via `monetization.onetimeproducts` (`ACTIVE` alongside `lingying_wallet_50usd`).
  - Recreated & uploaded 30 live-capture 5-locale Google Play Store graphics (`editId 17334600231615276789`), built/signed `lingying-1.2.7-signed.aab` & `.apk`, published `versionCode 13` to Google Play **Closed Testing (`alpha`)** & `internal`, and updated the central shared test-link Google Doc.

### `2026-12-17 19:05:00 +08:00` — App Store Connect `v1.2.5` (Build `11`) Upload & 50 Fresh Screenshots
- **Targets:** iOS App (`1.2.5`, Build `11` on App Store Connect `6847164600`) + Shared UI (`src/pages/Catalog.tsx`) + iOS Listing (`mobile/release/ios-store-listing.json`, `marketing/store-listing/ios-2026-12-17/`)
- **Summary:** Fixed stray `"0"` JSX render in `Catalog.tsx` on iOS, updated `v1.2.5` Product Page metadata across 5 locales, generated and uploaded 50 fresh screenshots (5 iPhone + 5 iPad per locale with top-right App Icon), archived and uploaded `v1.2.5` (Build `11`) to App Store Connect, and updated the global `ios-store-listing` skill.

### `v1.2.6` (`versionCode 12`) — `2026-12-17 01:55:00 +08:00` · Android Sync of iOS Agent Updates + Mobile Toast Centering Fix
- **Targets:** Android App (`1.2.6`, `versionCode 12`) + Website (`https://lingyingdrama.com`) + Shared CSS
- **Cloudflare Worker Version ID:** `2dd5e943-eae8-44a7-bf92-868b00c0888a`
- **Google Play Edit ID:** `01859499174916987501` (`internal` & `alpha` tracks, `status=completed`)
- **Summary:**
  - Pulled and synced all iOS agent updates (`23738c6`, `e9a3bc4`, `faf6356`) into Android: new amethyst-and-gold Mobile Pass icon (`public/images/mobile-pass-icon.png`), native Sign in with Apple `mobile=1` deep-link handoff, `44px` accessible touch targets on genre chips & `.poster-save`, safe-area horizontal rail padding, and `@media (prefers-reduced-motion: reduce)`.
  - Fixed mobile `.toast-stack` horizontal offset in `src/native-app.css` (`left: 14px; right: 14px; transform: none;`) so transient welcome/status toasts sit cleanly centered below the sticky top bar.
  - Built, signed, and published Android `1.2.6` (`versionCode 12`) to Google Play `internal` and `alpha` tracks, and updated the central shared test-link Google Doc.

### `2026-12-17 01:51:00 +08:00` — Live Production Deploy (`f243ba2e-3897-44df-9ed0-8a1ce9029d75`) & Native Apple OAuth Handoff
- **Targets:** Website / API (`https://lingyingdrama.com`) + iOS App (`1.2.5`, build `11`) + Shared Mobile UI
- **Cloudflare Worker Version ID:** `f243ba2e-3897-44df-9ed0-8a1ce9029d75`
- **Summary:** Added `mobile=1` → `lingying://auth-callback` one-time exchange handoff to `server/apple.ts` and `src/pages/Account.tsx` (tested in `tests/apple-auth.test.ts`, 40/40 Cloudflare smoke checks passed), deployed live to `lingyingdrama.com`, and synced to iOS Simulator.

### `v1.2.5` (`build 11`) — `2026-12-17 01:17:00 +08:00` · Persistent iOS Login (`localStorage`)
- **Targets:** iOS App (`isIOSApp()` in `src/native.ts`; Android unchanged)
- **Summary:** Persist `lingying-native-session` in `localStorage` on iOS so iOS devices and Simulator remember login across restarts and rebuilds until explicit sign-out or session expiry.

### `v1.2.5` (`build 11`) — `2026-12-17 00:55:00 +08:00` · iOS Parity, StoreKit 2 Shop & New Mobile Pass Icon
- **Targets:** iOS App (`1.2.5`, `CURRENT_PROJECT_VERSION = 11`) + Shared Mobile UI (`src/native.ts`, `src/pages/Shop.tsx`, `src/pages/MobilePass.tsx`, `src/pages/Catalog.tsx`, `src/native-app.css`) + Shared Assets (`public/images/mobile-pass-icon.png`, `public/downloads/lingying-mobile-pass-icon.png`)
- **Summary:** Synced iOS app from `v1.2.3` (`build 9`) to `v1.2.5` (`build 11`) to match Android `v1.2.5` (`versionCode 11`) and live web `08b8a36`, plus added a bespoke phone-and-video Mobile Pass icon.
- **Key Changes:**
  - Created matching amethyst-and-gold Mobile Pass icon featuring smartphone + play button + video timeline (`public/images/mobile-pass-icon.png`, `public/downloads/lingying-mobile-pass-icon.png`) and wired it across the Home Mobile Pass banner (`Catalog.tsx`), Shop Corner (`Shop.tsx`), and Mobile Pass hero (`MobilePass.tsx`).
  - Exported typed `getAppleBilling()` bridge in `src/native.ts` and wired StoreKit 2 purchase/restore + Apple Guideline 3.1.2 auto-renewal disclosure into `src/pages/Shop.tsx` on `isIOSApp()`.
  - Hid Google Play wallet top-up packages and external `lingyingdrama.com/studio` links on `isIOSApp()` (`Shop.tsx`, `Catalog.tsx`) for App Store Guideline 3.1.1 compliance while displaying the synced Android Creator Pass icon (`/images/creator-pass-icon.png?v=2`) for active creators.
  - Restored 44 pt Apple HIG touch targets on mobile genre pills and `.poster-save`, added safe-area horizontal insets on horizontal rails, and added `prefers-reduced-motion: reduce` support (`src/native-app.css`).
  - Bumped `mobile/ios/App/App.xcodeproj/project.pbxproj` to `MARKETING_VERSION = 1.2.5` / `CURRENT_PROJECT_VERSION = 11`, ran `vite build` + `cap sync ios`, and verified live on iPhone 17 Pro Max Simulator.

### `2026-12-16 23:24:35 +08:00` — Live Website Production Deployment (`08b8a36`)
- **Targets:** Website & API (`https://lingyingdrama.com`)
- **Cloudflare Worker Version ID:** `09de16ab-a061-440f-8033-5d010c9c01a1` (`wrangler deploy --keep-vars`)
- **Changes Live:**
  - Verified all 40 Cloudflare local integration smoke checks (`npm run test:cloudflare`).
  - Deployed `08b8a36` (including Creator Pass banner above Home heading, new Creator Pass icon/banner artwork, downloadable icon at `https://lingyingdrama.com/downloads/lingying-creator-pass-icon.png`, and `v1.2.5` mobile web CSS updates).

### `v1.2.5` (`versionCode 11`) — `2026-12-16 00:42:42 +08:00` · Commit `08b8a36`
- **Targets:** Android App (`v1.2.5`, `code 11`) + Shared Mobile Web CSS
- **Summary:** `feat(android-ui): apply android-app-ui-design polish (M3 dock, bottom sheets, spotlight hero, v1.2.5)`
- **Key Changes:**
  - Upgraded mobile bottom navigation dock, modal/bottom-sheet styling, spotlight hero proportions, and mobile watch-page spacing in `src/native-app.css`, `src/home-hero.css`, and `src/watch-mobile.css`.
  - Bumped Android `mobile/android/app/build.gradle` to `versionName "1.2.5"` (`versionCode 11`) and updated `mobile/release/release-notes.json`.
- **iOS Impact:** Shared CSS changes automatically apply on `cap sync ios`; verify iPhone safe-area insets and bump iOS to `1.2.5` (`build 11`).

### Website & Shared UI Update — `2026-12-16 00:18:56 +08:00` · Commit `e560b0d`
- **Targets:** Website (`lingyingdrama.com`) + Shared Mobile UI (Android & iOS)
- **Summary:** `feat(ui): update Creator Pass icon across home promo, Shop corner & pass card`
- **Key Changes:**
  - Generated and committed bespoke Creator Pass artwork:
    - `public/images/creator-pass-icon.png` (`1024×1024` PNG)
    - `public/downloads/lingying-creator-pass-icon.png` (direct downloadable PNG copy)
    - `public/images/creator-pass-banner.jpg` (`1344×756` widescreen banner)
  - Moved the website Creator Pass promo banner above `.home-heading` in `src/pages/Catalog.tsx` with the new icon, banner artwork, obsidian readability scrim, and localized CTA (`src/native-app.css`).
  - Updated `DramioPassIcon` (`src/components/DramioPass.tsx`, `src/pass.css`) and `src/pages/Shop.tsx` to use `/images/creator-pass-icon.png`.
- **iOS Impact:** Bundled automatically on `npm run build && npx cap sync ios`; audit external web link in `Shop.tsx` / `Catalog.tsx` for Apple Guideline 3.1.1 compliance.

### `v1.2.4` (`versionCode 10`) — `2026-12-15 00:01:04 +08:00` (merged `00:04:47 +08:00`) · Commits `82cb677`, `9a7f710`
- **Targets:** Website / Backend + Android App (`v1.2.4`, `code 10`)
- **Summary:** `feat(mobile): app-open auth, fixed Google OAuth, Shop corner, 10% fee Play wallet top-ups & hero/scroll polish (v1.2.4)`
- **Key Changes:**
  - **App-open Auth Gate & Native Google OAuth (`src/Layout.tsx`, `src/context.tsx`, `src/native.ts`, `server/google.ts`, `server/auth.ts`):** Added dedicated native auth flow and fixed Google OAuth return to native app via deep link.
  - **Shop Corner (`/shop`):** Added `src/pages/Shop.tsx` and `src/components/GooglePlayWalletPackages.tsx` combining wallet balance, Mobile Pass management, and Google Play consumable wallet top-up packages (with 10% Play fee disclosure) + server verification in `server/mobile-subscription.ts` and `shared/mobile-subscription.ts`.
  - **Android Billing (`PlayBillingPlugin.java`):** Added consumable one-time in-app product query/purchase/consume methods alongside subscriptions.
  - **Mobile UX Polish:** Improved Home hero aspect ratio, cover artwork containment, and vertical/horizontal touch scrolling (`src/native-app.css`, `src/home-hero.css`, `src/cover-artwork.css`).
  - Bumped Android to `versionName "1.2.4"` (`versionCode 10`).
  - Merged with iOS StoreKit 2 commit `7e04c83` in `9a7f710`.
- **iOS Impact (IMPORTANT):** `Shop.tsx` currently references `getPlayBilling()` and `<GooglePlayWalletPackages />` only — iOS agent must add `isIOSApp()` branches to use `AppleBilling` (StoreKit 2) and handle/hide Play-only wallet packages and external Studio links.

### `v1.2.3` (`build 9`) — `2026-12-14 22:37:22 +08:00` · Commit `7e04c83`
- **Targets:** iOS App (`1.2.3`, `CURRENT_PROJECT_VERSION = 9`) + Backend Apple Verification
- **Summary:** `feat(ios): add StoreKit 2 Mobile Pass, Apple JWS verification, localized iOS app & v1.2.3 App Store listing`
- **Key Changes:**
  - Added `mobile/ios/App/App/AppleBillingPlugin.swift`, `BridgeViewController.swift`, server-side Apple JWS verification, localized iOS app metadata, and 5-locale App Store screenshots.
- **Note:** This was the last commit that directly updated `mobile/ios/`.

### `v1.2.3` (`versionCode 9`) — `2026-12-14 22:08:08 +08:00` · Commit `9e6b8ab`
- **Targets:** Website / Backend + Android App (`v1.2.3`, `code 9`)
- **Summary:** `fix(billing): server-side Play v2 verification, RTDN, Stripe webhooks & v1.2.3 store listing`
- **Key Changes:**
  - Replaced unverified Google Play token check with real server-side Google Play Developer API (`purchases.subscriptionsv2.get`) verification and Google Play RTDN webhook handling.
  - Hardened `PlayBillingPlugin.java` acknowledgement checks.
  - Fixed Stripe subscription webhook events (`customer.subscription.updated`, `customer.subscription.deleted`, `invoice.paid`) and `reconcile` `livemode`/period-end checks.
  - Updated 5-language Play Store listing copy to accurately disclose optional Mobile Pass subscription.

### `v1.1.1` → `v1.2.1` (`versionCode 7`) — `2026-12-13 20:00` to `2026-12-14 21:28:00 +08:00` · Commit `7976303`
- **Targets:** Website / Backend + Android App (`v1.1.1`–`v1.2.1`)
- **Summary:** `Add email verification enforcement, native mobile UI, thumbnail fix, HK$88/mo Mobile Pass, and Google Play release assets`
- **Key Changes:**
  - Added `REQUIRE_EMAIL_VERIFICATION_FOR_LOGIN=true` enforcement (`wrangler.jsonc`, `server/email-auth.ts`, `src/pages/Account.tsx`).
  - Added `HK$88/month` Mobile Pass (`lingying_mobile_monthly_88hkd`, 20+ curated series) across `shared/mobile-subscription.ts`, `server/mobile-subscription.ts`, `src/pages/MobilePass.tsx`, and `src/components/MobileSubscriptionAdmin.tsx`.
  - Added `PlayBillingPlugin.java` (Google Play Billing v8), localized Android app names (`LingYingDrama`, `靈映`, `灵映`), Android hardware back-button handling (`src/Layout.tsx`), native poster `apiUrl()` fix (`src/pages/Watch.tsx`), and Play Console compliance assets (`mobile/release/`).

### `v1.1.0` (`versionCode 1`) — `2026-12-13 16:16:14 +08:00` · Commit `4344048`
- **Targets:** Website / Backend + Initial Android & iOS Capacitor 7 Apps
- **Summary:** `Apply Founder remediation fixes, enable payouts, and add synced Android & iOS Capacitor apps`
- **Key Changes:**
  - Applied Founder audit remediations (`LingYing Official` creator display name, `FUNDING_REWARDS_ENABLED=false`, `PAYOUTS_ENABLED=true`, admin liability export).
  - Added native Capacitor 7 Bearer-token session sync + short-lived `media_tickets` video streaming auth (`shared/native-sync-schema.ts`, `server/auth.ts`, `server/origins.ts`, `src/native.ts`).
  - Scaffolded `mobile/android/` and `mobile/ios/` (`com.hknovaxrproduction.lingying`) synced with `https://lingyingdrama.com`.

### Website Pre-Mobile Release — `2026-12-12 17:18:36 +08:00` · Commit `65b9339`
- **Targets:** Website / Backend
- **Summary:** `Add viewer playback UX, reporting, split Admin console, member search, and CSV exports`
- **Key Changes:**
  - Added automatic resume playback, playback speed controls (`0.75×–2×`), Up Next cards, series & comment reporting (`server/content-reports.ts`, `src/components/ReportModal.tsx`), split Admin bundle, member search/pagination, and CSV financial/moderation exports.

---

## Maintenance Rule for All Agents

Whenever pushing website, backend, or Android app updates to GitHub `main`:
1. Append a new timestamped entry (`YYYY-MM-DD HH:MM:SS +08:00`) at the top of the **Chronological Version & Timestamped Update Log** above with commit hash, version/build numbers, affected platforms, and exact changes.
2. Update the **Current Platform Sync Status** table and **Action Checklist for the iOS Agent** so the macOS/iOS agent knows immediately what needs to be synced into `mobile/ios/`.
