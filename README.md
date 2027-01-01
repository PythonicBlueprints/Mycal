# MyCal

A calorie and macro diary for Indian and world food. It runs in the browser, works on phones, and needs no account.

- **Indian food first:** more than 300 foods in household measures (roti, katori, plate, glass). Search accepts Hindi and regional names and loose spelling: `dahi`, `chhole`, `bindi`, `idly`.
- **Barcode scanner:** reads a pack with the camera, a photo or a typed number and shows calories, protein, carbs, fat and fibre. If a product is not listed, photograph its nutrition table (or type it in) once and the app remembers it. The photo is read on the phone and never uploaded; always compare the numbers with the pack.
- **Grams or millilitres:** follows the pack. Drinks labelled per 100 ml are logged in ml or litres, everything else in g or kg.
- **Extra ghee, oil or butter** can be added to any dish by the teaspoon.
- **Goals, a weekly view, and backup and restore.**
- **Installable and works offline**, apart from looking up a new barcode.

## Run it

```bash
npm install
```

```bash
npm run dev
```

`npm test` runs the tests. `npm run build` writes a static site to `dist/` that any web host can serve. Phones only allow the live camera on `https://` pages.

## Where the numbers come from

- **Regional Indian dishes** (`src/data/indian.txt`, 501 dishes in 18 regions) are calculated, not guessed: each has a typical recipe in `tools/indian-recipes.txt`, and the values come from USDA raw-ingredient data in `tools/ingredients.txt`, divided by an estimated cooked weight. A few Indian ingredients missing from USDA use the closest match, named in that file. To change or add a dish, edit the recipe and run `python3 tools/indian.py`.
- **Everyday foods** (`src/data/foods.txt`) and **other world dishes** (`src/data/world.txt`) are hand-written estimates for typical recipes, not laboratory values. A test checks that calories agree with the macros. 133 Indian dishes in `foods.txt` were checked against recipe calculations: the typical difference was 7%, and the 26 that differed by more than 15% were moved halfway to the calculated value.
- **About 1,475 more foods** (`src/data/usda.txt`), including some world dishes, use published values from the US Department of Agriculture's [FoodData Central](https://fdc.nal.usda.gov/) (Food and Nutrient Database for Dietary Studies 2021-2023, public domain). They describe foods as eaten in the United States. Names were shortened, and the veg, egg and non-veg marks were added by this project, not by USDA.
- For 117 world dishes covered by both, the hand-written estimate was typically 11% away from the USDA figure, and about a quarter were more than 20% away. The app uses the USDA figure for those.
- **Suggested calorie goals** follow the ICMR-National Institute of Nutrition 2020 method for Indian adults ([official note](https://www.nin.res.in/rdabook/brief_note.pdf)): FAO/WHO/UNU resting energy, lowered twice by 5%, times an activity level of 1.4, 1.8 or 2.3. The ±400 kcal for losing or gaining, the minimums and the 50/20/30 split are this app's own choices.
- **Packaged foods** come from [Open Food Facts](https://world.openfoodfacts.org), a volunteer-run database under the [Open Database License](https://opendatacommons.org/licenses/odbl/1-0/). Looking up a barcode sends that number to Open Food Facts.

The diary is stored only in the browser (`localStorage`). It does not sync between devices.

## Hosting

Every push to `main` tests, builds and publishes the app to GitHub Pages (`.github/workflows/deploy.yml`). This needs **Settings → Pages → Source** set to **GitHub Actions** once.

## Label reader

`src/lib/reader.worker.ts` runs PaddleOCR's PP-OCRv4 mobile models (Apache-2.0) in the browser with ONNX Runtime Web (MIT). The files, about 20 MB, are downloaded on first use only. `onnxruntime-web` is pinned to 1.18.0 because later versions need shared memory that iPhones may refuse.
