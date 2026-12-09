# Sources and asset provenance

The user supplied both ZIP archives. Revision 2 adapts `ripple-physics-game-development.zip` (B) and reuses artwork from `develop-ripple-physics-puzzle.zip` (A).

- Shared game engine, procedural audio, game data and prior implementation: B.
- `src/art/stillwater.webp`: A supplied underwater art; originally AI-generated according to A's documentation. Used as the refracted bed texture in Revision 2.
- Other WebP files in `src/art/`: supplied A object illustrations for UI / Canvas2D compatibility mode.
- Offline WebGL2 renderer and compatibility renderer: custom implementation in `offline/renderer.js`, reading the shared B water data. Mesh toys are procedural. No new third-party binary assets were fetched.
- Prior B sources and claims about external reference repositories are preserved in `docs/original-b/SOURCES.md` for historical context; no new remote repository clone or license verification was completed in this revision.
- A license notices are preserved in `licenses-from-A/`. The original Vite client has its existing dependency manifest; the standalone file needs no third-party runtime packages. System fonts are used in the standalone client.

Commercial redistribution rights for user-supplied artwork should be confirmed before public release.
