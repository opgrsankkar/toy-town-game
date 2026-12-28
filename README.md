# Tuppenny Town

A property-trading party game in a handmade toy town, for two to eight players. A
tablet in the middle of the table shows the board; every phone is a controller.
The server decides everything, so a phone or tablet can drop out and come back.

- `src/shared` – the town, the rules, and the messages. Rules never touch the network or the screen.
- `src/server` – rooms, saving, the door (passphrase and invite), limits.
- `src/art` – everything you see, made in code: cloth, wood, shops, pieces, lettering.
- `src/board` – the tablet. `src/phone` – the phone. `src/ui` – what they share, sounds included.
- `src/sprites` – pictures of the 3D pieces and shops for the phones, taken by `tools/sprites.mjs`. Take them again after changing the art.
- `NOTES.md` – decisions, ideas kept for later, and the plan for making it faster.

Nothing is installed on the host; Node runs in a container.

```sh
tools/box npm ci            # once
tools/box npm test          # rules and server
tools/try.sh                # build and run on http://127.0.0.1:5188 with a throwaway passphrase
node tools/play.mjs out     # a real game with a tablet and four phones, photographed
node tools/scenes.mjs data out all    # set moments: lobby, buying, bidding, the end…
```

Settings: `TOWN_KEY` (passphrase) or `TOWN_OPEN=yes` (no passphrase; anyone may
come in), `DATA_DIR`, `PORT`. With neither of the first two, the server refuses to
start. `INSECURE_COOKIE=1` is only for testing without HTTPS.
