# flor-g.github.io

Personal site of Flora Gu: research, thoughts, projects, a résumé and a few
sound pieces, drawn as an ASCII file tree.

**Live:** <https://flor-g.github.io/>

## Reading it from a terminal

The whole site is also available as plain text and JSON, and the Thoughts
gachapon on the home page runs in a terminal:

```sh
curl https://flor-g.github.io/index.txt          # everything, as text
curl https://flor-g.github.io/index.json         # the same entries, as JSON
curl -O https://flor-g.github.io/gachapon.mjs && node gachapon.mjs
```

`gachapon.mjs` needs Node.js 18 or later. Options:

| Option | Effect |
|---|---|
| `--plain` | One line per event, with typed commands (`turn`, `pick 3`, `match`); for screen readers. Used automatically when the output is not a terminal. |
| `--still` | No animation. |
| `--site <url or folder>` | Read the pieces from another copy of the site, e.g. `--site .` in a checkout. |

## Layout

```
flor-g.github.io/
├── index.html                # home page
├── papers.html               # Research: generated from tools/templates/
├── projects.html             # Projects: generated from tools/templates/
├── writings.html             # Thoughts: generated from tools/templates/
├── reader.html               # shows one Markdown document inside the viewers
├── index.txt, index.json     # generated text and JSON versions of the site
├── gachapon.mjs              # the terminal game
├── resume.pdf
├── data/
│   ├── papers-data.js        # every listed paper, thought, project, drawing and sound
│   └── resume-data.js        # the résumé
├── materials/                # the documents themselves (Markdown, PDF, figures)
│   └── papers/  thesis/  thoughts/  projects/
├── js/                       # page scripts; site.js loads the one each page needs
├── css/styles.css
├── images/
└── tools/
    ├── build-text-index.mjs  # the build script
    └── templates/            # the template for the three document pages
```

The pages, `index.txt`, `index.json`, `gachapon.mjs` and `resume.pdf` stay at
the root because their addresses are linked from elsewhere.

## Editing

Content lives in `data/`, not in the HTML.

- **Add or update a piece:** put the file in `materials/` and add an entry to
  the right list in `data/papers-data.js` (`papersDocuments`,
  `casualWritingDocuments` or `projectDocuments`). An entry has a `title`, an
  `id` (used in links such as `papers.html?doc=<id>`), a `type`
  (`markdown`, `pdf` or `gdoc`), and a `modified` date (`YYYY-MM-DD`), which
  sets the order. Markdown and PDF entries give their file as `src`
  (`materials/…`); a Google Doc entry uses the Doc's id as its `id`. Optional: `shortTitle`
  for the menu, `repo` for a GitHub link, `parts` to group several documents
  under one entry. The comments at the top of each list explain the details.
- **Résumé:** edit `data/resume-data.js`. Links are written `[label](address)`.
- **Research, Projects and Thoughts pages:** edit
  `tools/templates/document-page.html`, not the generated pages.

Then rebuild:

```sh
node tools/build-text-index.mjs
```

This rewrites `index.txt`, `index.json`, the lists and résumé inside
`index.html`, the three document pages, and `gachapon.mjs`. It also stamps
every page with content-hash versions of the scripts and stylesheet (`?v=` and
an import map), so browsers fetch a file again exactly when it changes; never
edit those versions by hand.

`node tools/build-text-index.mjs --check` writes nothing and exits with 1 if
any generated file is out of date.

## Previewing locally

The scripts are ES modules and the reader fetches Markdown files, so the site
needs to be served rather than opened as a file:

```sh
python3 -m http.server 8000
```

Then open <http://localhost:8000/>. This server sends no caching headers, so
after editing a page, reload it with the cache bypassed (Shift-reload) if an
older copy appears.

There are no dependencies to install.

## License

MIT; see [LICENSE](LICENSE).
