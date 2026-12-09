# Serene Waters

A silent, offline ASCII forest wallpaper for **Lively Wallpaper on Windows**.
No installation of JavaScript packages, build tools, fonts or network services is
required. All artwork is procedurally generated from printable ASCII characters.

## Install

1. Drag the supplied **SereneWaters.zip** onto Lively to import the complete
   wallpaper, including its controls and pause-event launch arguments.
2. Right-click the wallpaper in Lively's library and choose **Customise**.
3. In Lively's performance settings, enable pausing for fullscreen applications,
   and optionally when an application covers the desktop or on battery power.

You can open `index.html` directly in Edge or Chrome for a standalone preview.
You can also select it through Lively's **Add Wallpaper** file picker, keeping
the other files alongside it, but ZIP import is recommended so the supplied
`LivelyInfo.json` launch configuration is preserved.
There is no sound, mouse interaction, telemetry, download or external resource.

## Framing and controls

The default composition fits a single 2560-wide display, including 2560 x 1440
and 2560 x 1600. It also adapts to other sizes. Characters keep approximately
their natural proportions; the pond is not stretched to fill a wide screen.
Extra width reveals more cached forest on either side.

| Lively control | Default | Effect |
| --- | --- | --- |
| Scene size | 100% | 65-145%; smaller reveals more trees, larger crops closer |
| Horizontal position | 0 | Moves the clearing left/right |
| Vertical position | 0 | Moves the clearing up/down |
| Frame rate | 30 | 10-30 FPS maximum, snapped to the display refresh (see below) |
| Character glow | 30 | Subtle glow baked into the character cache |
| Water and breeze intensity | 60 | Flow speed, spray, leaves and foliage motion |
| Pond wildlife frequency | 45 | Fish/frog events and fireflies; zero also hides the dragonfly |
| Scene brightness | 100% | Adjusts the evening character palette |

Lively saves these settings per wallpaper/display. Use **Restore Default** after
updating the source if new controls do not appear. In a normal browser, settings
use their defaults; they are not saved outside Lively.

## Living scene

- A grey, layered stone cliff receding into the forest, with a narrowing upstream
  channel feeding the rock lip, waterfall, spray, foam and impact ripples.
- Opaque near-tree silhouettes hide the cliff behind trunks and foliage.
  Large bushes, mossy boulders and shoreline plants soften the cliff's base.
- A medium pond with moving highlights, tree/cascade reflections and lily pads.
- Occasional jumping fish, frog splashes and a hovering dragonfly.
- A deer cycles through grazing, looking up, ear/tail movements and drinking.
- Evening lighting with cool blue-violet shadows, warm foliage and muted silver water.
- Layered old trees with asymmetric, curving and occasionally forked roots, moss,
  ferns, falling leaves and faint drifting motes.
- Sparse amber-green fireflies drift and fade in and out near the pond and bushes.
  At most 12 are considered per frame, using the existing glyph atlas with no
  additional canvas, live blur or growing particle pool.
- Up to 180 leaf clusters sway in slow, travelling gusts along visible canopy and
  bush edges. The water and breeze intensity control adjusts their movement;
  zero stops the leaf sway. Opaque tree silhouettes remain fixed.

## Resource use and diagnostics

The forest and pond base are cached on a separate canvas. A reusable glyph atlas
includes the glow, avoiding live text layout and blur for each animated character.
Animation uses bounded pools (20 ripples, 3 pond animals), and a timer/rAF scheduler
targets 30 FPS rather than continuously polling at the monitor's refresh rate.

### Refresh-aligned frame pacing

A frame rate that does not divide the display refresh produces alternating short
and long frames, which reads as stutter or varying speed. This is common when
duplicating to a TV (often 50 Hz or 59.94 Hz) or when a laptop lowers its refresh
rate on battery. The wallpaper therefore measures the active refresh rate with a
short, bounded probe (at most 48 display callbacks) and renders on every Nth
refresh, choosing the smallest N that does not exceed the Frame rate setting:

| Display | Frame rate 30 becomes |
| --- | --- |
| 60 Hz / 59.94 Hz | every 2nd refresh, 30 / 29.97 FPS |
| 50 Hz | every 2nd refresh, 25 FPS |
| 24 Hz or 30 Hz | every refresh, 24 / 30 FPS |
| 144 Hz | every 5th refresh, 28.8 FPS |

The probe re-runs every 30 seconds, and after resize, resolution or screen
changes, visibility changes and Lively resume, so connecting a TV is detected
within about 30 seconds. Until the first measurement succeeds, or if callbacks
are too irregular to measure, the previous time-based 30 FPS pacing is used.
The scheduler wakes roughly one refresh early, so the coarser timers Windows may
use on battery do not miss the target refresh. Animation speed uses real elapsed
time, so the slightly lower frame rate on 50 Hz does not slow the scene.
The internal raster is capped at roughly 60,000 character cells regardless of
display DPI; the renderer deliberately does not multiply resolution by device
pixel ratio. Side trees are generated only on a framing/appearance change.
Leaf-cluster anchors are selected from visible, unoccluded foliage when that
cache is built, using a fixed pool of 180 records and a one-byte-per-cell mask
(roughly 60 KB maximum). Leaf sway needs no additional canvas or per-frame
forest rebuild.

The wallpaper cancels both its timer and animation callback when the document is
hidden or Lively sends `IsPaused: true`. Its simulation resumes without a
catch-up burst. `LivelyInfo.json` enables the documented `--pause-event true`
interface. Actual pause behaviour also depends on your Lively performance rules.

For a browser diagnostics overlay, open `index.html?stats=1`; it also shows the
measured refresh rate and refresh stride. For console-based
checks, `sereneWaters.getStats()` returns the settings, frame counts, average and
maximum recent JavaScript draw cost, active pools and estimated canvas storage.
The canvas estimate is **not total RAM or GPU memory**: browser/webview overhead
and driver copies are additional. FPS and CPU usage depend on hardware, display
refresh rate and Lively's browser engine. Use Windows Task Manager to measure the
wallpaper webview's actual CPU, GPU and memory use; draw milliseconds alone are
not a whole-process CPU measurement.

To reduce usage, first lower FPS to 20 or 15. Reducing intensity also reduces
animated spray/leaves; turning off wildlife removes occasional animal events.
Zooming out shows more characters and can increase cache size.

The host interfaces follow Lively's documentation:
- https://github.com/lively-community/lively/wiki/Web-Guide-IV-:-Interaction
- https://github.com/lively-community/lively/wiki/Web-Guide-V-:-System-Data

## Usage

You may use and modify this wallpaper for your own desktop. No third-party
artwork, fonts, libraries or audio is distributed with it.
