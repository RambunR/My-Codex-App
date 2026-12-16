# LingYing Cross-Platform Update Notes (Windows / Android Agent Handoff)

> **Audience:** Windows / Android & Website agent maintaining `mobile/android/` and `lingyingdrama.com` for **LingYingDrama** (`com.hknovaxrproduction.lingying`).
> **Purpose:** Timestamped, version-by-version record of every **iOS App (`mobile/ios/`)** and **Shared Mobile UI / Asset** update pushed by the macOS / Xcode agent to GitHub `main`, plus exact sync actions for Android and the live website.
> **Companion Log:** [docs/IOS_AGENT_UPDATE_NOTES.md](./IOS_AGENT_UPDATE_NOTES.md)
> **Timezone:** Hong Kong Time (`UTC+8` / `+08:00`).

---

## Current Platform Sync Status (as of `2026-12-17 01:17 +08:00`)

| Platform | Current Version | Last Updated (`+08:00`) | Status |
|---|---|---|---|
| **iOS App (`mobile/ios`)** | `1.2.5` (`CURRENT_PROJECT_VERSION = 11`) | `2026-12-17 01:17:00 +08:00` | Up to date with `main` (persistent iOS login enabled; built & verified on iPhone 17 Pro Max Simulator) |
| **Android App (`mobile/android`)** | `1.2.5` (`versionCode 11`) | `2026-12-16 00:42:42 +08:00` | **Needs `git pull` + `npm run build` + `npx cap sync android` for new Mobile Pass icon & shared UI updates** |
| **Website / API (`lingyingdrama.com`)** | `1.2.5` web bundle (`08b8a36`) | `2026-12-16 23:24:35 +08:00` | **Optional deploy** to publish `/images/mobile-pass-icon.png` & `/downloads/lingying-mobile-pass-icon.png` + shared Shop/CSS polish |

---

## Action Checklist for the Windows / Android Agent

After running `git pull origin main`:

1. **Sync New Mobile Pass Icon Assets into Android (`mobile/android/`):**
   - Run `npm run build` and `cd mobile && npx cap sync android` so the new amethyst-and-gold smartphone + video play icon is bundled into `mobile/android/app/src/main/assets/public/images/mobile-pass-icon.png`:
     - `public/images/mobile-pass-icon.png` (`1024×1024` optimized PNG, ~389 KB)
     - `public/downloads/lingying-mobile-pass-icon.png` (`1024×1024` full-resolution PNG for Play Console / App Store Connect / downloads)
2. **Verify Shared Mobile UI Updates on Android:**
   - **Home Mobile Pass banner** (`src/pages/Catalog.tsx`), **Shop Corner Mobile Pass card** (`src/pages/Shop.tsx`), and **Mobile Pass hero** (`src/pages/MobilePass.tsx`) now display `/images/mobile-pass-icon.png`.
   - **Android billing & Creator Pass flows remain untouched:** All `isIOSApp()` guards (`AppleBilling`, hidden `<GooglePlayWalletPackages />`, hidden external `lingyingdrama.com/studio` links) only affect iOS. Android keeps `getPlayBilling()`, `<GooglePlayWalletPackages />`, and the Android Creator Pass banners unchanged.
   - **Touch targets & safe areas (`src/native-app.css`):** `.genre-bar > button, a` and `.poster-save` are now `44px` minimum height/size (meeting both Material 3 / Apple HIG accessibility guidelines and `AGENTS.md`), horizontal rails use `env(safe-area-inset-left/right)` padding, and `:active` scale transforms respect `@media (prefers-reduced-motion: reduce)`.
3. **Optional Website Redeploy (Cloudflare Workers):**
   - Run `npm run deploy:cloudflare` when ready to make `https://lingyingdrama.com/downloads/lingying-mobile-pass-icon.png` and the updated `/shop` + `/mobile-pass` icon live on production.
4. **Follow-up Shared Auth Item (Sign in with Apple on Native):**
   - Verified `lingying://auth-callback` works cleanly for Google OAuth (`server/google.ts` + `src/context.tsx` + `Info.plist` + `AppDelegate.swift`).
   - Note: `server/apple.ts` does not yet have the `mobile=1` → `lingying://auth-callback` handoff like `server/google.ts` (even though `Continue with Apple` is shown on the native sign-in screen). Coordinate before adding native Apple OAuth deep-link exchange.

---

## Chronological iOS & Shared UI Update Log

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
