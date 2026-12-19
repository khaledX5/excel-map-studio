# Excel Map Studio

Try it: https://khaledx5.github.io/excel-map-studio/

![Sales of 24 sample stores as 3D bars on a map of Texas](docs/screenshot.jpg)

Put the rows of an Excel file on a 3D map, filter them, style them and save the result.

- Reads `.xlsx` files and finds the latitude, longitude, label, size and color columns by itself. You can change each one.
- Filters every column by its header, plus one search box for all of them.
- Shows 3D bars or bubbles, with labels, values, bold text, and a color for each group or each single point.
- Keeps several named maps. Every change is saved, and a project can be saved to a file and opened again.
- Saves the map as PNG, JPEG or PDF with its name and legend.

Rows without a usable latitude and longitude are listed by their Excel row number. They are never dropped silently.

## Run it

```
npm install
npm run dev
npm test
```

Data stays on the computer. Only the background map is loaded from the internet (OpenFreeMap, OpenStreetMap data).
The sample stores and their sales are made up.
