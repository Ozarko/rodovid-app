# Родовід · локальний інтерфейс

Run `npm run dev -- --host 127.0.0.1 --port 4175 --strictPort` in the isolated worktree. Open [/ui](/ui) or [/design-system](/design-system). Use fictional input only. Nothing in this flow needs an account, credentials, storage, or a database. The existing application remains on its original routes.

## Route boundaries

TanStack Start generates `src/routeTree.gen.ts` from `src/routes`. Each new route imports a React screen from `src/features/family-ui`. The root shell suppresses legacy navigation, dev panels and the external legacy font link for review pages. The review pages use system fonts. Keep the router base in mind when serving the Pages build under a subdirectory.

| Path | Responsibility |
| --- | --- |
| /design-system | Catalog with a scoped Shell, interactive controls, feedback, motion and constrained preview widths |
| /ui | Frame owns local state and transitions. Landing starts the tree sequence |
| /ui/tree | Tree owns selection history, branch, list and search. MapView owns D3 transforms |
| /ui/person/$id | Profile reuses the inspector biography and links to immediate family |
| /ui/admin | What waits for the administrator, one sentence a line (`waiting.ts`). `Admin` in `Manage.tsx` is the shell of all five pages and checks the role |
| /ui/admin/proposals | Proposals that wait, decided ones, the table for export |
| /ui/admin/people | Readers, former readers, invitations |
| /ui/admin/records | Where records and the tree part, and what was put away |
| /ui/admin/storage | Whether the archive fits the free plan, in one sentence (`growth.ts`), the room that is taken and how fast it fills, what only Supabase can tell, and what happens beyond a limit |

To try moderation, add a fictional correction in the account screen, follow the admin link, approve it and open versions. Approval records the proposal without rewriting the genealogy. For invitations choose a person, create an invitation and follow its verification link. The demo code is public and has no security meaning. Leaving the UI parent or reloading clears session changes.

## Components

Use `src/design-system/kit.tsx` inside Shell. Use Link for navigation and Button for actions. Button defaults to a non-submitting control. Field and Select generate explicit labels. Tabs presents mutually exclusive filters as a named group with pressed states. Dialog uses native modal focus containment, Escape and focus return. The sheet variant uses the same semantics. Keep feedback close to the action with Status or use Toast for transient confirmations. Supply a persistent alternative for important errors.

Tailwind supplies the base layer. Scope local styles beneath `.folio`. Use forest for dark surfaces, paper for reading, sage for selected controls and copper for emphasis. Consume ink, base, rule and accent so the welcome surface can invert contrast. Use 4, 8, 16, 24 and 40 px spacing steps. Georgia with Times fallback sets headings, Arial sets controls and prose. Test Ukrainian Ґ, Є, І, Ї at phone widths. Portrait takes a stable numeric seed, accessible name and optional photo URL. Only pass an authorized local image URL. The default is an original SVG illustration with a per-instance clip path.

## Data and integration

`family.ts` is a synchronous mock gateway. Zod validates the generated records. IDs are stable, parents are directed from a child to up to two other IDs and dates are year precision. Biographies share fictional narrative motifs. Sources, recollections and events are synthetic. Unknown values should stay explicit. The in-memory provider in Frame is isolated from application session logic.

For integration introduce an authorized route loader and inject its validated family snapshot at the parent. Replace the module-level indices and layout with per-snapshot selectors. Resolve evidence and media through the authorized provider. Keep provenance, uncertainty, partial dates and living-person visibility separate from display strings. Validate unique IDs, missing endpoints and cycles before traversal. Enforce membership and roles on the server. Replace demo actions with separate permission-checked mutations only after authorization tests pass. Never promote the local role switch or training code into an access mechanism.

## Editing

- Each section of a person page opens its own form: save, cancel, delete, always words with an icon. `Act`, `SectionForm`, `Field` and `EditButton` are the only building blocks.
- A new child has two fields, father and mother (`RelativeParents`). The person it is added to stands in one, the other may stay empty and offers only people who can take that place. In the relative dialog save and cancel stay pinned to the bottom.
- Every change is a proposal in `family_change_requests` (`edit`, `relative`, `photo`, `portrait`, `removal`). The record stays as it is until an administrator approves, even when the administrator is the one who proposes. The proposal stands beside the record and can be approved there. `proposal.ts` owns the shapes; `Waiting` shows what waits and who proposed it.
- Photographs are added one at a time and need a description, a date and at least one event. A picture without an event can only be a portrait.
- Regional history is written only by the AI. No form asks for it; `Meanwhile` shows it below an event, parted by a stitched row and signed as the AI's text.
- An opened section grows to its height (`useSection`), and the page threads follow in the same frame (`Flow.follow`).
- Every portrait in the tree has one size (`radius` in `layout.ts`).
- Deleting hides a record (`hidden_records`); an administrator can bring it back.

## When the archive does not answer

- `outage/trouble.ts` is the only place that decides what happened, from a status, a code or a thrown error. What it does not know is `unknown`; nothing is guessed. Its words are in `words.ts`.
- `listening` (`watch.ts`) hears every answer on its way to the Supabase client. It also turns a 402, 540 or 544 on the way to sign-in into a 503, because otherwise the client would sign everybody out.
- Nothing read yet: `Outage` takes the place of the page. Something read already: it stays, and `Line` says it at the bottom. Both keep trying with growing pauses and go on by themselves.
- Beside a form: `Failed` and `Sending`. What was written stays in the form. Beside one part of a page: `Unread`.
- A missing page is `Gone`, an error in the code or a part of an older version is `Broken`.
- The reason and the way to Supabase are shown to an administrator, and to somebody unknown only as "if you keep the archive". A known relative does not see them.

## Graph and motion

The supplied pedigree has one focal descendant, four ancestor rings and 30 child-to-parent edges. D3 hierarchy and tree partition angular sectors with one 118-unit step per generation. linkRadial uses the same polar coordinates as the portraits. Filtering takes a subset of the existing geometry. It includes the selected person. Descendants of the youngest record contain only that person. The fixture has no shared ancestors or partner edges. For pedigree collapse, separate occurrence IDs from person IDs and reconcile repeated occurrences before presenting a general family graph.

D3 zoom owns one SVG group. React owns its contents. Near zoom adds dates. Keyboard users can use the searchable list and buttons. On phones the initial family view shows immediate relatives with an optional graph. The wide inspector scrolls independently. Use the shared turn and rise settings for movement. The welcome scene lazy-loads Three, caps pixel ratio at two and canvas resolution at 1560, stops after growth, and pauses while hidden or offscreen. The camera tracks the trunk as the engraved rings expand into the graph. Reduced motion skips the sequence. SVG remains available without WebGL.

## Verification

Run `npm run lint`, `npm run typecheck`, `npm test` and `npm run build:pages`. The tests in `scripts/family-ui.test.ts` cover the five rings including center, branch membership, dates, search, proposal deduplication and a 500-node geometry smoke test. This measures structural layout only. Reassess label density and rendering cost before displaying a larger dataset.

Check 320, 390, 820, 1280 and 1440 px widths. Verify keyboard access, unsupported WebGL, reduced motion, skip and replay, manual zoom followed by fit, profile navigation, empty search, demo moderation and absence of external requests. Keep local screenshots under the ignored `.tanstack` directory.

## Editing

- A pencil beside a heading opens its section, a camera sits on the edge of the portrait. Both have a name for readers of the screen. Save, cancel and remove stay words.
- One button above the events adds an event. Its kind is chosen after that.
- In `Happened` the list and the form take turns on one sheet, so nothing moves under the hand and nothing written is lost. "Інша подія" is always in sight and opens the same form with a name to fill in. One general line of help stands under the field, whatever is chosen.
- A ground is asked for only when the person has passed away, and a document may stand beside it. `family_person_passed` decides, and the database takes a document of the living only with a kind from `paper_kinds`. Contacts (`person_contacts`) are kept only for the living.
- A dialog is a sheet of the same paper with `Hem`, the cord that frames a page. Adding a relative starts from `Sprig`, a small tree with empty places.
- From person to person the words fade, and faces that are on both pages travel (`stroll.ts`). Someone who asked for less motion gets a plain change.
- What was refused is told to its author on the page it was about, for a month (`Answers`).
