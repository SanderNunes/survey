# SharePoint setup guide (manual): Luanda surveys

Site: `https://africellcloud.sharepoint.com/sites/KnowledgeBase` (the same site the app already uses).
Who: a **site owner / SharePoint admin**. The app never creates these lists itself.
Time: about 1 hour. Nothing here touches the existing pre-launch lists.

> Production site: create only the **new** `Luanda_*` lists below. Do not edit or reuse any existing list. The photo library from the first version of this guide is **not needed**; if you already created `Luanda_Retail_Photos`, leave it unused or delete it. Keep the Luanda feature flags **off** in released builds until the release gates are passed (see section 7).

## 0. Rules that avoid the usual mistakes
1. **Type column names exactly as written, no spaces.** SharePoint fixes the internal name when the column is first created. If a name is wrong, delete the column and recreate it; renaming does not change the internal name and the app will fail with "column does not exist".
2. Create each list as **Blank list**, name it exactly as shown (case matters).
3. Create columns from *List settings, Create column*. Use the type in the table. Only the settings listed are non-default.
4. **Number** columns: leave *Number of decimal places* on **Automatic** (GPS needs decimals). No percentage.
5. **Multiple lines of text**: *Plain text* (not Enhanced rich text), 6 lines. These columns hold JSON.
6. Create `SurveyId` with *Enforce unique values: **No*** and add it to an **index** (List settings, Indexed columns). Do NOT enforce uniqueness: SharePoint refuses own-items-only permissions on a list with a unique column ("Cannot change item-level permissions because this list contains a column that enforces unique values"). Duplicate protection comes from the app (it looks up `SurveyId` among the owner's own items before creating) and from the admin quality page, which reports repeated ids.

## 1. Create the lists
Site contents, New, List, Blank list, one per name:
- `Luanda_Customer_Survey`
- `Luanda_Retail_Survey`
- `Luanda_Campaigns`

Leave the built-in **Title** column as it is (the app fills it with the survey id).

## 2. Create the columns
Each table lists the columns to add (profile `core`, the app default). Every interview answer is stored losslessly in `ResponsesJson`; the other columns exist for filtering and reporting. Typed per-question columns (profile `full`) are optional and not needed now.

### Luanda_Customer_Survey

Create 13 columns (in addition to the built-in Title):

| # | Column name (type exactly this) | Type | Notes |
|---|---|---|---|
| 1 | `SurveyId` | Single line of text | Enforce unique values: **No**; **Indexed** |
| 2 | `PayloadHash` | Single line of text |  |
| 3 | `SurveyType` | Single line of text |  |
| 4 | `SurveyVersion` | Number |  |
| 5 | `SchemaVersion` | Number |  |
| 6 | `CampaignId` | Single line of text |  |
| 7 | `OwnerId` | Single line of text | Add to an index |
| 8 | `Interviewer` | Single line of text |  |
| 9 | `StartedAt` | Date and time |  |
| 10 | `CompletedAt` | Date and time |  |
| 11 | `DurationSeconds` | Number |  |
| 12 | `CollectedModeUnknown` | Yes/No |  |
| 13 | `ResponsesJson` | Multiple lines of text (plain text, NOT enhanced rich text) |  |

### Luanda_Retail_Survey

Create 19 columns (in addition to the built-in Title):

| # | Column name (type exactly this) | Type | Notes |
|---|---|---|---|
| 1 | `SurveyId` | Single line of text | Enforce unique values: **No**; **Indexed** |
| 2 | `PayloadHash` | Single line of text |  |
| 3 | `SurveyType` | Single line of text |  |
| 4 | `SurveyVersion` | Number |  |
| 5 | `SchemaVersion` | Number |  |
| 6 | `CampaignId` | Single line of text |  |
| 7 | `OwnerId` | Single line of text | Add to an index |
| 8 | `Interviewer` | Single line of text |  |
| 9 | `StartedAt` | Date and time |  |
| 10 | `CompletedAt` | Date and time |  |
| 11 | `DurationSeconds` | Number |  |
| 12 | `CollectedModeUnknown` | Yes/No |  |
| 13 | `ResponsesJson` | Multiple lines of text (plain text, NOT enhanced rich text) |  |
| 14 | `Q12GpsLat` | Number |  |
| 15 | `Q12GpsLng` | Number |  |
| 16 | `Q12GpsAccM` | Number |  |
| 17 | `Q12GpsState` | Single line of text |  |
| 18 | `Q14BrandingPhotoFile` | Single line of text |  |
| 19 | `Q14BrandingPhotoSha` | Single line of text |  |

### Luanda_Campaigns

Create 6 columns:

| # | Column name (type exactly this) | Type | Notes |
|---|---|---|---|
| 1 | `SurveyType` | Single line of text |  |
| 2 | `Mode` | Choice | Choices, one per line: active, paused, disabled |
| 3 | `ValidFrom` | Date and time |  |
| 4 | `ValidUntil` | Date and time |  |
| 5 | `GpsAcceptM` | Number |  |
| 6 | `GpsWarnUntilM` | Number |  |

For `Luanda_Campaigns` also add **one row per survey** after creating the columns:
| Title | SurveyType | Mode | ValidFrom / ValidUntil | GpsAcceptM | GpsWarnUntilM |
|---|---|---|---|---|---|
| Luanda customer | `luanda_customer` | active | optional | optional | optional |
| Luanda retail | `luanda_retail` | active | optional | 25 | 50 |

Setting `Mode` to `paused` or `disabled` later stops **new** interviews on devices once they reconnect (finishing and syncing existing ones still works). Any other value is treated as disabled.

## 3. Permissions (do this before anyone tests)
The lists inherit the site's permissions by default, which would let every site member read all interviews, including seller phone numbers and GPS. Fix it per list:
1. Create one SharePoint group: **Luanda Surveyors** (interviewers). Decision D12: only two roles exist, interviewer and admin. Admins are the site owners and need no extra group.
2. For `Luanda_Customer_Survey` and `Luanda_Retail_Survey`: *List settings, Permissions for this list, Stop inheriting permissions*. Remove the inherited groups. Grant **Luanda Surveyors: Contribute**. Keep Owners.
3. *List settings, Advanced settings, Item-level Permissions*:
   - Read access: **Read items that were created by the user**
   - Create and Edit access: **Create items and edit items that were created by the user**

   Result: an interviewer cannot read other interviewers' items through the app or through direct API calls.
   Limits to know: (a) surveyors can still edit their **own** items; (b) the "own items only" rule does not apply to site owners, who are the admins and can read everything by design. Keep the owner list short and protected with MFA.
4. `Luanda_Campaigns`: stop inheriting, grant **Luanda Surveyors: Read**, owners (admins) keep edit. Surveyors must not be able to change the campaign mode.
5. Add each interviewer to **Luanda Surveyors**. Interviewers must be able to open the site (they already can, because they use the existing app).

## 4. Photos (no library needed)
Photos are stored as **attachments on the survey item**, so they inherit the own-items-only rule from section 3. There is no separate photo library.
1. On both survey lists, *List settings, Advanced settings, Attachments*: **Enabled** (the default). Do not disable it.
2. Surveyors need no extra permission: Contribute with "create and edit own items" already allows adding an attachment to their own item.
3. Each photo is named `<surveyId>_<attachmentId>.jpg`. After uploading, the app downloads the file and compares size and SHA-256 before it marks the interview as synced.
4. Still to confirm in the first test (section 7): another interviewer must **not** be able to open the attachment URL of someone else's item, even with the direct link.

## 5. Check the setup (no app needed)
- [ ] `Luanda_Customer_Survey`: 13 columns + Title, `SurveyId` indexed (not unique).
- [ ] `Luanda_Retail_Survey`: 19 columns + Title, `SurveyId` indexed (not unique).
- [ ] `Luanda_Campaigns`: 6 columns and the two rows.
- [ ] Uniqueness is NOT enforced by SharePoint (incompatible with own-items-only). Instead, after the first test run, sort the list by `SurveyId` and confirm there are no repeats.
- [ ] Sign in as an **ordinary interviewer** (not an owner) in a private window, open each list URL: an empty or own-only view, and no way to edit `Luanda_Campaigns`.
- [ ] Sign in as a different interviewer: they must not see the first interviewer's items.

## 6. App configuration
Build-time variables (never commit real secrets; none are secrets here):
- `VITE_LUANDA_SURVEYS_ENABLED=true` shows the Luanda surveys.
- `VITE_LUANDA_SYNC_ENABLED=true` starts syncing to the lists above.
- Leave `VITE_LUANDA_SUPABASE_ENABLED` and `VITE_LUANDA_ALLOW_PROVISIONING` **unset**.
- `VITE_LUANDA_SP_PROFILE` unset (= `core`, matching this guide).

## 7. First test run (with sync on, test account, real phone, HTTPS)
Every test interview writes a **real item in the production site**. Use a clearly fake outlet (for example seller phone `900000000`, municipality "TESTE") and delete the items and photos afterwards.
1. Complete one customer and one retail interview **offline**; confirm status "Guardado no dispositivo".
2. Go online; within a minute status should move to "Sincronizado". Check the item in the list: `SurveyId`, `PayloadHash`, `ResponsesJson`, GPS columns, photo name and sha.
3. Open the retail item: its attachment `<surveyId>_<attachmentId>.jpg` exists and opens. Copy its URL and try it signed in as a **different** interviewer: access must be denied.
4. Kill the browser tab during a sync and reopen: no duplicate item (same `SurveyId`).
5. Set `Luanda_Campaigns` retail row `Mode = paused`, reconnect: **new** interview is blocked; an existing draft still opens.
6. Turn the phone off the network for more than 72 hours (or ask a developer to move the stored sign-in time) to confirm "novo inquérito" is blocked after the offline period.
7. Record results in `docs/luanda/phase4-status.md`.

Production collection stays disabled until Gate 5 (InfoSec approval, Marketing UAT) and decision D16 and the open part of D9 (consent text, SharePoint retention). D1 and D12 are decided.
