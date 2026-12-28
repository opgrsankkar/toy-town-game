# Notes

## Decided by Sankkar
- Name: Tuppenny Town. Market town. Always morning light. About 45 minutes a game.
- Pieces are a mixed bag (animals, vehicles, things), not one theme.
- Playful but quick: each moment is over in a second or two.
- Places are real, specific places with varied names ("Cranky's Yard", "Halfway to Mars"), never a trade good on a sign ("SEEDS", "JAM", "PICNIC").

- Full size: 40 places, 28 of them for sale, in ten streets. No choice of board in the lobby. The board is a soft square, which fits a tablet better than a circle.
- The camera moves in to follow the dice and the piece, as the digital versions of the old game do, and comes back out.

## For later, not now
- Bigger, chunkier shops and pieces, with less empty lawn in the middle.
- More going on: townsfolk, animals, more moving things round the edges.
- Softer, dusty faded-toy colours.
- Late afternoon and evening light exist in `src/board/stage.ts` but are not used.

## Speed, for later
The first players used a 2021 iPad, so this was put off. On an Intel UHD laptop chip the board runs at about 10 frames a second on high
(shadow pass 45 ms, cloth shading and 4x antialiasing about 70 ms, at 1920x1200). The town hardly moves, so the plan is:
- Draw the still town once at full quality into a picture with depth, and keep it. Draw it again only when a shop changes or the screen turns.
- Each frame, draw only the live things over it: pieces, dice, pennies, train, ducks, mill sails, birds.
- Give the live things their own small shadow map, laid over the still picture in the last pass.
- Make the cloth and wood textures in web workers while the town is being built, to shorten loading.
