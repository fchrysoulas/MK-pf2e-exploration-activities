# MK PF2e Exploration Activities

A small Foundry VTT module for **Foundry VTT v13** and the **Pathfinder Second Edition 7.12.x** system.

## What it does

When a user posts an owned PF2e **Action** that has the `exploration` trait:

1. The module identifies the actor that posted the action.
2. It removes any exploration Effect previously managed by this module.
3. It creates a new unlimited-duration PF2e Effect named `Exploration Activity: <name>`.
4. The Effect appears on the character and as a green icon on linked or synthetic tokens.
5. Posting the same activity again clears it by default.

The module uses the stable PF2e chat-message origin flag rather than modifying PF2e character-sheet HTML.

## Supported core activities

The module includes icon mappings for the PF2e v13 exploration-action folder:

- Avoid Notice
- Compose Missive
- Defend
- Detect Magic
- Follow the Expert
- Hustle
- Investigate
- Refocus
- Repeat a Spell
- Research
- Scout
- Search
- Sustain an Effect

Any other action carrying the `exploration` trait is also supported and receives a generic green magnifying-glass icon.

## Installation

Extract the folder:

`mk-pf2e-exploration-activities`

into:

`FoundryVTT/Data/modules/`

Then restart Foundry, enable the module in the PF2e world, and reload connected clients.

## Settings

- **Clicking the same activity clears it** — world setting, enabled by default.
- **Show activity notifications** — per-client setting, enabled by default.

## Macro/API access

The module exposes:

```js
game.modules.get("mk-pf2e-exploration-activities").api
```

Available functions:

```js
setActivity(actor, explorationActionItem)
clearActivity(actor)
getCurrentActivity(actor)
isExplorationAction(item)
getActivityIcon(item)
```

Example for the selected token:

```js
const actor = canvas.tokens.controlled[0]?.actor;
await game.modules
  .get("mk-pf2e-exploration-activities")
  .api
  .clearActivity(actor);
```

## Notes

- The specific green activity icons are loaded from Game-icons.net.
- A local green Game-icons.net magnifying-glass SVG is bundled as the fallback.
- Internet access is therefore recommended for the activity-specific icons.
- This initial release reacts to PF2e action chat cards. It does not alter PF2e's action macros or sheet templates.
