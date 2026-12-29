# tdmedia.io

The website of TD Media (Trident Digital Media S.R.L.), served by GitHub Pages at https://tdmedia.io.

## What is where

| Path | What it is |
| --- | --- |
| `index.html`, `services/`, `team/`, `contact/` … | English pages |
| `ro/` | Romanian pages (`ro/servicii/`, `ro/studii-de-caz/` …) |
| `dental-marketing/`, `meta-ads-agency/` … | SEO landing pages (Romanian versions under `ro/`) |
| `book/`, `ro/book/` | Booking page for embeds and Meta lead forms (not indexed) |
| `assets/` | Images used by the site |
| `js/` | Page runtime (`dc.js`, Preact) and the booking calendar (`booking.js`) |
| `sitemap.xml`, `robots.txt`, `site.webmanifest`, `favicon*` | SEO and icons |
| `booking-worker/` | Cloudflare Worker that connects the calendar to GoHighLevel |
| `old-website/` | Files from the previous site, kept for reference |
| `CNAME`, `.nojekyll` | GitHub Pages settings (do not delete) |

## Booking

The calendar on the site calls the Cloudflare Worker `tdmedia-booking`, which reads open times from and books into the GoHighLevel calendar. The GoHighLevel token is stored only as the Cloudflare secret `GHL_TOKEN`; it is never in this repository.

## Tracking

Google Tag Manager `GTM-W5N889CF` runs on every page with Consent Mode v2. The cookie banner sends `td_consent_granted` or `td_consent_denied`, and a confirmed booking sends `booking_confirmed`.

## Editing

The pages are built from the TD Media design project and prerendered to static HTML, so search engines can read them. Edit the design and rebuild rather than editing these HTML files by hand.
