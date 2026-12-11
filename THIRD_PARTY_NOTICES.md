# Runtime credits and notices

Required license texts are kept in `licenses/`. Historical implementation notes and asset authoring details are on `archive/development`.

- **fflate**: embedded decompression library; MIT, Arjun Barrett. See `licenses/fflate-MIT.txt`.
- **Fredoka Variable**: embedded font subsets; SIL Open Font License 1.1, Fredoka Project Authors. See `licenses/Fredoka-OFL.txt`.
- **Procedural toy assets**: baked from the project's Three.js models. The authoring pipeline is on `archive/development`; Three.js's MIT notice is retained in `licenses/Three-MIT.txt`.
- **Water implementation references and inherited code**: Evan Wallace's WebGL Water, WaterThreeJS and Clearwater. Their inherited notices remain in `licenses/WebGL-Water-MIT.txt`, `licenses/WaterThreeJS-MIT.txt` and `licenses/Clearwater-MIT.txt`.
- **Underwater artwork**: supplied with the original RIPPLE project; used as the refracted bed texture in `src/assets/stillwater.webp`. The generated toy thumbnails and sprite frames are included in `src/assets/toys.json`.
- **Game audio**: the embedded bank contains authored mixes of recordings credited below. The prior project records these sources as CC0 1.0; the synthesis, edits and mix pipeline are preserved on `archive/development`.

| Recording author | Source                                                                                                      |
| ---------------- | ----------------------------------------------------------------------------------------------------------- |
| bxyorna          | https://freesound.org/people/bxyorna/sounds/410335/                                                         |
| florianreichelt  | https://freesound.org/people/florianreichelt/sounds/683102/                                                 |
| vjoe1985         | https://freesound.org/people/vjoe1985/sounds/233975/                                                        |
| calebrankin      | https://freesound.org/people/calebrankin/sounds/529383/                                                     |
| avaol            | https://freesound.org/people/avaol/sounds/864772/                                                           |
| SamsterBirdies   | https://freesound.org/people/SamsterBirdies/sounds/745291/                                                  |
| alienistcog      | https://freesound.org/people/alienistcog/sounds/125790/                                                     |
| Anthousai        | https://freesound.org/people/Anthousai/sounds/448071/                                                       |
| Rudmer_Rotteveel | https://freesound.org/people/Rudmer_Rotteveel/sounds/700352/                                                |
| Archos           | https://freesound.org/people/Archos/sounds/433823/                                                          |
| LilMati          | https://freesound.org/people/LilMati/sounds/516866/                                                         |
| qubodup          | https://freesound.org/people/qubodup/sounds/210427/ and https://freesound.org/people/qubodup/sounds/210428/ |
| Sonicquinn       | https://freesound.org/people/Sonicquinn/sounds/528421/                                                      |
| lori.mortimer    | https://freesound.org/people/lori.mortimer/sounds/707618/                                                   |
| craigsmith       | https://freesound.org/people/craigsmith/sounds/438850/                                                      |

## Chapter 02 — Breeze

No third-party code, models, fonts or recordings were added for this chapter. Wind, parachute and chime audio are synthesised
at runtime with the Web Audio API (the pink-noise filter uses Paul Kellet's published coefficients). The wind-wave model,
fetch growth, wind shadow and shading are original implementations informed by the published literature on wind-generated
waves (Phillips, Miles) and real-time ocean rendering; no source code from those works is included. See `docs/chapter-02-breeze.md`.
