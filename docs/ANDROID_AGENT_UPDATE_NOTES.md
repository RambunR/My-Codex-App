# LingYing Cross-Platform Update Notes (Windows / Android Agent Handoff)

> **Audience:** Windows / Android & Website agent maintaining `mobile/android/` and `lingyingdrama.com` for **LingYingDrama** (`com.hknovaxrproduction.lingying`).
> **Purpose:** Timestamped, version-by-version record of every **iOS App (`mobile/ios/`)** and **Shared Mobile UI / Asset** update pushed by the macOS / Xcode agent to GitHub `main`, plus exact sync actions for Android and the live website.
> **Companion Log:** [docs/IOS_AGENT_UPDATE_NOTES.md](./IOS_AGENT_UPDATE_NOTES.md)
> **Timezone:** Hong Kong Time (`UTC+8` / `+08:00`).

---

## Current Platform Sync Status (as of `2026-12-18 20:12 +08:00`)

| Platform | Current Version | Last Updated (`+08:00`) | Status |
|---|---|---|---|
| **iOS App (`mobile/ios`)** | `1.2.6` (`CURRENT_PROJECT_VERSION = 14`) | `2026-12-18 20:12:00 +08:00` | **Build `14` (`1.2.6`, `VALID`) attached to `1.2.6 Prepare for Submission` on App Store Connect (`6847164600`) with Discover promotion watch-status logic, My List unlocked series, fullscreen auto-fade controls, 50 fresh native-iOS screenshots & 10 pure-art Header/Search Results banners** |
| **Android App (`mobile/android`)** | `1.2.7` (`versionCode 13`) | `2026-12-18 18:39:00 +08:00` | **Published `v1.2.7` to Closed Testing (`alpha`) & `internal`; next sync should pull Discover promotion watch-status logic, My List unlocked series, fullscreen auto-fade episode controls, and updated `LingYing - Watch Drama Freely` `store-listing.json`** |
| **Website / API (`lingyingdrama.com`)** | `1.2.7+` web bundle (`38128323-f416-4013-bc35-33ec9d30d877`) | `2026-12-18 19:51:28 +08:00` | **Live in production on Cloudflare Workers (Discover promotion watch-status skip-finished + Continue watching, `GET /api/series?unlocked=true`, My List unlocked series, fullscreen auto-fade episode controls)** |

---

## Action Checklist for the Windows / Android Agent

All `2026-12-17` and `2026-12-18` iOS & shared mobile UI updates (`23738c6`, `e9a3bc4`, `faf6356`, `7976ebb`, `18e53e9`, `7ec0cce`) are now merged, synced into `mobile/android/`, tested, built as **`1.2.7` (`versionCode 13`)**, paired with live `ACTIVE` Google Play `$20/$50/$99` wallet funding SKUs (`lingying_wallet_20usd`, `lingying_wallet_50usd`, `lingying_wallet_99usd`), and published to Google Play **Closed Testing (`alpha`)** and **`internal`**.

1. **Sync New Mobile Pass Icon Assets into Android (`mobile/android/`):**
   - Run `npm run build` and `cd mobile && npx cap sync android` so the new amethyst-and-gold smartphone + video play icon is bundled into `mobile/android/app/src/main/assets/public/images/mobile-pass-icon.png`:
     - `public/images/mobile-pass-icon.png` (`1024×1024` optimized PNG, ~389 KB)
     - `public/downloads/lingying-mobile-pass-icon.png` (`1024×1024` full-resolution PNG for Play Console / App Store Connect / downloads)
2. **Verify Shared Mobile UI Updates on Android:**
   - **Home Mobile Pass banner** (`src/pages/Catalog.tsx`), **Shop Corner Mobile Pass card** (`src/pages/Shop.tsx`), and **Mobile Pass hero** (`src/pages/MobilePass.tsx`) now display `/images/mobile-pass-icon.png`.
   - **Android billing & Creator Pass flows remain untouched:** All `isIOSApp()` guards (`AppleBilling`, hidden `<GooglePlayWalletPackages />`, hidden external `lingyingdrama.com/studio` links) only affect iOS. Android keeps `getPlayBilling()`, `<GooglePlayWalletPackages />`, and the Android Creator Pass banners unchanged.
   - **Touch targets & safe areas (`src/native-app.css`):** `.genre-bar > button, a` and `.poster-save` are now `44px` minimum height/size (meeting both Material 3 / Apple HIG accessibility guidelines and `AGENTS.md`), horizontal rails use `env(safe-area-inset-left/right)` padding, and `:active` scale transforms respect `@media (prefers-reduced-motion: reduce)`.
3. **Production Website Already Deployed (Cloudflare Workers):**
   - Deployed `f243ba2e-3897-44df-9ed0-8a1ce9029d75` on `2026-12-17 01:50:59 +08:00` (`wrangler deploy --keep-vars`) — `https://lingyingdrama.com/downloads/lingying-mobile-pass-icon.png`, `/images/mobile-pass-icon.png`, and `GET /api/auth/apple/start?mobile=1` → `lingying://auth-callback` are live.
4. **Native Sign in with Apple Handoff (`mobile=1` → `lingying://auth-callback`):**
   - Implemented in `server/apple.ts`, `server/google.ts`, and `src/pages/Account.tsx` (tested in `tests/apple-auth.test.ts` and verified across all 40 Cloudflare smoke checks). Both Google and Apple OAuth now return one-time exchange codes to the native app and close the external browser automatically.

---

## Chronological iOS & Shared UI Update Log

### `2026-12-18 20:12:00 +08:00` — Discover Promotion Watch-Status Logic & iOS Build `14` Release Prep (`38128323-f416-4013-bc35-33ec9d30d877`)
- **Targets:** Website / API (`https://lingyingdrama.com`) + Shared UI (`src/components/SuggestedHero.tsx`, `src/pages/Catalog.tsx`, `server/app.ts`, `shared/config.ts`) + iOS App (`1.2.6`, Build `14` attached on App Store Connect `6847164600`)
- **Cloudflare Worker Version ID:** `38128323-f416-4013-bc35-33ec9d30d877` (`wrangler deploy --keep-vars`)
- **Key Changes:**
  - Added `watch_status` (`unwatched` / `in_progress` / `finished`) in `server/app.ts` + `shared/config.ts`; Discover hero & promotional shelves now avoid promoting series the user already finished watching, and started-but-unfinished hero promotions switch `"Watch now"` → **`Continue watching`** linking directly to `/series/:id`.
  - Hid `"Free to start. No sign-in needed."` in `SuggestedHero.tsx` when `isNativeApp()` is true.
  - Uploaded & attached iOS **Build `14`** (`1.2.6 (14)`) with 50 fresh Apple-policy-compliant iPhone/iPad screenshots and 10 pure-art Header/Search Results banners (`marketing/store-listing/ios-2026-12-18*`).

### `2026-12-18 18:56:00 +08:00` — Live Deploy (`e54ce80d-16e4-4e05-b50f-7bd075f53e3d`), My List Unlocked Series, Fullscreen Auto-Fade Episode Controls & App Rename (`LingYing - Watch Drama Freely`)
- **Targets:** Website / API (`https://lingyingdrama.com`) + Shared Web/Mobile UI (`src/pages/Catalog.tsx`, `src/pages/Watch.tsx`, `src/components/BrandedVideo.tsx`, `src/branded-video.css`, `src/ui.tsx`, `src/i18n.tsx`, `src/series-card-access.css`) + iOS Capacitor Sync (`mobile/ios`) + Store Metadata (`mobile/release/store-listing.json`, `mobile/release/ios-store-listing.json`, `mobile/release/app-content-declarations.md`)
- **Cloudflare Worker Version ID:** `e54ce80d-16e4-4e05-b50f-7bd075f53e3d` (`wrangler deploy --keep-vars`)
- **Key Changes:**
  - **My List Unlocked Series:** Added `GET /api/series?unlocked=true` and `unlocked_episodes` count (`server/app.ts`, `shared/config.ts`) plus an **Unlocked series** tab and inline section in **My List** (`Catalog.tsx`) and `{count} unlocked` card badge (`ui.tsx`, 21 locales in `i18n.tsx`).
  - **Fullscreen Auto-Fade Episode Controls:** `BrandedVideo` (`BrandedVideo.tsx`, `branded-video.css`, `Watch.tsx`) fades out fullscreen episode controls (`Previous`, episode label, `Speed`, `Next`) after 2.5s of active playback and reveals them cleanly on tap (staying visible while paused, locked, ended, or selecting speed).
  - **App Name & Store Listing Sync:** Updated both `ios-store-listing.json` (live on App Store Connect `6847164600`) and `store-listing.json` (ready for next Google Play Console sync) to **`LingYing - Watch Drama Freely`** across all 5 locales with all `"Original"` / `"原創"` / `"原创"` wording removed.

### `2026-12-17 19:05:00 +08:00` — App Store Connect `v1.2.5` (Build `11`) Upload, 50 Fresh Screenshots & JSX Fix
- **Targets:** iOS App (`1.2.5`, Build `11` on App Store Connect `6847164600`) + Shared UI (`src/pages/Catalog.tsx`) + iOS Listing (`mobile/release/ios-store-listing.json`, `marketing/store-listing/ios-2026-12-17/`)
- **Key Changes:**
  - Fixed a numeric `0` JSX render bug in `src/pages/Catalog.tsx` (`Boolean(user?.dramio_pass?.active || user?.publisher_active)`) that printed a stray `"0"` above the Home Mobile Pass banner on iOS for non-creators.
  - Updated `mobile/release/ios-store-listing.json` for `v1.2.5` (Build `11`) across all 5 locales (`en-US`, `zh-Hant`, `zh-Hans`, `ja`, `ko`) with ASO-optimized search headers, Guideline 3.1.2 disclosures, and accurate `v1.2.5` review instructions.
  - Generated and uploaded 50 fresh opaque RGB screenshots (5 iPhone `1290×2796` + 5 iPad `2048×2732` across 5 locales) featuring live `v1.2.5` UI captures, real drama covers, the new Mobile Pass phone+video icon, and the official LingYing App Icon anchored at the top-right corner of every slide.
  - Archived and uploaded `v1.2.5` (Build `11`) to App Store Connect (`6847164600`) and updated the global `ios-store-listing` skill.

### `2026-12-17 01:51:00 +08:00` — Live Production Deploy (`f243ba2e-3897-44df-9ed0-8a1ce9029d75`) & Native Apple OAuth Handoff
- **Targets:** Website / API (`https://lingyingdrama.com`) + iOS App (`1.2.5`, build `11`) + Shared Mobile UI
- **Cloudflare Worker Version ID:** `f243ba2e-3897-44df-9ed0-8a1ce9029d75` (`wrangler deploy --keep-vars`)
- **Key Changes:**
  - Wired `mobile=1` → one-time `mobile_oauth_codes` → `lingying://auth-callback` handoff (both success and error paths) into `server/apple.ts` (reusing `sendMobileAppHandoff` exported from `server/google.ts`) and updated `appleUrl` in `src/pages/Account.tsx` so Sign in with Apple closes `SFSafariViewController` / Custom Tab and signs directly into the native app instead of leaving the user on the website.
  - Added mobile Apple OAuth unit test coverage in `tests/apple-auth.test.ts` (14/14 Apple + Mobile billing tests passed) and verified all 40 Cloudflare local integration smoke checks (`npm run test:cloudflare`).
  - Deployed to Cloudflare production (also publishing `/images/mobile-pass-icon.png` and `/downloads/lingying-mobile-pass-icon.png`), synced iOS (`cap sync ios`), and relaunched on iPhone 17 Pro Max Simulator.

### `v1.2.5` (`build 11`) — `2026-12-17 01:17:00 +08:00` · Persistent iOS Login (`localStorage`)
- **Targets:** iOS App (`isIOSApp()` in `src/native.ts`; Android `sessionStorage` behavior unchanged)
- **Key Changes:**
  - Updated `getNativeToken()` / `setNativeToken()` in `src/native.ts` to persist `lingying-native-session` in `localStorage` on `isIOSApp()` so iOS devices and iPhone Simulator stay signed in across cold launches and Xcode rebuilds until explicit sign-out (`clearNativeToken()`) or server expiry (`/api/auth/me` returning `user: null`).
  - Left non-iOS native (Android) strictly on `sessionStorage` so Android `v1.2.4` app-open auth behavior is unaffected unless opted in later.
  - Rebuilt client (`vite build`), synced iOS (`cap sync ios`), rebuilt `App.app`, and relaunched on iPhone 17 Pro Max Simulator.

### `v1.2.5` (`build 11`) — `2026-12-17 00:56:00 +08:00` · iOS Parity, StoreKit 2 Shop, Guideline 3.1.1/3.1.2 & New Mobile Pass Icon
- **Targets:** iOS App (`1.2.5`, `CURRENT_PROJECT_VERSION = 11`) + Shared Mobile UI + Shared Brand Icon Assets
- **Key Changes:**
  - **New Mobile Pass Icon (`public/images/mobile-pass-icon.png`, `public/downloads/lingying-mobile-pass-icon.png`):**
    - Created a bespoke 1024×1024 amethyst-and-gold icon matching `creator-pass-icon.png`, featuring a champagne-gold smartphone frame, faceted violet crystal screen, centered Play button, and golden video timeline bar.
    - Wired into Home Mobile Pass banner (`src/pages/Catalog.tsx`), Shop Corner Mobile Pass card (`src/pages/Shop.tsx`), and Mobile Pass hero (`src/pages/MobilePass.tsx`) with matching styling in `src/native-app.css`.
  - **StoreKit 2 in `/shop` (`src/native.ts`, `src/pages/Shop.tsx`, `src/pages/MobilePass.tsx`):**
    - Exported typed `AppleBillingPurchase`, `AppleBillingBridge`, and `getAppleBilling()` from `src/native.ts` (reused by both `MobilePass.tsx` and `Shop.tsx`).
    - Wired `Shop.tsx` Mobile Pass subscribe and restore actions on `isIOSApp()` to `AppleBilling` (`AppleBillingPlugin.swift` → `POST /api/mobile-subscription/apple/verify`) with App Store Guideline 3.1.2 auto-renewal disclosure and `/terms` · `/privacy` links.
    - Replaced `<GooglePlayWalletPackages />` on `isIOSApp()` with a synced wallet balance notice until Apple consumable wallet IAPs are configured in App Store Connect.
  - **App Store Guideline 3.1.1 Compliance (`src/pages/Shop.tsx`, `src/pages/Catalog.tsx`):**
    - Guarded external web payment CTAs (`openExternalUrl('https://lingyingdrama.com/studio')`) with `!isIOSApp()`.
    - Active creators on iOS still see the synced Android Creator Pass icon (`/images/creator-pass-icon.png?v=2`) linking internally to `/studio`.
  - **iOS HIG & Safe-Area Polish (`src/native-app.css`):**
    - Upgraded `.genre-bar` and `.continue-grid` to safe-area-aware horizontal padding (`max(14px, env(safe-area-inset-left/right))`).
    - Restored `44px` minimum touch targets on genre filter chips and `.poster-save` (matching Apple HIG & `AGENTS.md`).
    - Added `@media (prefers-reduced-motion: reduce)` support for `:active` press animations.
  - **iOS Version & Sync (`mobile/ios/App/App.xcodeproj/project.pbxproj`):**
    - Bumped `MARKETING_VERSION` `1.2.3` → **`1.2.5`** and `CURRENT_PROJECT_VERSION` `9` → **`11`** (matching Android `1.2.5` / `versionCode 11`).
    - Verified `Info.plist` (`lingying` URL scheme) and `AppDelegate.swift` (`ApplicationDelegateProxy` forwarding) for native OAuth callback.
    - Ran `npm run typecheck`, `npx tsx --test tests/mobile-subscription.test.ts` (3/3 passed), `npx vite build`, `cd mobile && npm run sync:ios`, and built & verified live on iPhone 17 Pro Max Simulator.

---

## Maintenance Rule for All Agents

Whenever pushing iOS or shared mobile UI updates to GitHub `main`:
1. Append a new timestamped entry (`YYYY-MM-DD HH:MM:SS +08:00`) at the top of the **Chronological iOS & Shared UI Update Log** above and update the **Current Platform Sync Status** table + **Action Checklist for the Windows / Android Agent**.
2. Keep [docs/IOS_AGENT_UPDATE_NOTES.md](./IOS_AGENT_UPDATE_NOTES.md) updated in lockstep so both macOS and Windows agents always share one synchronized view of `main`.
