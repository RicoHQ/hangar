# Hangar

A shared workspace for team projects, at https://ricohq.github.io/hangar/

- Projects with invite links and four roles (owner, admin, can edit, can view)
- File manager: six views, sorting, grouping, filters, labels, notes, custom icons and colors, quick look, bulk rename, exact-copy finder, trash and restore
- Document scanner: finds the page with the camera, takes the photo by itself, straightens it, clears shadows, reads the text (67 languages, on the device) and saves a searchable PDF, Word, text or pictures
- Scientific calculator: exact answers, integrals, complex numbers, equations, matrices, vectors, statistics, distributions, binary and hex, tables, units and constants
- Math solver: works out equations, systems, inequalities, derivatives, integrals, limits, matrices and word problems step by step
- Merge files: several files into one PDF, workbook, list, deck, document, database, graph, picture, sound, video, text file or zip
- Word documents (.docx, .odt, .rtf): pages, styles, lists, tables, comments, suggested changes, compare, contents list, letters from a list, PDF
- PDFs: mark up, fill in, sign, add text and pictures, reorder, split, merge, watermark, number, black out for good
- Spreadsheets (.xlsx, .ods, .csv and more), slides (.pptx), databases (.accdb, .mdb, SQLite) and a graphing calculator in 2D and 3D
- Code and text editor with colors for 100+ languages, previews and side-by-side compare
- Viewers for archives, 3D models, books, comics, mail, fonts, calendars, contacts, subtitles, maps and notebooks, and the bytes of anything else
- Cut and join sound and video
- Docs that several people can edit at once, with fonts, sizes, colors, tables, images, checklists and export
- Whiteboards with 14 brushes with adjustable hardness, layers and blend modes, real erasing, fill, shapes, curves, symmetry, image edits and stylus pressure and tilt, all live
- Photo editor that opens and saves real PSD files: 62 tools, 17 adjustments, 110 filters, 27 blend modes, 10 layer styles, masks, smart objects, text, shapes and paths, content-aware fill, liquify, warps, actions and history. Several people can edit one picture at the same time
- 3D editor: mesh modelling, box models for Minecraft, sculpting, texture layout and painting, materials, bones, animation, lights, pictures and video, slicing for 3D printers. Opens and saves Blockbench, GLB, OBJ, STL, 3MF and more. Several people can edit one model at the same time
- Video and audio players with speed control, frame stepping, waveforms and comments pinned to a moment
- Voice and screen recording, tasks, chat, search, light and dark mode
- Installs as an app on phones and computers

## How it fits together

The site is a static React app served by GitHub Pages from the `docs` folder. Accounts, data, files and live updates are stored in the Lovable project "Hangar". The database and its access rules are described in `supabase/schema.sql`; make schema changes through Lovable. The key in `src/lib.ts` is the public one and is safe to publish.

## The photo editor

It lives in `src/photo` and loads only when someone opens a picture in it. The canvas is drawn with WebGL 2 and every adjustment, blend mode and filter is a small shader. Selections, healing, content-aware fill and object selection run in a background worker (`algo.ts`). PSD files are read and written with `ag-psd`; settings Photoshop has no place for are kept in the file's metadata, so nothing is lost between saves.

Live editing is in `live.ts`. Settings are merged one by one (the newest change wins), pixels travel in 256 × 256 tiles that hold only what changed, and incoming work is also written into the undo steps, so undo only takes back your own changes. Large changes pass through the project's file storage for a few minutes.

## The 3D editor

It lives in `src/model` and loads only when someone edits a model. `geo.ts`, `ops.ts` and `solid.ts` hold the mesh tools (`three-mesh-bvh` finds what is under the pointer, `manifold-3d` joins and cuts solids), `brush.ts` sculpts and paints, `io.ts` reads and writes the file types and `slice.ts` makes G-code. A saved GLB is an ordinary one that opens anywhere; the editable project travels inside it.

Live editing is in `wire.ts`. Every change is a numbered entry per value, so everyone ends up with the same model in whatever order changes arrive.

## The other editors

Each lives in its own folder in `src` and loads only when a file needs it: `word`, `pdf`, `sheet`, `slides`, `db`, `graph`, `code`, `view` (viewers) `tools` (merging and cutting), `math` (the solver and calculator, with their own exact algebra engine) and `scan` (page finding, clean-up and text recognition with Tesseract). Files stay in their own format. Office files are kept as the original package, and only the parts that changed are rewritten. When two people save the same file, `office/file.ts` merges their changes.

## Work on it

```
npm install
npm run dev
npm run build
```

To publish, run the build and commit the updated `docs` folder.

Fonts are under the SIL Open Font License. The Access sort tables and the empty Access file in `src/db/data` come from Jackcess (Apache License 2.0). Databases run on SQLite through `sql.js` (MIT), and old Access files are read with `mdb-reader` (MIT). `ag-psd`, `gifenc`, `utif2`, `three`, `mathlive`, `@cantoo/pdf-lib`, `marked`, `fflate`, `libarchive.js`, CodeMirror and Tiptap are under the MIT license. `pdfjs-dist` and `@e965/xlsx` are under the Apache License 2.0, `mediabunny` is under the MPL 2.0, and `dompurify` is under the Apache License 2.0 or MPL 2.0.
