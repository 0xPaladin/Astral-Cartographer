## Pointmap overview
A **Pointmap** is a site-level pointcrawl graph attached to any [Marker](https://github.com/0xPaladin/Fantasy-Map-Generator/wiki/Markers). It lets you zoom in from the geographic map to a network of locations (**points**) and connections (**routes**) — useful for dungeons, ruined cities, mountain passes, swamps, or multi-site complexes.

Pointmaps are stored directly on their marker inside the `.map` file. Creating a pointmap automatically **locks** the marker so regenerating markers will not overwrite your work.

## Opening the Pointmap Editor
You can open a marker's pointmap from two places:
* **Marker Editor**: click the marker on the map, then click the **Pointmap** (`sitemap`) button in the bottom toolbar. The button stays highlighted when the marker already has a pointmap.
* **Markers Overview**: click the **Pointmap** (`sitemap`) icon in a marker's row.

## Points
Points represent rooms, landmarks, camps, hazards, or encounters inside the site.
* **Adding points**: switch to **Add Point** and click anywhere on the canvas, or double-click empty canvas while in **Select** mode.
* **Arranging**: in **Select** mode, drag points to move them around the canvas. Pan and zoom the canvas with the mouse wheel and drag.
* **Point properties**:
  * **Name**, **Icon** (from the [Icons](https://github.com/Azgaar/Fantasy-Map-Generator/wiki/Icons) picker), and **Color**
  * **Tags**: comma-separated labels such as `entrance`, `camp`, or `hazard`
  * **Hidden**: marks the point as GM-only (omitted in **Player View**)
  * **Visited**: adds a green checkmark badge to track exploration progress
  * **Notes**: free-text descriptions, read-aloud text, or encounter details
* **Deleting**: select a point and press <kbd>Delete</kbd>/<kbd>Backspace</kbd> or click the trash button. Deleting a point also removes its connected routes.

## Routes
Routes connect two points and carry traversal metadata.
* **Connecting points**: switch to **Connect** mode and click a starting point then a destination point, or click **Connect** in a point's inspector.
* **Status**:
  * **Open** — solid line, passable in travel checks and visible to players
  * **Hidden** — dashed line, omitted in **Player View** and excluded from default travel checks
  * **Locked** — crimson line with a padlock badge, excluded from default travel checks
* **One-way & Reverse**: toggle **One-way** for directed passages (chutes, one-way portals, river currents) and click **Reverse** to flip direction.
* **Difficulty & Condition**: preset tier (`Trivial`, `Easy`, `Moderate`, `Hard`, `Extreme`) plus a free-text **Condition / Check** field (e.g. `DC 15 Climb`, `Iron Key`).
* **Travel Time**: numeric duration using the pointmap's default time unit (`Minutes`, `Hours`, `Watches (4h)`, or `Days`) or a per-route unit override.
* **Curve**: parallel routes between the same two points automatically curve apart; adjust the **Curve** slider in the route inspector at any time.

## Nested pointmaps
Any point inside a pointmap can hold its own **Sub-Pointmap**, allowing multi-level sites (for example, *Region Marker → Ruined Keep → Sunken Crypt → Catacombs*).
* **Creating or entering**: select a point and click **Add Pointmap** / **Open Pointmap** in the inspector, or double-click a mapped point (marked with a purple graph badge) in **Select** mode.
* **Breadcrumbs**: when viewing a nested level, a breadcrumb bar above the canvas shows the full path and lets you jump back up with **← Up** or by clicking any ancestor level.
* **Removing a sub-pointmap**: clicking the trash button in the top toolbar removes only the currently viewed sub-pointmap and returns you to its parent.

## Toolbar tools & exports
* **Labels**: toggles midpoint time and difficulty badges on routes.
* **Player View**: hides all `Hidden` points and `Hidden` routes (and steps back out if you are currently inside a hidden ancestor point).
* **Fit**: centers and scales the visible graph to the canvas.
* **Travel Check** (overview inspector): pick **From** and **To** points to find the shortest passable route and total travel time across `Open` routes.
* **SVG / MD**: exports the active level as a standalone `.svg` diagram, or exports the entire recursive pointcrawl (all nested levels) as a `.md` Markdown document.
