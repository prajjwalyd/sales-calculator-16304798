# Sales Summary 16304798

This single-page application fetches and parses `data.csv` from the project root, computes the sum of the `sales` column, and displays the total inside the element with ID `total-sales`.

Features:
- Page title set to: "Sales Summary 16304798"
- Loads Bootstrap 5 from jsDelivr CDN for professional styling
- Uses native Fetch API and pure JavaScript for CSV parsing (per instructions)
- Shows raw floating-point total (no forced rounding) in `#total-sales`

How it works:
1. Open `index.html` in a browser or serve the folder with a static server.
2. The app fetches `./data.csv`, parses it with `text.split('\n').map(row => row.split(','))`.
3. It sums the second column (sales) and displays the result in `#total-sales`.

Files:
- index.html — Main HTML page (includes Bootstrap from jsDelivr)
- style.css — Minor custom styles
- script.js — Fetch/parse logic and UI update
- data.csv — Source data (already in repo root)
- README.md — This file
- LICENSE — MIT

Notes:
- No external JavaScript libraries are used. All parsing and processing use built-in browser APIs.
