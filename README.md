# Loaded

Personal macro tracker for iPhone. Plain HTML, CSS and JavaScript with no build step.

- `npm start` runs it at http://localhost:5178
- `npm test` runs the calculation and backup tests
- To publish, upload `index.html`, `styles.css`, `manifest.webmanifest`, `sw.js`, `js/`, `vendor/` and `icons/` to any HTTPS static host. Bump `VERSION` in `sw.js` with every release.

All data stays in the browser (IndexedDB). Online searches send only the search words or barcode to USDA FoodData Central and Open Food Facts (ODbL).
Built-in foods and My Spots portions are approximate reference values in `js/foods.js`.
