# Hangar

A shared workspace for team projects, at https://ricohq.github.io/hangar/

- Projects with invite links and four roles (owner, admin, can edit, can view)
- File manager: folders, drag and drop, preview, star, move, rename, duplicate, trash and restore
- Docs that several people can edit at once, with fonts, sizes, colors, tables, images, checklists and export
- Whiteboards with 14 brushes, layers and blend modes, real erasing, fill, shapes, curves, symmetry, image edits and stylus pressure and tilt, all live
- Photo editor that opens and saves real PSD files: 62 tools, 17 adjustments, 110 filters, 27 blend modes, 10 layer styles, masks, smart objects, text, shapes and paths, content-aware fill, liquify, warps, actions and history
- Video and audio players with speed control, frame stepping, waveforms and comments pinned to a moment
- Voice and screen recording, tasks, chat, search, light and dark mode
- Installs as an app on phones and computers

## How it fits together

The site is a static React app served by GitHub Pages from the `docs` folder. Accounts, data, files and live updates are stored in the Lovable project "Hangar". The database and its access rules are described in `supabase/schema.sql`; make schema changes through Lovable. The key in `src/lib.ts` is the public one and is safe to publish.

## The photo editor

It lives in `src/photo` and loads only when someone opens a picture in it. The canvas is drawn with WebGL 2 and every adjustment, blend mode and filter is a small shader. Selections, healing, content-aware fill and object selection run in a background worker (`algo.ts`). PSD files are read and written with `ag-psd`; settings Photoshop has no place for are kept in the file's metadata, so nothing is lost between saves.

## Work on it

```
npm install
npm run dev
npm run build
```

To publish, run the build and commit the updated `docs` folder.

Fonts are under the SIL Open Font License. `ag-psd`, `gifenc` and `utif2` are under the MIT license.
