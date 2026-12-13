# Ferme Équestre L’Hacienda: website

French and Arabic website for the horse farm in Beni Tamou, Blida.
Live: https://samkwkwk.github.io/lhacienda-website/

Every change you save on GitHub rebuilds and republishes the site in about one minute
(see the **Actions** tab: a green tick means it is live).

## Edit the site (no tools needed, in the browser)

Open a file on GitHub, click the pencil icon, change the text, then click **Commit changes**.
Keep the quotes `"` and commas exactly as they are. If the site stops updating, the Actions tab
shows a red cross: undo your last change.

| What | File | Where |
|---|---|---|
| Prices | `content/site.json` | `prices` → change `amount` |
| Weekly hours | `content/site.json` | `hours` → `sat`, `sun` … `fri` |
| Holiday closing | `content/site.json` | `specialDays` |
| Ramadan hours | `content/site.json` | `ramadan` |
| Phone, WhatsApp, social links | `content/site.json` | top of the file |
| Photos | `static/photos/` + `content/site.json` | `photos` |
| French text | `content/fr.json` | |
| Arabic text | `content/ar.json` | |

### Change hours

```json
"hours": {
  "sat": [["08:00", "23:00"]],
  "fri": [["08:00", "12:30"], ["14:30", "24:00"]]
}
```

Each day is a list of `["open", "close"]`. Two pairs mean a break in the middle.
Write `24:00` for midnight. `[]` means closed all day. The "Open now" badge uses
Algiers time and updates by itself.

When the owner has checked the hours, set `"hoursConfirmed": true` to remove the
"to confirm by phone" note.

Closed on a holiday:

```json
"specialDays": [
  { "date": "2027-01-01", "hours": [] },
  { "date": "2027-07-05", "hours": [["14:00", "23:00"]] }
]
```

Ramadan (every day between the two dates, inclusive):

```json
"ramadan": { "start": "2027-02-08", "end": "2027-03-09", "hours": [["20:30", "24:00"]] }
```

### Change a price

```json
{ "id": "entry", "amount": 1000, "fr": "Entrée", "ar": "الدخول" }
```

Change only the number. The home page, the activity pages, the price tables and the
FAQ answers that quote prices (in `fr.json` and `ar.json`, search for the old number)
must say the same thing.

### Add photos

1. Use only the farm's own photos. Ask parents before showing a child's face.
2. Make each photo a WebP file about 1600px wide (free: https://squoosh.app).
3. On GitHub open `static/photos/`, click **Add file → Upload files**, upload, commit.
4. In `content/site.json`, find the photo in `photos` and write the file name:

```json
"hero": { "src": "hero.webp", "width": 1600, "height": 1067, ... }
```

`width` and `height` are the real size of the file in pixels. Until `src` is filled,
the site shows a labelled block that says which shot goes there.

Photo slots: `hero` (main horse photo), `entrance`, `horseClose`, `ride`, `families`,
`bikes`, `barbecue`, `grounds`, `rest`, `evening`, `event`, `staff`.

## Hidden until confirmed

Blocks with `"show": false` and a `[CONFIRM]` note are hidden on the site on purpose,
because the facts are not confirmed yet. Fill them in and set `"show": true`:

- Horses: names, breeds, temperament (`horses.horsesList`)
- Rides, pony rides, lessons: ages, duration, level, price (`horses.offers`)
- Safety rules (`horses.safety`)
- Activity details: ages, duration, days (`activities.items[].details`)
- Other activities: football, tennis, basketball, play area, pool, café (copy an item in `activities.items`)
- Event types: birthdays, school trips, company days (`events.types`)
- Parking and access (`contact.access`)
- FAQ: payment, pets, outside food (`contact.faq`)
- Instagram / Facebook figures (`home.socialStats`)
- Check that WhatsApp works on +213 560 02 32 67

## For developers

No dependencies. Node 22.

```bash
npm test        # open-now logic (Friday break, midnight, Ramadan, holidays)
npm run build   # writes dist/
```

`src/build.mjs` turns `content/*.json` into `dist/fr/…` and `dist/ar/…`.
`static/` is copied as is. The GitHub Action in `.github/workflows/deploy.yml` builds and
publishes to GitHub Pages. With a custom domain, change `siteUrl` and set `basePath` to `""`
in `content/site.json`.

### 3D horse page (`/fr/cheval-3d/`)
- Model: `static/assets/models/horse.glb`, the CC0 "Rigged Horse" (see `HORSE-LICENSE.md`), retextured and compressed with gltf-transform (meshopt).
- Code: `src/horse3d/main.js`. After editing it, run `npm install` once, then `npm run horse` to rebuild `static/assets/horse3d.js`.
- Background: `static/photos/blur-wide.webp` (computers) and `blur-tall.webp` (phones) are pre-blurred copies of the farm photos.
