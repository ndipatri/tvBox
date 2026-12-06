## MODIFIED Requirements

### Requirement: A filter can show a website instead of tags
A filter SHALL have either "any of" tags (and optionally "except" tags) or a website, `{ "url": …, "refreshMinutes": … }`, never both. Like any filter, it may have days and times or none (then it plays only when picked under Play). The address SHALL start with `http://` or `https://` and be at most 2000 characters; `refreshMinutes` SHALL be a whole number from 1 to 1440, and 1 when left out. The box SHALL skip a filter that breaks these, logged once like any bad filter, and the website SHALL refuse to save one.

#### Scenario: a website filter is usable
- **GIVEN** `filters.json` holding Weather: the website `https://example.com/weather`, refreshed every 5 minutes, every day from 07:00 to 09:00
- **WHEN** the box reads the filters
- **THEN** Weather is usable, showing that address, refreshed every 5 minutes
- **AND** it is scheduled at 8 AM on Dec 7, 2026

#### Scenario: a filter with both tags and a website is skipped
- **GIVEN** `filters.json` holding Both (any of `christmas`, and the website `https://example.com`), then Party
- **WHEN** the box reads the filters
- **THEN** the filters are just Party
- **AND** `ERROR: Ignoring filter 1 (Both): a filter shows tags or a website, not both.` is logged once

#### Scenario: a website filter with a bad address or refresh is skipped
- **GIVEN** website filters with the address `ftp://example.com`, the address `example.com`, an address of 2001 characters, `refreshMinutes` 0, and `refreshMinutes` 1.5
- **WHEN** the box reads each
- **THEN** each is skipped and logged, naming the filter and what's wrong
- **AND** one with no `refreshMinutes` is usable, refreshed every minute
