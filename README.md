# Previews

Klikbare ontwerpvoorbeelden voor klanten, live op https://previews.iamwal.com (Cloudflare publiceert elke push naar `main`; zie `wrangler.jsonc`).
Eén map per klant; elke pagina is een eigen `index.html` (`/klant/`, `/klant/projecten/`).
Alle pagina's hebben `noindex` en `robots.txt` sluit zoekmachines uit.

## Een pagina bijwerken

1. Werk het ontwerp bij in Claude Design.
2. Zorg dat de bestanden uit `project/` van het canvas lokaal staan (`.dc.html` plus de stylesheets). Het script gebruikt Playwright.
3. Draai:

   ```
   node _tools/export.mjs klant /pad/naar/ontwerp
   ```

4. Commit en push naar `main`. Cloudflare zet het binnen een paar minuten live.

## Een pagina of klant toevoegen

- Nieuwe pagina: zet een regel in `<klant>/pages.json`, bijvoorbeeld `"projecten/index.html": "Projecten"`, en draai de export.
- Nieuwe klant: maak een map met een `pages.json` (titel, `blobs`-adres van het canvas, pagina's).
  Het `blobs`-adres is `https://<canvas-id>.frame.claudeusercontent.com`; afbeeldingen worden eenmalig naar `<klant>/assets/` gehaald.

Links tussen pagina's (`href="#"` in het ontwerp) moeten in het ontwerp naar de echte paden wijzen, zoals `/klant/projecten/`.

Bestanden die niet online mogen, staan in `.assetsignore`.
