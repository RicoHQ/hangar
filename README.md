# Hangar

A shared workspace for team projects, at https://ricohq.github.io/hangar/

- Projects with invite links and four roles (owner, admin, can edit, can view)
- File manager: folders, drag and drop, preview, star, move, rename, duplicate, trash and restore
- Docs that several people can edit at once, with fonts, sizes, colors, tables, images, checklists and export
- Whiteboards with 14 brushes, layers and blend modes, real erasing, fill, shapes, curves, symmetry, image edits and stylus pressure and tilt, all live
- Video and audio players with speed control, frame stepping, waveforms and comments pinned to a moment
- Voice and screen recording, tasks, chat, search, light and dark mode
- Installs as an app on phones and computers

## How it fits together

The site is a static React app served by GitHub Pages from the `docs` folder. Accounts, data, files and live updates are stored in the Lovable project "Hangar". The database and its access rules are described in `supabase/schema.sql`; make schema changes through Lovable. The key in `src/lib.ts` is the public one and is safe to publish.

## Work on it

```
npm install
npm run dev
npm run build
```

To publish, run the build and commit the updated `docs` folder.
