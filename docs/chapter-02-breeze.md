# Chapter 02 — Breeze: integrated upgrade

Integration base: main at 2c7ccfb (including the GPU fixes and the Brief wind-goal crash fix).
Both ZIPs derive from 218913b; their renderer and UI must not replace the integration base wholesale.

## Hai bản ZIP: điểm trội và phần được chọn

| Bản | Điểm trội khi đối chiếu mã và hình dựng | Tích hợp |
| --- | --- | --- |
| `overhaul-chapter-02-breeze (1).zip` | Đá biến thiên theo seed, đá chân, vật liệu rêu/địa y; bèo, hoa sen, lá/cuống cong và cánh hoa có hình khối; lặp cảnh vật bằng instancing. Có cổng hở qua hàng phao. | Toàn bộ nhóm hình cảnh vật này; cổng hở thêm vào Water Lab. |
| `overhaul-ripple-breeze-chapter.zip` | Cụm sậy/cỏ lá gấp và bông nến Typha có chuyển động từng thân; bụi cây trên đảo. Gameplay có gió biểu kiến, góc buồm/độ nghiêng, neo hai bóng và chuyển dây khi hợp bóng, khúc gỗ va chạm và tạo bóng gió động; UI/âm thanh hướng dẫn đầy đủ hơn. | Cây cụm/bụi cây; dùng bộ cơ chế, ba đồ chơi, cân bằng và chuỗi 9 màn của bản này làm nền thống nhất. |

Hai bộ thông số và hai thiết kế màn tương ứng không cộng chồng lên nhau: bản tích hợp dùng một hệ vật lý, một bộ đồ chơi và một chuỗi tiến trình. Hình cảnh vật từ (1) nhận vị trí/chuyển động từ hệ thống đó, tránh đồ trang trí tách rời va chạm hoặc vẽ trùng.

Archive SHA-256:

- `(1)`: `cdb9dccded752b859adf720a54518aedce8812eec2e89df7eb19811e6550fc1c`
- Other: `27eef99da357a0880e753f4649921912f7b92ec74687f9b71aac79740ce9e678`

## Selected architecture

- Wind simulation, three tools (vane, sail, drogue), oriented wind baffles, Venturi flow, dynamic timber collisions, anchor/merge links, new nine-level arc, parachutes, audio and UI come from overhaul-ripple-breeze-chapter.zip.
- Seeded stone/islet models, lily pads, lotus blossoms, detached leaves/petals and timber surfaces come from overhaul-chapter-02-breeze (1).zip. The scenery adapter drives these meshes from the integrated live water/wind/physics state.
- Reeds, Typha cattails and island shrubs use the other ZIP's models. Per-stalk aeroelastic motion is packed into a shared 3D batch; floating leaves/petals are excluded from that batch to avoid drawing them twice.
- Optional buoy gaps and drain boundaries from (1) are retained in the fifth Water Lab preset, Open Gate. Existing levels retain their closed boundaries unless they explicitly supply gaps/drain.
- Indexed instancing batches repeated scenery. Dynamic plant and scenery instance buffers rotate across three slots, aligned with the existing nonblocking fenced frame queue. No geometry, material, resolution or optical effect is removed.
- The original calm-water shader specialization, spatial water bins, instanced buoys, spectrum prewarm, actual float-filter probe, highp field samplers, explicit async fence flush and context recovery remain in place. New shoreline bins include the full warped shoreline support. Context restoration rebuilds the hybrid scenery resources.
- The Brief still narrows assist-kind wind separately from actual equipment; wind goals cannot dereference OBJECTS.wind.
- Save key/version and old level IDs are retained; new progression data is additive.

## Redesigned Nine-Level Arc (Levels 12–20)

| # | ID | Name | PvZ Role & Core Wind Twist | Unlock |
| - | -- | ---- | -------------------------- | ------ |
| 12 | `2-1` | **First Breath** (*Hơi thở đầu tiên*) | Introduction: waking ripple triggers western reed wave and morning breeze carrying Coral balls across the pond. | `vane` (Windbreak) |
| 13 | `2-2` | **Eye of the Gust** (*Mắt cơn gió*) | Inversion + counterplay: rhythmic eastward gusts push unguarded balls directly into **wrong-color** drains; deploy & angle `vane` to shelter and reorganize between fronts. | — |
| 14 | `2-3` | **Curved Throw** (*Đường cong của gió*) | Air–water coupling: brisk diagonal crosswind bends buoyant airborne toys along visible curved arcs around a river boulder and compact reed bed. | `sail` (Sailboat) |
| 15 | `2-4` | **Sky Regatta** (*Vũ hội cánh dù*) | Parachute set piece: 9 curated toys (including early `sail` and `vane` previews) descend on 3D 10-gore silk canopies with live drift-compensated drop rings; tap beside canopies to puff them onto targets or away from swaps. | 6th Toybox slot |
| 16 | `2-5` | **Tacking Home** (*Căng buồm ngược gió*) | Sailboat showcase + Venturi throat: strong headwind pins balls west; tack `sail` obliquely across twin granite pillars to sweep pairs upwind into eastern drains. | `drogue` (Drift Anchor) |
| 17 | `2-6` | **Boomerang Loop** (*Vòng xoáy hồi lưu*) | Recontextualization ("wrong-way push"): nudge Coral *away* from its southern drain into the clockwise stream carousel circling a central mossy islet. | — |
| 18 | `2-7` | **Gale Harbor** (*Vịnh bão tố*) | Drift Anchor showcase + mass trade-off: sustain storm whitecaps where Tier-1 balls skate uncontrollably; anchor, merge onto the tethered ball, then tap to cast off. | — |
| 19 | `2-8` | **Drifting Timber** (*Khúc gỗ trôi gió*) | Dynamic living topology: two loosely moored cedar driftwood logs drift and rotate in alternating lane gusts, sweeping moving glassy wind shadows across a twin-cove lagoon. | — |
| 20 | `2-9` | **Tempest & Stillness** (*Bão nổi rồi lặng*) | Original 3-lobe compass archipelago 4-movement finale (Prelude → Tradewinds → Crescendo + 2 gift chutes → 3.4 s storm-to-glass Exhale). Completely new geometry distinct from Level 11 (`Stillwater`). | — |

## Verification

- TypeScript and production build.
- 11 original levels: identical shared simulation state after 1,500 seeded ticks against 2c7ccfb (scripts/regression-check.mjs 2c7ccfb 11 --shared-schema). New dormant tool fields are omitted; every pre-existing body/air property and water-field byte is still compared.
- scripts/upgrade-check.mjs: actual sail thrust/displacement, placed windbreak field attenuation, two-ball anchor/release, consistent gate collision/render buoys and finite water/wind/body/log state on all nine new levels.
- scripts/render-check.mjs: randomized complete spatial-bin effect coverage, including warped shores, and bounded nonblocking fence semantics.
- scripts/brief-ui-check.mjs: real map → brief → play → pause → map, all 20 levels in Vietnamese/English on Chromium/WebKit. See gpu-qa/hybrid-ui-results.json.
- scripts/hybrid-render-check.mjs: all nine new environments with all three tools, full plant packing, both float-filter paths and deliberate context loss/restoration. See gpu-qa/hybrid-render-results.json.

Desktop WebKit and mobile viewport tests do not emulate the physical iPhone 8 GPU. These checks do not establish a device FPS number or prove every new level's three-star solution.
