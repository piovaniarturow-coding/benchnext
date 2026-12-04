# BenchNext design system

## Direction

BenchNext is a minimal technical workbench for a refurbishment technician. Put the next action, its cost and its effect on the batch within the first scan of the screen. Use a restrained blue and slate palette. Reserve cyan for the recommended action and semantic colors for test outcomes.

## Structure

- Desktop uses a fixed navigation column, a slim toolbar and a fluid workbench.
- The batch header and tabs identify the active context.
- The overview leads with three compact measurements, then the next test and a recovery summary. Show the diagnostic queue immediately below.
- On narrow screens keep navigation reachable, stack large cards and let wide tables scroll inside their panels.
- The mobile diagnostic page keeps test instructions beside each control and reports the result in text.

## Visual tokens

- Light background `#eef2f8`, surface `#ffffff`, text `#111d32`, accent `#194fce`.
- Dark background `#0b111b`, surface `#111b2b`, text `#e6efff`, accent `#8eacff`.
- Use cyan sparingly on the recommendation panel. Keep fault, warning and pass statuses distinct and label them in text.
- Use technical monospace numerals for measurements and currencies. Use a native sans-serif for labels and prose.
- Use small corner radii and visible borders. Limit the grid treatment to the recommended test.

## Interaction

Use the native theme selector for System, Light or Dark. System follows the operating-system setting and stays responsive to changes. An explicit preference persists in the browser and syncs across the same origin. Keep keyboard focus visible and preserve form edits when switching theme. Display-test colors represent test signals and remain exact in either theme.

## OpenDesign handoff

Use this file as the design brief. For a functional reference, open the packaged workbench locally and use the example batch. Keep BenchNext's Italian and English strings and the existing application controls when revising the design. Use screenshots drawn from a demonstration workspace when sharing design references.
