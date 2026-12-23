<p align="center">
  <img src="./public/concept.svg" width="76" height="76" alt="">
</p>

<h1 align="center">Concept</h1>

<p align="center">
  An infinite canvas for sketching ideas, mapping user flows and designing databases.<br>
  Keep the diagram, the decisions behind it and the data model in one document.
</p>

<p align="center">
  <a href="https://concept.rhdevstudio.workers.dev/"><strong>Open Concept</strong></a> ·
  <a href="./Concept-Guide.md">User guide</a> ·
  <a href="#run-locally">Run locally</a> ·
  <a href="#keyboard-shortcuts">Shortcuts</a>
</p>

<p align="center"><sub>v1.0.0 &nbsp; · &nbsp; Svelte 5 &nbsp; · &nbsp; TypeScript &nbsp; · &nbsp; Vite &nbsp; · &nbsp; Offline-capable PWA</sub></p>

---

## Try a sign-in flow

What should happen when a sign-in code expires? Sketch the paths, record the decision and share the result.

1. Select **Choose a template → User flow** on the welcome screen. Press `Shift 1` to see the whole diagram.
2. Double-click a decision and label it **Is the code valid?** Press `Esc` to finish. Label the outcomes **Open dashboard** and **Try again**.
3. Press `K` to place a card. Select it and press `Space` to name it **Expired codes**. Press `Enter` to open it.
4. Write “Offer a new code when the old one expires.” Type `@` and select the decision to link the note back to the diagram.
5. Return to the canvas and press `⌘ K` or `Ctrl K`. Choose **Export document or page** to share a PNG or keep an editable `.concept` file.

> [!IMPORTANT]
> Concept saves documents in the current browser profile. Before changing devices, switching site addresses or clearing site data, go to **Settings → Storage & backup → Back up library**.

## Explore the canvas

| What you want to do | Where to start |
| --- | --- |
| Sketch over a screenshot | [Drawing tools](./Concept-Guide.md#draw-and-connect) · Import an image, highlight a detail and leave a sticky note. |
| Organize research | [Mind maps](./Concept-Guide.md#map-ideas) · Branch from a central question and attach quotes to topics. |
| Document design decisions | [Cards and stacks](./Concept-Guide.md#write-cards-and-stacks) · Group related notes and reference objects with `@`. |
| Model a database | [Database entities](./Concept-Guide.md#model-a-database) · Define columns, link keys and preview PostgreSQL output. |
| Reuse a layout | [Pages and templates](./Concept-Guide.md#organize-your-workspace) · Save a selection or an entire page as a template. |

<details>
<summary><strong>Example · Model users and sessions</strong></summary>

Press `D` to place a database entity. Double-click it, name it **users** and open **Quick input**. Enter one field per line.

```text
id uuid pk
email varchar(255) unique
created_at timestamp
```

Apply the changes. Create a second table named **sessions** and use **Quick input** again.

```text
id uuid pk
user_id uuid [ref: > users.id]
expires_at timestamp
```

Check that `sessions.user_id` points to `users.id`. Choose **Export document or page → Current page → PostgreSQL tables** and review the generated SQL and any warnings.

</details>

## Keyboard shortcuts

| Canvas | Key | Editing | Key |
| --- | --- | --- | --- |
| Select | `V` | Edit a label | Double-click |
| Pan temporarily | `Space` + drag | Finish a label | `Esc` |
| Fit all content | `Shift 1` | Add a child topic | `Tab` |
| Zoom to selection | `Shift 2` | Add a sibling topic | `Enter` |
| Add a card | `K` | Insert a card block | `/` |
| Add a stack | `Shift K` | Reference an object in a card | `@` |

Press `?` on the canvas to search shortcuts. The [keyboard reference](./Concept-Guide.md#keyboard-reference) covers more tools and editing commands.

## Save and share

| Goal | Format |
| --- | --- |
| Continue editing one document, including all pages | **Concept document** · `.concept` |
| Move documents, folders and saved templates together | **Back up library** · `Concept backup.concept` |
| Share an image or vector drawing | **PNG** or **SVG** |
| Inspect page or selection data | **Page JSON** |
| Review database definitions | **PostgreSQL tables** · `.sql` |

Use **Settings → Storage & backup → Import or restore** to open either kind of `.concept` file. Imports add copies, so restoring the same backup twice can create duplicates. Page JSON cannot be restored through this command.

[Backup and recovery](./Concept-Guide.md#save-export-and-restore) · [Offline use](./Concept-Guide.md#work-offline) · [Troubleshooting](./Concept-Guide.md#troubleshooting)

## Run locally

From the repository root, install dependencies and start Vite with Bun.

```sh
bun install
bun --bun run dev
```

Open the URL printed by Vite. Your local server and the hosted app have separate libraries. To bring existing projects into your local workspace, import a library backup.

### Build for offline use

```sh
bun --bun x vite build
bun cache.mjs
```

The second command generates the service worker. Serve `dist/` at the root of an HTTPS site. Open the production build online, wait for **Ready offline** in Settings, then disconnect and reopen it to check offline access. The development server skips service worker registration.

<details>
<summary><strong>Run the test suite with Node.js 24 and npm</strong></summary>

In a clean checkout, run the following commands.

```sh
npm ci
npm test
```

For storage changes, also import a backup into a fresh browser profile and check that pages, cards, references and templates survive the round trip.

</details>

---

<p align="center"><sub>Concept by RHDev Studio &nbsp; · &nbsp; <a href="./Concept-Guide.md">Read the full guide</a></sub></p>
