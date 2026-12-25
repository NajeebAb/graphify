# The photo-real tour (`/home3d`)

The 360° pictures in `public/tour/` are renders of the site's own showroom home: the cabinet geometry, sizes and colours
come from `public/js/3d/`, so what a visitor sees is what the designer draws. They are renders, not photographs of a
finished project, and the page says so.

Run everything from this folder. The big files it makes are ignored by git.

```sh
python3 -m venv venv && venv/bin/pip install bpy numpy pillow     # Blender as a Python module
mkdir -p gen full

# free (CC0) scans from Poly Haven
venv/bin/python fetch.py model 1k calathea_orbifolia_01 food_apple_01 lemon modern_arm_chair_01 pachira_aquatica_01 potted_plant_04 searsia_lucida wooden_cutting_board
venv/bin/python fetch.py tex 2k brown_leather herringbone_parquet knitted_fleece oak_veneer_01 poly_wool_herringbone rough_linen velour_velvet walnut_veneer_02
venv/bin/python fetch.py hdri 4k suburban_garden

npm --prefix ../.. run dev &              # the exporter opens the site (port 8888)
node export.cjs                           # home.glb + plan.json: the real geometry
venv/bin/python textures.py               # walnut in the company's colour, marble slabs, floor
venv/bin/python scene.py -- day           # home_day.blend
venv/bin/python scene.py -- evening       # home_evening.blend
venv/bin/python depth.py -- depth 512     # distance maps, used to walk from photo to photo -> public/tour/depth/
./batch.sh                                # all photos; hours on a CPU, can be stopped and started again
python3 publish.py                        # joins and compresses finished photos into public/tour/
python3 cards.py                          # still pictures for the home page
```

| File | What it does |
| --- | --- |
| `points.py` | Where the visitor can stand. Keep in step with `public/js/3d/tour-data.js`. |
| `scene.py` | Imports the geometry, gives every surface its real material, runs `furnish.py` and `lights.py`. |
| `furnish.py` | Sofa, cushions, curtains, rugs, clothes, plants, mirrors, taps, appliances. |
| `lights.py` | Sky, sun, lamps, LED strips, colour grading, render settings. |
| `pano.py` | One 360° photo: a sharp band around the horizon, smaller pictures for ceiling and floor. |
| `shots.py` | Ordinary camera views, for checking a corner quickly. |

## The designer's own pictures

`public/img/hero.webp` and `public/img/designs/*.webp` (6 kitchens, 4 TV units) are renders of the designer's presets.

```sh
node export-styles.cjs                    # styles/<preset>.glb and .json
venv/bin/python textures-styles.py        # colours, stones and floors for those presets
venv/bin/python style.py -- modern day out/modern.png 1200 800 256       # a kitchen
venv/bin/python style.py -- tv-walnut day out/tv-walnut.png 1200 800 256 # a TV unit (style-tv.py adds the living room)
```

The home page opens on the `modern` kitchen in eight of the company's door colours, `public/img/hero/<colour id>.webp`:

```sh
venv/bin/python hero-colours.py           # all eight, about 40 minutes on 4 cores
```

`export.cjs` and `export-styles.cjs` read the scene as it was before the live 3D got its own light (`createPalette` in
`kit.js`). To export again, check out commit `750449eb` in a separate worktree, run its dev server and export from there.

## Pictures and models for the live 3D

The live 3D on `/design` and `/home3d` uses lighter copies of the same scans:

| File | What it makes |
| --- | --- |
| `web-textures.py` | `public/img/tex/`: wood, stone, cloth and leather, with their reliefs. |
| `web-models.py` | `public/models/`: sofa, chairs, stools, plants, fruit. |
| `web-garden.py` | The garden seen through the windows. |

To change one photo of the tour, delete its files in `full/`, then run `batch.sh`, `publish.py` and `cards.py` again.
