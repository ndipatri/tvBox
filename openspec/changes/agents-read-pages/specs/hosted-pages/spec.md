## ADDED Requirements

### Requirement: The website gives a page's text files
`GET /api/pages/read?name=<page>` SHALL answer the page's files as `{ files: [{ path, bytes }] }`, and with `&file=<path>` one file's text, unchanged, as `{ path, text }`. It SHALL refuse a page or file that isn't there, a bad file name, a file over 48 KB, and one that isn't text.

#### Scenario: the website lists a page's files and reads one
- **GIVEN** the page `menu` with `index.html` and `data/soup.json`
- **WHEN** the website is asked to read `menu`, then `data/soup.json` on it
- **THEN** it gives both paths with their sizes, then the exact text of that file

#### Scenario: a file that can't be read as text is refused
- **GIVEN** the page `menu` with a photo and a file just over 48 KB
- **WHEN** the website is asked for each, for a file that isn't there, for `../filters.json`, and for a page that isn't there
- **THEN** each is refused, saying why, and nothing outside the page is given
