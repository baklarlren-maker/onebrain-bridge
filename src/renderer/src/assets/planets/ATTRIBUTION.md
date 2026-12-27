# Planetary Equirectangular Texture Attribution

The offline planetary maps bundled in this directory are derived from NASA spacecraft imagery and resized to `1024×512` for lightweight offline rendering in OneBrain Bridge (zero external network calls at runtime):

- **Earth (Blue Marble daylight, Black Marble night lights, MODIS clouds, ocean specular) & Moon (LRO)** — Public Domain NASA Visible Earth / LRO imagery as distributed by the MIT-licensed [Three.js](https://github.com/mrdoob/three.js) examples (`examples/textures/planets/`).
- **Mars, Jupiter, Saturn, Sun, Mercury, Venus, Uranus, Neptune** — [Solar System Scope Textures](https://www.solarsystemscope.com/textures/), based on NASA SDO / MESSENGER / Magellan / Viking / Voyager 2 / Cassini elevation & spacecraft imagery, licensed under **Creative Commons Attribution 4.0 International (CC BY 4.0)**.
- **Nearby Star Catalog (`src/renderer/src/components/cosmic/gaiaStars.ts`)** — Derived from **ESA Gaia Data Release 3 (Gaia DR3)** public astronomical catalog (parallax-derived 3D Cartesian light-year coordinates and `BP-RP` color temperature index within ~165 light-years of the Sun; CC BY-SA 3.0 IGO / ESA Gaia DPAC).
