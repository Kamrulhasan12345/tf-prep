# TF Prep

Term-final study notes, published as a static site on GitHub Pages. No build step: every file is served as-is.

Current term: **Level 2 Term 2** (term finals around May–June 2027).

| Subject | Folder | Course |
|---|---|---|
| Computer Architecture | [`2-2/ca/`](2-2/ca/) | CSE209 |
| Theory of Computation | [`2-2/toc/`](2-2/toc/) | CSE211 |
| Software Engineering | [`2-2/swe/`](2-2/swe/) | CSE213 |
| Signals and Linear Systems | [`2-2/sig/`](2-2/sig/) | CSE219 |
| Probability and Statistics | [`2-2/stat/`](2-2/stat/) | MATH243 |

Finished: [`2-1/`](2-1/) (DBMS CSE215, Electronic Circuits EEE263, DSA II CSE207, DLD CSE205, Advanced Calculus MATH241).

## Layout

```
tf-prep/
├── index.html          # landing page: current-term cards + links to finished terms
├── .nojekyll           # tells GitHub Pages to serve files untouched
├── 2-1/, 2-2/          # one folder per term (2-1 has its own index.html)
│   └── <subject>/      # one self-contained book per subject
│       ├── index.html  # the subject's home page
│       ├── assets/     # CSS/JS for that subject
│       └── <chapter dirs>/
└── docs/               # how to add and publish content
```

## Docs

- [Adding a subject](docs/adding-a-subject.md)
- [Adding chapters to an existing subject](docs/adding-chapters.md)
- [Publishing to GitHub Pages](docs/publishing.md)

## Preview locally

```sh
python3 -m http.server 8000   # then open http://localhost:8000
```
