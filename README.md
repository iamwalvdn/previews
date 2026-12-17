# Previews

Klikbare ontwerpvoorbeelden voor klanten, gepubliceerd met GitHub Pages.
Eén map per klant; elke pagina is een eigen `index.html` (`/klant/`, `/klant/projecten/`).
Alle pagina's hebben `noindex` en `robots.txt` sluit zoekmachines uit.

## Een pagina bijwerken

1. Werk het ontwerp bij in Claude Design.
2. Zorg dat de `.dc.html`-bestanden van het canvas lokaal staan (bv. de map `ontwerp/` van de klant).
3. Draai:

   ```
   python3 _tools/export.py klant /pad/naar/ontwerp
   ```

4. Commit en push. GitHub Pages staat binnen een minuut live.

## Een pagina of klant toevoegen

- Nieuwe pagina: zet een regel in `<klant>/pages.json`, bijvoorbeeld `"projecten/index.html": "Projecten"`, en draai de export.
- Nieuwe klant: maak een map met een `pages.json` (titel, `blobs`-adres van het canvas, pagina's).
  Het `blobs`-adres is `https://<canvas-id>.frame.claudeusercontent.com`; afbeeldingen worden eenmalig naar `<klant>/assets/` gehaald.

Links tussen pagina's (`href="#"` in het ontwerp) moeten in het ontwerp naar de echte paden wijzen, zoals `/klant/projecten/`.
