# Christ in Sports (CIS) Management App — Project Spec

> This document is the primary context file for AI coding assistants (Claude Code, Codex) working on this repository. Keep it up to date as decisions change. Part 1 covers *what* we're building and *why*. Part 2 covers *how* — the technical design.

---

## Part 1: Product Requirements

### 1.1 Summary

Christ in Sports (CIS) is a church-based program serving kids ages 10–18 at St. Antonious Coptic Orthodox Church in Hayward, CA. The program is organized into two divisions:

- **Juniors** — Grades 4–6, plus 7th graders who choose it
- **Ambassadors** — Grades 8–12, plus 7th graders who choose it

Grades 4–6 must register as Juniors and grades 8–12 as Ambassadors. Grade 7 is the only grade that may choose either division.

CIS combines competitive sports with spiritual development. Kids memorize Bible verses and psalms and are expected to demonstrate Christ-centered sportsmanship toward teammates and opponents. The program is run by ~30 volunteer servants across five functional groups: **Admin/Directors, Program Team, Coaches, Prayer Team**, plus the **Parents** and **Kids** who participate.

### 1.2 Problem Statement

CIS is currently coordinated through manual and fragmented methods (spreadsheets, paper, word of mouth). This causes:

- No single source of truth for schedules, rosters, or scores
- Manual, error-prone attendance and standings tracking
- No structured way to track spiritual progress (verse memorization) alongside sports performance
- Registration and payment collection handled outside any unified system
- Team formation done manually without balancing skill/attributes across teams

### 1.3 Goal

Build a **Progressive Web App (PWA)** that centralizes all operational aspects of CIS — registration, scheduling, attendance, scoring (sports + spiritual), and equipment — into one role-based system that's simple enough for volunteer servants to use without training, and installable like a native app on any phone.

### 1.4 Users & Roles

The app supports **7 roles**. A person may hold more than one role simultaneously (e.g., a Coach who is also on the Prayer Team). New servant accounts start with no role; a Director grants roles after signup. Parents are an exception: they join through one link posted in the parent group chat, sign in with a code emailed to them, and get the Parent role from that link without waiting for a Director (ENG-27; `docs/decisions.md`, 2026-10-25). The `kid` role is another exception: it is never assigned by a Director, and a kid's account gets it automatically when they self-register (not built yet).

| Role | Who They Are |
|---|---|
| **Director** | Program leadership — full visibility and control |
| **Admin** | Operational administration; views the CISers roster but cannot manage it (payments, consent, kid edits, CSV import), and has no access to other servants’ registrations or user-role management |
| **Program Team** | Servants managing logistics, scheduling, equipment |
| **Coaches** | Lead a specific team (Juniors or Ambassadors division) |
| **Prayer Team** | Manage spiritual content and scoring |
| **Parents** | Register and manage their kid(s), pay for the program |
| **Kids (Ambassadors only)** | Self-register, view their own standings/verses |

### 1.5 Role Permission Matrix

✓ = has access · ✗ = no access

| Feature | Director | Admin | Program | Coaches | Prayer | Parents | Kids |
|---|---|---|---|---|---|---|---|
| View season calendar | ✓ | ✓ | ✓ | ✓ | ✓ | ✗ | ✗ |
| Update season calendar | ✓ | ✓ | ✓ | ✗ | ✗ | ✗ | ✗ |
| View season templates | ✓ | ✓ | ✓ | ✓ | ✓ | ✗ | ✗ |
| Edit season templates | ✓ | ✗ | ✓ | ✗ | ✗ | ✗ | ✗ |
| View sports standings | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Update sports standings | ✓ | ✓ | ✓ | ✗ | ✗ | ✗ | ✗ |
| View spiritual standings | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Update spiritual standings | ✓ | ✓ | ✗ | ✗ | ✓ | ✗ | ✗ |
| View full roster | ✓ | ✓ | ✓ | ✗ | ✗ | ✗ | ✗ |
| Update full roster (add, edit, remove kids; attach a kid to a parent) | ✓ | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ |
| Import the roster from CSV | ✓ | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ |
| View and record consent | ✓ | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ |
| Manage attendance sessions, teams & coach assignments | ✓ | ✓ | ✓ | ✗ | ✗ | ✗ | ✗ |
| Assign registered kids to season teams | ✓ | ✓ | ✓ (team only) | ✗ | ✗ | ✗ | ✗ |
| Archive and restore attendance | ✓ | ✓ | ✓ | ✗ | ✗ | ✗ | ✗ |
| Delete attendance days after confirmation | ✓ | ✓ | ✓ | ✗ | ✗ | ✗ | ✗ |
| View full-division attendance award standings | ✓ | ✓ | ✓ | ✗ | ✗ | ✗ | ✗ |
| View kid attendance | ✓ | ✓ | ✓ | ✓ (own teams) | ✗ | ✗ | ✗ |
| View own team roster | ✓ | ✓ | ✓ | ✓ | ✗ | ✗ | ✗ |
| Update kid attendance | ✓ | ✓ | ✗ | ✓ | ✗ | ✗ | ✗ |
| View/export servant attendance and excuses | ✓ | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ |
| Create/delete days and mark servant attendance | ✓ | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ |
| Update verse/psalm points | ✗ | ✗ | ✗ | ✗ | ✓ | ✗ | ✗ |
| View verses & psalms | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Register kids | ✓ | ✗ | ✗ | ✗ | ✗ | ✓ | ✓ (self) |
| View kid home address & emergency contact | ✓ | ✓ | ✓ | ✓ (own team) | ✗ | ✓ (own kids) | ✗ |
| View kid photo | ✓ | ✓ | ✓ | ✓ (own team) | ✗ | ✓ (own kids) | ✗ |
| Upload or replace kid photo | ✓ | ✗ | ✗ | ✗ | ✗ | ✓ (own kids) | ✗ |
| View and record registration payments | ✓ | ✗ | ✗ | ✗ | ✗ | ✓ (own kids, view) | ✗ |
| Process payments | ✓ | ✗ | ✗ | ✗ | ✗ | ✓ | ✗ |
| AI team generation | ✓ | ✓ | ✗ | ✗ | ✗ | ✗ | ✗ |
| View equipment list | ✓ | ✓ | ✓ | ✗ | ✓ | ✗ | ✗ |
| Update equipment list | ✓ | ✓ | ✓ | ✗ | ✓ | ✗ | ✗ |
| Submit own servant registration | ✓ | ✓ | ✓ | ✓ | ✓ | ✗ | ✗ |
| View all servant registrations | ✓ | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ |
| View own current servant profile | ✓ | ✓ | ✓ | ✓ | ✓ | ✗ | ✗ |
| View and export all serving roles and divisions | ✓ | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ |
| Assign current servant divisions | ✓ | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ |
| Manage user roles | ✓ | ✗ | ✗ | ✗ | ✗ | ✗ | ✗ |

A servant registration (the season commitment form, which replaced the Google Form) is submitted by a servant: someone holding Director, Admin, Program Team, Coach or Prayer Team, or someone with no role yet. A Parent or Kid account is not a servant and cannot open, submit or read it (ENG-26); a Coach who is also a Parent can. A servant reads only their own; only Director reads all, because it holds DOB, home address and emergency contacts. Sub-teams on it are a preference and never grant a role.

**Permissions must be enforced server-side via Supabase Row Level Security — never client-side only.**

### 1.6 Feature Scope

#### MVP (build first)
- Role-based app shell with auth for all 7 roles
- Season calendar and daily schedule (view + manage)
- Attendance tracking — kids and coaches, with notes
- Sports and spiritual league standings and scoring
- Equipment inventory and request tracking
- Kid roster via **CSV import** (interim — no self-service registration yet)

#### v1.0 (build after MVP is stable)
- Push notifications and RSVP reminders (Web Push)
- Full in-app kid registration + parent/guardian profile management
- Payment processing with installment plan options (Stripe)
- AI-assisted team generation (Claude API)

#### Future / Not Scoped Yet
- In-app messaging / group chats
- Offline mode
- Inter-team social/competition features

### 1.7 Key User Stories (representative sample)

- **As an Admin**, I want to generate balanced teams using AI so that team composition is fair across skill levels.
- **As a Coach**, I want to log attendance for my team only, with notes, so directors have accurate records and I can flag standout behavior for awards.
- **As a Prayer Team member**, I want to log verse recitations per kid so their spiritual score updates automatically.
- **As a Parent**, I want to register my kid and pay in installments so the process is simple and flexible.
- **As a Kid (Ambassador)**, I want to see standings and this week's verse so I know what to prepare.

Full user stories with acceptance criteria live in the PRD (see `/docs/PRD.md` if present) — this spec captures the essentials needed for implementation.

### 1.8 Non-Functional Requirements

- **Installable PWA** — add-to-home-screen on iOS Safari (16.4+) and Android Chrome
- **~300 total users** (30 servants + ~270 parents/kids) — this is a small-scale system; do not over-engineer for scale
- **No offline mode required** for MVP/v1.0 — assume connectivity
- **Minor data handling** — kids' data (DOB, allergies, etc.) must be treated as sensitive; parental consent required for registration
- **Accessibility** — WCAG 2.1 AA minimum
- **Design system** — see `DESIGN_SYSTEM.md`. Analog sports-clipboard direction (not SaaS dashboard); three colors each with exactly one job — slate for actions, the logo orange for sport/results, sage for spiritual content (ENG-32). Read it before building or modifying any UI.

---

## Part 2: Technical Design

### 2.1 UI & Design System

Appearance uses a sun/moon switch across all routes. It initially follows the system
setting; choosing a side stores Light or Dark locally on the device and synchronizes open tabs. A pre-paint script sets the root dark class; shared CIS and shadcn tokens supply
the palette. QR cards retain white backgrounds and black text. See the 2026-11-03 ADR.


Full spec: `DESIGN_SYSTEM.md` (companion to this file). Key rules that affect how components get built:

- **Color has meaning, not decoration.** `--cis-action` (slate) = actions, `--cis-sport` (logo orange) = sport/scores, `--cis-sage` = spiritual content; nothing pressable is orange. This mapping must hold on every screen.
- **Tables for tabular data** — standings is a real `<table>`, not a card grid.
- **No status dots** — state is carried by a label, chip, or tick box (also a WCAG requirement).
- **Pill radius (`999px`) is reserved for buttons only** — sheets/chips/tick boxes use their own fixed radii (see `DESIGN_SYSTEM.md` §6).
- **Repeated 8+ utility Tailwind strings become a component or `cva` variant**, not copy-paste.
- **One app shell.** Signed-in screens live in the `src/app/(app)/` route group: one `BoardShell` and one role-based bottom bar (`AppNav`: Today · Sports · Attendance/My team · More), with each section's pages as `SectionTabs` at the top. See `docs/arch_decisions.md` (2026-10-23).
- Fonts: Caprasimo (display — scores, headings only) + Figtree (UI/body), via Google Fonts.
- `/design/tokens.css` and `/design/tokens.json` are literal — import directly into `globals.css`/`tailwind.config`, don't reinterpret. `/design/reference/*.dc.html` files are prototypes only — rebuild faithfully in React/Tailwind/shadcn, never port the raw markup.

### 2.2 Tech Stack

| Layer | Technology | Notes |
|---|---|---|
| Framework | **Next.js 15** (App Router) | Full-stack: server components + API routes |
| Language | **TypeScript** | Strict mode on |
| Styling | **Tailwind CSS** | Utility-first |
| UI Components | **shadcn/ui** | Accessible, Tailwind-native, copy-in components |
| Forms & Validation | **React Hook Form + Zod** | Share Zod schemas between client and server where possible |
| Server State | **TanStack Query** | Caching, refetching, optimistic updates |
| Local/UI State | **React `useState`** + URL search params | No global state library by default — see 2.2.1 |
| Backend + DB + Auth | **Supabase (PostgreSQL)** | Auth, Row Level Security (RBAC), Realtime, Storage, Edge Functions |
| PWA Layer | **Serwist** | Service worker, manifest, installability |
| Push Notifications | **Web Push API + Supabase Edge Functions** | Triggered server-side on relevant events |
| Payments | **Stripe** | v1.0 — full payment + installment plans |
| AI | **Anthropic Claude API** | v1.0 — team generation |
| File Storage | **Supabase Storage** | Kid photos (private `kid-photos` bucket, signed URLs; ENG-21) and documents. |
| Error Tracking | **Sentry** | |
| Email | **Resend** | Transactional email, server-side only. Needs `RESEND_API_KEY` and `EMAIL_FROM`; without the key nothing is sent. |
| Hosting | **Vercel** | Preview deploy per PR, auto-deploy `main` to prod |
| CI/CD | **GitHub Actions + Vercel** | Lint, type-check, test, build gate before merge |

#### 2.2.1 State Management Approach

Most state in this app is **server state** — rosters, standings, attendance, calendar events — and belongs in TanStack Query, not component state. Genuine client-only state (modal open/closed, form inputs before submit) should use plain `useState`. Shareable/filterable UI state (e.g. selected division or team filter) should live in the **URL search params**, not a global store — it's bookmarkable and shareable for free.

**No global client state library (e.g. Zustand/Redux) by default.** Add one only if a concrete case emerges where several unrelated components must share client-only state that doesn't fit `useState` or URL params — don't add it preemptively.

**Testing:**

| Layer | Tool |
|---|---|
| Unit & component | Jest + Testing Library |
| End-to-end | Playwright |
| Edge Functions | Vitest |

### 2.3 System Architecture

```
┌─────────────────────────────────────────────┐
│              Next.js App (Vercel)             │
│  ┌───────────────┐   ┌─────────────────────┐ │
│  │ App Router UI  │   │  API Routes /        │ │
│  │ (Server + RSC) │   │  Server Actions       │ │
│  └───────┬────────┘   └──────────┬───────────┘ │
│          │                       │             │
│  Service Worker (Serwist) — PWA installability │
└──────────┼───────────────────────┼─────────────┘
           │                       │
           ▼                       ▼
   ┌───────────────────────────────────────┐
   │              Supabase                  │
   │  Auth │ Postgres + RLS │ Realtime      │
   │  Storage │ Edge Functions              │
   └────────┬──────────────┬────────────────┘
            │              │
            ▼              ▼
      ┌──────────┐   ┌──────────────┐
      │  Stripe   │   │ Claude API    │
      │ (payments)│   │ (team gen)    │
      └──────────┘   └──────────────┘
```

- **Auth** happens through Supabase Auth (email/OTP or magic link). JWT includes role claims used by RLS policies.
- **Roles** live only in `user_roles` and are checked with `has_role('<role>')` (SQL) or `checkRole()` / `getMyRoles()` (server code). There are no `is_staff()` / `is_coach()` helpers or profile flags (removed 2026-10-19, ENG-16). Servant accounts, created with the shared servant signup code, start with no role until a Director grants one. Parent accounts come from `/join?code=<PARENT_JOIN_CODE>` (ENG-31): the parent gives a name and email and types the 6-digit email code (`signInWithOtp` / `verifyOtp`, never a magic link), and a Server Action (`src/app/(auth)/join/actions.ts`) grants Parent with the service role only after the code is verified. A new parent's account is created on the server with the admin API before the code is sent, because the hosted project keeps "Allow new users to sign up" off so no one can create an account by calling Auth directly. Every step re-checks the join code on the server, and a wrong or missing code shows only a notice. Someone already signed in (a servant who is also a parent) gets one button that adds Parent to their own account, and a Parent goes straight to `/register`. Changing the env var retires old links; a Director can still remove Parent from any account. Parent is the one role not granted by a Director; `user_roles` management stays Director-only under RLS. Sessions use Supabase's defaults, so a parent enters a code only on a new device or after signing out. Hosted Auth sends its email through Resend (custom SMTP). Reasoning: `docs/arch_decisions.md` (2026-10-25).
- **Director and Admin:** existing Admin grants migrate to Director. Both roles retain the former operational permissions; only Director can view all servant registrations or manage/read other users’ roles. Admin can still submit/read their own servant registration. `find_parent_account(p_email)` is an authenticated Director/Admin-only lookup used to attach kids without exposing role lists. Apply the enum migration before the permissions migration and deploy the app afterward. Roster management is now Director-only (2026-12-29): payments (`read payments`, `record_payments`, `delete_payment`), consent (`set_registrations_consent`), kid and registration writes (`director manage kids` / `director manage registrations`, `set_kid_photo` and kid-photo upload/delete for staff, `find_parent_account`), and the CSV import (`director manage import batches` / `rows`, `import_commit`). Admin still reads the roster through `can_read_kid()`. Server code checks `checkDirector()` (`src/lib/auth/director.ts`).
- **All permission enforcement lives in Postgres RLS policies**, not just the UI. The UI hides/shows based on role for UX only — it is not the security boundary.
- **Server Actions / API routes** in Next.js are the only layer allowed to call Stripe and Claude APIs — never call these directly from the client.
- **Edge Functions** handle background/triggered work: sending push notifications, processing scheduled reminders.

### 2.4 Core Data Model

Divisions (`juniors` / `ambassadors`) are an attribute on `Registration` and `Team`, not separate tables. Kids return across seasons, so anything that changes season to season (grade, division, T-shirt size, team, consent) lives on `Registration`, not `Kid`.

| Entity | Key Fields | Relationships |
|---|---|---|
| `User` | id, name, email, phone, created_at | has many `Kid` (as parent), belongs to `Team` (as coach), has many roles via `UserRole` |
| `UserRole` | user_id, role, granted_at, granted_by | belongs to `User` |
| `Kid` | id, first_name, last_name, email?, phone?, gender, dob, allergies, home_address, emergency_contact_name, emergency_contact_phone, guardian_name, guardian_phone, guardian_email, skill_tags[], parent_user_id?, photo_path?, photo_updated_at? | has many `Registration`, belongs to `User` (parent) |
| `Registration` | id, kid_id, season_id, grade, division, tshirt_size, top_sports[]?, plays_outside_league?, outside_sports?, missed_sundays[], consent_given_at?, consent_by_user_id?, team_id?, created_at | belongs to `Kid`, `Season`, `Team` |
| `ServantRegistration` | id, user_id, season_id, full_name, evaluation_status, is_serving, sessions[], juniors_subteams[], ambassadors_subteams[], juniors_other?, ambassadors_other?, notes?, dates_missing?, email, phone, emergency_contact_name, emergency_contact_phone, gender, dob, home_address | belongs to `User`, `Season`; unique on (`user_id`, `season_id`) |
| `Team` | id, name, division, color?, season_id | has many `Registration`, `Game`; has coaches via `team_coaches`; belongs to `Season`. Lasts the whole season, so it has no sport. |
| `Season` | id, name, start_date, end_date, is_current | has many `Event`, `Team` |
| `Event` | id, season_id, title, date, time, location, type | belongs to `Season` |
| `Attendance_Kid` (`attendance_records`) | id, registration_id, day_id, status, note, marked_by, marked_at, method | belongs to `Registration`, `AttendanceDay` |
| `AttendanceDay` | id, season_id, group_id, date, label?, locked, archived_at?, roster_frozen | belongs to `Season`, `AttendanceGroup`; has many attendance records |
| `AttendanceTeamSnapshot` | id, day_id?, registration_id, team_id? | freezes a day's team assignment; null day_id preserves retired team membership independently of days |
| `ServantAttendanceDay` | id, season_id, date, locked, created_by, created_at | unique per season/date |
| `ServantAttendanceRecord` | id, day_id, servant_registration_id?, full_name, status, excuse?, marked_by?, marked_at? | saved servant roll call; retains names and marks if a registration is removed |
| `Verse` | id, reference, text, point_value, week_theme, is_active | has many `SpiritualRecord` |
| `SpiritualRecord` | id, kid_id, verse_id, points_awarded, logged_by_user_id, date | belongs to `Kid`, `Verse` |
| `SportBlock` | id, season_id, division, sport, format (`league` / `knockout` / `league_knockout`), league_structure? (`round_robin` / `groups`), status (`setup` / `league` / `knockout` / `completed`), starts_on?, ends_on?, settings | one sport for one division over 3–4 weeks; belongs to `Season`; has many `Game`, `SportBlockPlace` |
| `Game` | id, sport_block_id, home_team_id?, away_team_id?, stage (`league` / `knockout` / `placement`), round, label, group_label?, event_id?, scheduled_date?, scheduled_time?, court?, status, winner_to_game_id?/slot, loser_to_game_id?/slot, winner_place?, loser_place? | belongs to `SportBlock`, optionally `Event`; has one `GameResult`. Knockout games say where the winner and loser go. |
| `GameResult` | game_id, home_total, away_total, details, winner_team_id?, tiebreak_winner_team_id?, recorded_by, recorded_at | belongs to `Game`. Replaces `GameScore`. `winner_team_id` is null only for a drawn league game. |
| `SportBlockPlace` | sport_block_id, team_id, place | each team's final place in a completed block; input to the season's overall standings |
| `Payment` | id, registration_id, amount_cents, method (`cash` / `venmo` / `paypal` / `church`), received_at, recorded_by | belongs to `Registration`; many per registration (partial payments) |
| `Equipment` | id, item_name, quantity, requested_by_user_id, status | belongs to `User` |

`?` marks an optional (nullable) field. Field notes for `Kid` and `Registration`:

- **Contact fields:** `Kid.email` and `Kid.phone` are the kid's own and optional. `guardian_name`, `guardian_phone` and `guardian_email` are required. `emergency_contact_name` and `emergency_contact_phone` are required.
- **`parent_user_id`** is nullable so a kid can exist (e.g., from the backup CSV import) without a parent account. It is set only by `register_kid()`, for kids the parent registers themselves, or by a Director. Kids are never attached to a parent automatically by matching `guardian_email`: `link_my_kids()` was dropped (ENG-29), because anyone holding the parent join link becomes a Parent (ENG-27; `docs/arch_decisions.md`, 2026-10-25). The app is the main way a parent registers a kid; the CSV import is the backup for families who could not use it and filled in the Google Form instead. A CSV-imported kid stays with no parent until a Director attaches it on `/registrations` ("Attach to parent": type the parent's email, read back who it is, confirm; it fills `parent_user_id` only while empty, ENG-30), and `register_kid()` refuses (`55007`, "already on file; ask an Admin to attach them") when a parent tries to register a kid with the same first name, last name and date of birth as an unlinked one, so the roster never shows the child twice. Twins differ by first name and are unaffected. The inline guardian fields stay as the contact snapshot either way. One parent may have many kids; a kid has at most one linked parent for now.
- **`allergies`** holds allergies and medical notes. It is retained from the earlier schema.
- **`grade`** is an integer from 4 to 12. **`division`** must be `juniors` when grade < 7, `ambassadors` when grade > 7, and either when grade = 7. Enforce this with a database `CHECK` constraint on `Registration`; the Zod schema mirrors it for form errors.
- **`tshirt_size`** is one of `YS`, `YM`, `YL`, `XS`, `S`, `M`, `L`, `XL`, `XXL`.
- **`gender`** is an enum: `male` or `female`.
- **`consent_given_at`** replaces a yes/no flag. `null` means no consent, and a registration is not complete until it is set. It is set server-side, together with `consent_by_user_id`. CSV-imported registrations may leave it null for now; the parent registration form always sets it.
- **Every kid saved through the app has a photo** (ENG-21; `docs/decisions.md` and `docs/arch_decisions.md`, 2026-10-22). `photo_path` (unique, nullable) holds an object path in the private `kid-photos` bucket, never a URL, and is null only for CSV-imported kids until a parent or Admin adds one. The browser uploads a resized ~512 px WebP first (iPhone HEIC/HEIF files are accepted and converted in the browser; HEIC is never stored), under a random `<uuid>.webp` name. `register_kid()` (takes `p_photo_path`; required for a new kid, and for a returning kid with none on file; it also returns the file it replaced) or `set_kid_photo()` (add or replace: Admin or the linked parent) then attaches it, after checking the caller uploaded it and no other kid uses it. Everything runs with the user's own session, never the service role. Storage policies let Admin and Parent upload, let readers of the kid's row (`can_read_kid()`) read the photo, and let Admin or the uploader delete an object, only while no kid references it. Replacing a photo deletes the old file through the Storage API, and unreferenced objects (abandoned uploads, photos a parent replaced that an Admin uploaded) are deleted by hand, with the query in `docs/arch_decisions.md` (2026-10-22). Pages read photos through bulk signed URLs valid for one hour; archived attendance shows none. The importer still ignores the Google Form's photo column.
- **`home_address` and the emergency contact** are visible to Admin, Program Team, the coach of the kid's team, and the kid's linked parent (see the §1.5 matrix). Those are the same readers as the roster row, so the row-level `can_read_kid()` policy is sufficient (resolved 2026-09-22, see §2.8).
- **Parents write through `register_kid()`, not table policies.** It creates the kid or updates a returning one, then upserts this season's `Registration`, in one transaction. Consent (`consent_given_at`, `consent_by_user_id`) is stamped inside it with `now()` and `auth.uid()`. For a returning kid the parent may edit everything except `first_name`, `last_name`, `dob` and `gender` (the returning-kid matching key, plus gender), and never `skill_tags`. Submitting again in the same season edits the registration and re-stamps consent, until an Admin assigns a `team_id`. A new registration has `source = 'parent'`. Any signed-in user can read only the current `Season`.
- **Servants write through `submit_servant_registration()`, not table policies.** `user_id`, `season_id` (the current season) and `email` are set by the function; the table grants API roles `SELECT` only, with a policy for the owner and Admin. Submitting again edits the row, and it returns whether the row was new; the first submission of a season sends a confirmation email (no DOB or address in it). A signed-in user with no role is redirected to `/servant-registration` from the home page and the Sports, Attendance and Registration areas. Serving servants choose exactly one session preference (Juniors or Ambassadors), because both run at the same time; placement is not guaranteed. The form and database enforce one choice on save, and `/servants` and CSV exports show the saved preference. Older registrations with both sessions remain on file until the servant chooses one on their next save. Not serving clears the session and sub-team answers. Any signed-in user can read the current `Season` (the form needs its name).
- **`Registration` is unique on (`kid_id`, `season_id`).** `Attendance_Kid` references the registration through `registration_id`; `SpiritualRecord` still references `kid_id`.
- **Payments are recorded by a Director, by hand, until Stripe (v1.0).** Writes go only through `record_payments(registration_ids[], amount_cents, method)` and `delete_payment(id)`, both Director-only, with `received_at` and `recorded_by` stamped by the database. The table has no write policy. The Director and the kid's linked parent can read payments; Admin, Program Team and coaches cannot. The fee and the payment methods shown to parents are constants in `src/lib/registration/payment.ts`. The fee is $100 per kid (`REGISTRATION_FEE_CENTS = 10000`). The parent form never shows payment status, and the CSV import never creates payments.

CISers CSV export asks for Juniors only, Ambassadors only, or both. It uses the full
current-season roster regardless of page filters and table sort, ordered by division
(Juniors before Ambassadors), numeric grade ascending, then first name and last name
ascending. The columns are every field a kid's details panel shows: the kid and contact
fields, then top sports, outside league and sports, and Sundays missed. For a Director it adds the
consent date, the amount paid, the payment methods and whether the fee is still owed
(`roster-csv.ts`). The filename names the division choice.

### 2027 season templates

Sports → Templates and More open the weekly planner for staff. The calendar from January 3 through May 23 includes 16 numbered sessions and five unnumbered Sundays off. Directors and Program can edit each division independently, copy a week, or apply the selected template. Basketball opens the season on January 3 and 17 in both divisions. Volleyball follows on January 24, January 31, and February 14.

Juniors use two playing areas and a six-team round robin, with two groups of three for Basketball. Volleyball adds pre-Volleyball drills on January 24 and ends with three head-to-head placement games. Basketball and Dodgeball use 15-minute games. Soccer includes Pre-Soccer drills and league games on February 28. Chairball uses April 18 for playoffs. Frisbee uses two fields and 20-minute league games with five 15-minute playoff games after a five-minute standings reset. Juniors sessions generally end at 2:45 p.m. Basketball opens with team activities and drills on January 3. The six group games and three same-seed placement matches all run on January 17 in five half-court slots. Frisbee playoffs end at 2:55 p.m.

Ambassadors follow the 2027 Ambassadors Season Schedules workbook. Dodgeball and Frisbee use two playing areas over two Sundays. Volleyball, Soccer, and Handball use one playing area over three Sundays. These sports have eight teams, 12 group games, and four placement games. Juniors Basketball plays on two halves of one court. The normal Ambassadors Basketball schedule uses two half-courts for group play and one full court for playoffs. The rainy-day full-court bracket is available on the same dates. The normal second Sunday ends at 3:10 p.m. and the rainy-day bracket ends at 3:55 p.m. Ambassadors Volleyball uses 15-minute games. Other Ambassadors sports use the workbook's 15–25-minute slots. Staff can preview alternate playoff formats for both divisions, see when they need more time, and export the current week or both divisions as CSV for Sheets.

Regular scheduled sessions open with 5 minutes of prayer and 10 minutes of warmup. One 15-minute huddle starts at the game or activity break closest to 45 minutes after the session starts. On January 3, Juniors run from 12:30 to 1:45 p.m. and Ambassadors run from 1:45 to 3:00 p.m. Each has a 20-minute theme introduction. Juniors spend opening Sunday on CIS rules, team announcements, team names and chants, an icebreaker, and Basketball drills. Ambassadors play two group slots after the theme introduction in the normal schedule. Soccer, Chairball, Handball, and Dodgeball each have a separate 15-minute coach involvement block after the huddle on their first competition Sunday in the applicable division. Championship games are in the last slot before closing prayer. For the two-area Ambassadors formats, the workbook pairs the championship with the third-place game in that slot. The template preserves the scheduled match lengths, so these activities can extend the session.

For the current season, generating round-robin fixtures for six Juniors, grouped fixtures for six Juniors in Basketball, or grouped fixtures for eight Ambassadors schedules matching games from the 2027 templates. The eight-team Ambassadors Basketball knockout bracket also schedules from its template. Grouped Ambassadors Basketball fixtures use the normal half-court league and full-court playoffs template, and knockout fixtures use the one-court rainy-day bracket. Each division has its own courts. Both template and manual scheduling respect reservations within the division. Template scheduling also respects block dates, saved weeks and playoff dependencies. Staff can retry with Schedule from template or place remaining games manually. Templates display team names from the draw and update as playoff participants become known. Resetting a sport block restores placeholders. Resetting a week restores the default rows and hides names for that draw when saved. Template edits do not change results or move already scheduled games. Shared edits are saved per division and week in season_templates with revision checks. Updating the template version displays the new default schedule and keeps earlier saved plans available for viewing or editing. A blank week is allowed. Times must be ordered and a team cannot appear twice in one slot or play more than two consecutive slots across courts. Sitting out a slot or a group activity resets the count.

Live league-to-knockout blocks offer traditional playoffs, matching-group placement games, or separate top and bottom brackets. The top four play in the top bracket, and the remaining two to four teams compete for the lower places. Six-team grouped blocks in both divisions default to the two-Sunday rotation and placement games. After the last league results are entered, staff generate the playoffs and run scheduling again on the same second-Sunday window.

### Exports and servant profiles

More → Exports collects the existing roster, attendance and schedule exports. Each option keeps the source screen's role restrictions and file format. Print-ready attendance QR cards continue to use their attendance-day print view.

Servant profiles show the current season's actual serving roles and assigned division. The profile reads role grants from `user_roles` and the division from `servant_season_assignments`, keyed by season and account. Only a Director assigns Juniors or Ambassadors. No assignment is shown as Unassigned. Servants can read their own current-season profile. Registration responses continue to record preferences.

The Director's servant-role CSV includes accounts with a serving role and a current-season registration marked as serving. It matches any selected serving role and lists all of the person's serving roles in one row. It sorts by role list, then Juniors, Ambassadors and Unassigned, then name.

### Servant attendance

`/servant-attendance` is Director-only, linked from Today and More. Directors create
an attendance day for the current season. The day snapshots all servant registrations
marked as serving, including their names, and initially leaves them unmarked. Existing
dates reopen instead of creating duplicates. Refresh roster adds new serving registrations
without removing saved entries or changing marks.

Directors record On time, Late, Absent, or Excused. Excused requires a nonblank reason
of at most 1,000 characters; other marks clear any previous excuse. Unmarked is distinct
from absent. Single-tap marks and a bulk action for all still-unmarked servants simplify
the roll call. Search and status filters do not narrow that bulk action. Days can be
closed and reopened; Postgres rejects edits and roster refreshes while closed. Directors
can delete open or closed days after confirming the date and permanent loss of that
day’s marks and excuses. Registrations, seasons and other days are preserved.

Directors can export all saved servant attendance as CSV from the days page. The
export includes open and closed days across seasons, one row per servant per date,
with Season, Date, Name, Status and Excuse. Rows sort by date then name ascending,
retain Unmarked separately, and use saved names even when registrations are removed.
The authenticated export pages through records to avoid the API row limit and escapes
spreadsheet formulas. Kid attendance already offers filtered summary and awards CSVs
for current and archived attendance.

`servant_attendance_days` and `servant_attendance_records` have Director-only RLS.
Authenticated users have only read access, column-limited updates, and day deletion for Directors;
roster creation/refresh uses authenticated, explicitly Director-gated RPCs. Database
triggers preserve record identity, serialize marks with day locks, and stamp the actor
and time. Attendance reads expose only the saved name, status and excuse, not the
registration's DOB, address or contacts. All non-Director roles, including the servant
themself, cannot read or mark servant attendance. This replaces the planned coach-only
self-attendance story with the Director-managed servant roll call.

### 2.4.1 Team attendance implementation

- `/teams` is the standalone Admin/Program team manager, linked from Today, More, Attendance and Sports. Kids come from active current-season `registrations` joined to `kids`, without the attendance fallback to an older populated season. Teams can be created before registrations arrive. This page writes the existing `ministry_teams`, `team_coaches`, and `registrations.team_id` through authenticated Server Actions and existing RLS/RPCs; no duplicate team store or sync job is introduced. Team mutations invalidate all three sections. Teams and Sports refresh visible server data every 10 seconds and on focus. Sports setup counts only active teams, retaining retired team records for historical game names. `/attendance/teams` redirects to `/teams` preserving archive/division filters.

- `/attendance` lists current attendance days across registration seasons. Admin and Program choose a date to create a day; there is no session-title, division or season setup step. The roster is populated atomically from active `registrations` joined to `kids`, with coaches marking only their assigned teams.
- Registration/sports seasons remain internal relationships. `attendance_roster_season()` prefers a populated current registration season and falls back to the latest populated season when someone creates an empty current season. This keeps existing kids and team assignments available without changing the global current season. No registrations are copied or deleted.
- `/attendance/teams` manages teams and any number of Coach-role users through `team_coaches`. Admin and Program may rename current teams or delete one after confirmation. Deletion clears kid/coach assignments and sets `deleted_at` / `active=false`, preserving kids, attendance and existing sports references. Active-only name uniqueness allows fresh teams to reuse an archived/deleted name. The coach picker returns IDs and display names through `attendance_coach_options()`; Program gains no access to other profiles or emails. `assign_attendance_team()` changes only team membership and validates the selected roster and division. `?view=archive` shows retired teams, archive dates, original kids and coaches as read-only data.
- `/attendance/[id]` filters by team and searches names. Admin marks any kid; assigned Coaches mark their own teams; Program reads results. Statuses are unmarked, present, absent, late and excused, with an optional note up to 1,000 characters. Changes save immediately and bulk present affects only visible, still-unmarked kids. PostgreSQL enforces identity, season consistency and audit stamps.
- **Archive current attendance** starts fresh attendance/team setup in one transaction: preserve day/team rosters in `attendance_team_snapshots`, lock/archive current days, retire active teams, and clear current registration team assignments. It keeps kids, marks and original coach links. Retired team membership is also stored independently of days, so it remains visible when there were no days or a day is later deleted. Archive links to archived teams; existing day URLs remain readable. A restored day keeps its frozen roster and can be edited by Admin/original assigned Coaches, without reactivating teams or adding registrations. Current registration/sports season selection is unchanged.
- Record RLS resolves frozen/live team membership through `can_access_attendance_record()`. `attendance_day_roster()` returns only permitted attendance display fields for Admin, Program or the original assigned Coach, allowing historical attendance reads without expanding access to a kid's current registration/contact record. Role revocation immediately removes coach access. Summary aggregates enforce the same record scope; the displayed team comes from the most recent included day. The snapshot table has RLS, read-only API grants, and no anonymous access.
- `/attendance/summary` has Current/Archived attendance and team filters, a real table, and CSV export. It reads saved marks across registration seasons. Present includes late; percent divides by marked records, including excused. Attendance no longer exposes a season-rollover action.
- Admin and Program may delete a day from its detail page after a confirmation names the date and permanent loss of all its marks/notes. This works for current, locked and archived days. The existing day-to-record foreign-key cascade removes only that day's records; kids, registrations, teams, coach assignments and other days stay intact. The Server Action validates the ID, checks explicit roles, and uses the existing manager RLS policy.
- `/attendance/awards`, linked from Summary, is Admin/Program only. It lists everyone on the active populated registration roster, including kids without attendance records, with Juniors/Ambassadors and team filters, name search, Current/Archived attendance, sorting by days present/percent/team/name, and CSV export. Division ranks use days present including late, share ties, and skip kids with no marked days; filtering/sorting does not change ranks. Marked/unmarked counts and percentages support staff's final award decision. Archived awards use the same roster; the archived Summary preserves earlier rosters. This composes existing RLS-filtered roster queries and summary aggregates without a new table or RPC.
- All attendance screens use the same fixed bottom `SectionNav` as Registration: Home, Attendance, QR codes, Teams (managers), Summary and Archive. QR codes opens the selected day’s cards; outside a day, `/attendance/codes` redirects to the latest accessible populated current roster or shows an empty state. Visible pages refresh RLS-filtered server data every 10 seconds and on focus. Aggregate RPCs avoid downloading a whole history of record rows or hitting the REST row cap.
- Attendance RPCs require authentication and explicit internal role checks; internal trigger functions cannot be called directly by API users. Schema changes are committed migrations. Hosted MCP migration versions and repository filenames are kept aligned. The unrelated servant-registration migration remains pending.
- Attendance archive migrations `20261021033706_simplify_attendance_archive.sql`, `20261021043453_archive_attendance_teams.sql` and `20261021043716_optimize_attendance_snapshot_policy.sql` are applied to hosted `CIS_App` after local verification. Snapshot policy identity/role checks use per-statement initplans rather than per-row lookups.
- QR check-in: each kid’s stable random UUID is encoded as `cis:attendance:v1:<kid_id>` with no name/contact fields. Authenticated attendance day rosters supply individual and bulk printable cards at `/attendance/[id]/codes` (`?kid=` for one card). Admin/assigned Coaches may start a rear-facing camera scanner on open, non-archived days. The Server Action resolves the code through the authenticated day roster and updates through existing RLS/lock enforcement. Existing present/late marks and notes are preserved. Codes are identifiers, not credentials; possessing a code never grants attendance access. Camera decoding stays in the browser; video/audio is not uploaded or retained.
- Coverage includes date validation, submission/save feedback, execution grants, role/team visibility, archive/restore preservation, empty-current-season roster fallback, deletion scope/permissions and confirmation cancellation, division ranking/ties/zero attendance, and a mobile browser workflow using the shared bottom navigation.

### 2.5 Engineering Requirements

- **RLS policies are mandatory** on every table containing user data — write them alongside the table, not after.
- **Zod schemas** should be the single source of truth for a shape's validation and, where practical, its TypeScript type (`z.infer`).
- **Server Actions preferred** over client-side fetch + API route for mutations, unless a stable REST endpoint is genuinely needed (e.g., Stripe webhooks).
- **No secrets in client code** — Stripe secret key, Claude API key, Supabase service role key stay server-side only.
- **CSV import (MVP)**: build as a server-side parser + validator that maps each row to a `Kid` plus a `Registration` for the active season (matching returning kids to existing `Kid` records on first name + last name + DOB, case-insensitive and whitespace-trimmed, instead of creating duplicates), reports row-level errors, and requires Director review before committing to the database.
- **Account emails are private.** `profiles` (id, email, display name) is readable only by its owner and Admin, never by signed-out visitors, and a user may edit only their own display name (2026-10-20). A screen that needs another person's name gets a narrow view, not a wider policy.
- **Migrations**: use Supabase CLI migrations, committed to the repo — never make schema changes directly in the Supabase dashboard for anything beyond prototyping.

### 2.6 Git Workflow

Trunk-based development, not GitFlow — appropriate for a 2-developer team with AI coding assistants.

- `main` is protected and always deployable
- Branch naming: `feature/<ticket-id>-short-description`, `fix/<ticket-id>-short-description`
- Branches live 1–3 days max
- Every change merges via PR — **including AI-assisted changes**, no exceptions
- At least one human review required before merge
- Squash-merge to keep history clean
- CI (lint, type-check, test, build) must pass before merge is allowed

| Trigger | Environment |
|---|---|
| Open PR | Vercel Preview URL |
| Merge to `main` | Production (auto-deploy) |
| Local | `.env.local` + Supabase local dev |

### 2.7 Guidelines for AI Coding Assistants (Claude Code / Codex)

- **This file is your primary context.** Re-read it if a task seems to conflict with something here — this file wins unless the human operator says otherwise.
- Work in **small, scoped tasks** — one ticket, one feature, or one bug fix per session. Avoid open-ended requests like "build the attendance module" in one shot; break it into schema → API/server action → UI → tests.
- **Never commit directly to `main`.** Always work on a feature/fix branch and open a PR.
- **Never invent RLS policies loosely** — permissions must match the Role Permission Matrix in Part 1 exactly. If a permission isn't listed, ask rather than assume.
- **Never call Stripe or Claude APIs from client components** — server-side only.
- When adding a table or column, **write the RLS policy in the same change**, not as a follow-up.
- Prefer editing/extending existing patterns in the codebase over introducing a new library or pattern for something already solved.
- **Follow `DESIGN_SYSTEM.md` exactly for any UI work** — don't invent a new color role, reach for a status dot, or wrap standings in cards. If a screen seems to need breaking an anti-pattern, flag it rather than deciding unilaterally.
- Flag any assumption you make explicitly in the PR description if a requirement is ambiguous.

### 2.8 Open Questions (resolve before building the related feature)

- How are spiritual recitation points structured — preset per verse, or set dynamically each time?
- ~~Can one parent account manage multiple kids?~~ **Resolved 2026-09-28:** yes. Many `Kid` rows may share one `parent_user_id`; the parent form lets them pick a returning kid or add another.
- What exact payment amounts / installment structures should Stripe be configured with?
- Are coach-entered kid attributes/ratings visible to parents?
- Is a registration waitlist needed if a division/team fills up?
- ~~How do we enforce that only Admin, the kid's coach and the linked parent can see `home_address` and the emergency contact?~~ **Resolved 2026-09-22:** Program Team may see them too (`docs/decisions.md`), so the set of readers for the contact fields is the same as for the roster row. A plain row-level policy on `kids` is therefore sufficient, and the proposed 1:1 `KidContact` table is not needed.
- ~~Should `Payment` reference `registration_id` instead of `kid_id`, so payments are scoped to a season?~~ **Resolved 2026-10-05:** yes. `payments.registration_id` (`docs/arch_decisions.md`).
- How does the Director calculate and weight the season's final standings across sports? Until this is answered, only each team's place in each sport block is stored (`SportBlockPlace`).
- How do team and individual awards count toward the overall standings?
- In a league table, does head-to-head or goal (point, set, round) difference break a tie in points first? The app uses head-to-head first; the prototype used difference first. `rankStandings` supports both (`src/lib/competition/standings.ts`).
- Should parents be able to see standings without an account (a public share link)? A possible future nice-to-have; standings currently require sign-in.

---

*This spec should evolve alongside the project. Update it whenever a technical decision changes — it is the contract between the product intent and the code being written.*

*Product/scope decisions that deviate from `prd.docx` are logged in [`docs/decisions.md`](./docs/decisions.md); technical/architecture decisions, with their reasoning and alternatives, are logged in [`docs/arch_decisions.md`](./docs/arch_decisions.md).*
