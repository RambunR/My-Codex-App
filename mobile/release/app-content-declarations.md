# LingYing Drama — Google Play Closed Testing Compliance Pack

**Package Name:** `com.hknovaxrproduction.lingying`  
**App Name:** `LingYing Drama`  
**Version:** `1.1.0` (`versionCode: 1`)  
**Developer:** HK NovaXR Production  
**Website:** `https://lingyingdrama.com`  
**Support Email:** `contactus@hknovaxrproduction.com`  
**Privacy Policy URL:** `https://lingyingdrama.com/privacy`  
**Account Deletion URL:** `https://lingyingdrama.com/account`

---

## 1. Create App (One-Time Play Console Setup)
- **App name:** `LingYing Drama`
- **Default language:** `English (United States)` (`en-US`)
- **App or game:** `App`
- **Free or paid:** `Free`
- **Declarations:** Accept Developer Program Policies & US export laws.

## 2. Store Settings
- **App category:** `Entertainment`
- **Tags:** `Streaming`, `Video players`, `Entertainment`
- **Contact email:** `contactus@hknovaxrproduction.com`
- **Website:** `https://lingyingdrama.com`
- **Store listing locales configured (5):** `en-US`, `zh-TW`, `zh-CN`, `ja-JP`, `ko-KR` (via `store-listing.json` + 30 translated graphics + 512×512 icon via `play_publish.py`).

## 3. App Content Declarations (Required for Closed Testing)

| Declaration | Answer | Exact Details / Notes |
|---|---|---|
| **Privacy policy** | `https://lingyingdrama.com/privacy` | Live HTTPS URL covering account, playback, wallet, comments, and deletion rights. |
| **App access** | Restricted parts require sign-in (free episodes are public) | Provide a dedicated Google Play reviewer demo account email + password in Play Console **App access** instructions (e.g., an active LingYing test account with sample wallet balance so reviewers can verify login sync, unlocked episodes, comments, and reporting). Free opening episodes can also be tested without login. |
| **Ads** | `No, my app does not contain ads` | No third-party ad SDKs or ad networks are integrated. |
| **Content ratings (IARC)** | Category: **Streaming / Entertainment** (General / Teen / 16+) | Email: `contactus@hknovaxrproduction.com`. Declare: Mild dramatic themes/violence or romance as applicable to drama catalog (No graphic sexual content, No real-money gambling); **User interaction / UGC:** `Yes` (episode comments with in-app reporting & admin moderation); **Digital purchases:** `Yes` (one-time episode/season unlocks); **Shares location:** `No`. |
| **Target audience and content** | Target age groups: `16–17`, `18 and over` | Not designed for children under 13; does not appeal to children. |
| **News apps** | `No` | Entertainment short-drama platform, not a news aggregator. |
| **COVID-19 contact tracing / status** | `My app is not a publicly available COVID-19 contact tracing or status app` | N/A |
| **Data safety** | Import `mobile/release/data-safety.csv` (or uploaded via `applications.dataSafety` API) | Collects Name, Email, User IDs, Purchase history, App interactions, User-generated content (comments/reports). Encrypted in transit (HTTPS/TLS). Account/data deletion supported via `https://lingyingdrama.com/account`. Not shared with third-party advertisers. |
| **Advertising ID** | `No` | App does not use Android `AD_ID`. |
| **Government apps** | `No` | Private company (HK NovaXR Production). |
| **Financial features** | `My app doesn't provide any financial features` (digital entertainment content purchases only) | Does not provide banking, loans, crypto, or money transfer services. Note: Verify Google Play Payments Policy compliance for in-app digital unlocks on Android before Production launch (Google Play Billing vs reader/web-synced access). |
| **Health** | `My app does not have any health features` | N/A |
| **AI-generated content / Generative AI** | `Yes` (contains AI-generated & AI-assisted drama media; no open-ended user AI prompt generator inside the viewer app) | Includes in-app reporting on every series and comment (`POST /api/reports`) plus admin moderation dashboard. |

## 4. Closed Testing Track Checklist (`alpha`)
1. **Countries / regions:** Select all available countries/regions (or target regions: US, TW, HK, JP, KR, SG, etc.).
2. **Testers:** Create an email list or Google Group with **at least 12 opted-in testers** (required for personal Play accounts to qualify for Production after 14 continuous days of opt-in).
3. **Release:** Signed `lingying-1.1.0-signed.aab` uploaded to Closed Testing (`alpha`) with localized release notes in `en-US`, `zh-TW`, `zh-CN`, `ja-JP`, `ko-KR`.
4. **Publishing overview:** Send changes for review once all App Content badges show green checkmarks.
