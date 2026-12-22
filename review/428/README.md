# Bloodmoor 428 gameplay comparison

This directory holds a source reference for selective ports into Build 330. The live entry point is still the repository root index.html. The reference omits binary assets, recordings, replay data and the full runtime vendor tree, so it cannot launch on its own.

## Review order

1. Start with dist/motion400/effort.js. Trace effortStep in dist/play.html and loadInjury in tissue.js. Look at how foot support, grip fatigue and injury alter recovery.
2. Follow createMotor through motor.js and footwork.js. Compare banked turns, changes of direction, hit recovery and getting up with the current fighter.
3. Check contact.js, continuity.js and hold.js together with motion399/arms.js for grip limits and crowded fights. Preserve the existing controls and validate both cameras.
4. Review the network pose format before moving any changes to multiplayer. Keep each proposed port separate and compare the same duel on both builds before merging.

Run `node review/428/tests/activation.mjs` from the repository root. This checks step-rate sensitivity, muscle activation and injury response. Replay checks require the omitted pose data.

To compare the main module locally, use `git diff --no-index --stat index.html review/428/dist/play.html`. Git returns status 1 when the files differ. Port selected changes to a separate branch. Merging this reference alone would leave gameplay unchanged.

## Paired source locations

| System | [Build 330](../../index.html) | [Build 428](dist/play.html) | What to compare |
| --- | --- | --- | --- |
| Foot placement | [5371](../../index.html#L5371) | [9234](dist/play.html#L9234) | Sole angle at contact and on banks |
| Weapon step | [8392](../../index.html#L8392) | [13021](dist/play.html#L13021) | Guidance through swing reversal |
| Fighter step | [9730](../../index.html#L9730) | [14639](dist/play.html#L14639) | Effort, support and fatigue before movement |
| Clash | [11220](../../index.html#L11220) | [16936](dist/play.html#L16936) | Follow the additional clashResponse path at line 17007 |
| Physical clash | [11705](../../index.html#L11705) | [17632](dist/play.html#L17632) | How sustained pressure feeds back into the held weapons |

GitHub may truncate large HTML files. Use the line numbers in an editor or run `git diff --no-index -U8 index.html review/428/dist/play.html` from the root to compare the actual source.

For the full game, use the [pinned 428 snapshot](https://github.com/misterpigger/Two-Worlds/tree/bloodmoor-428/bloodmoor). From that repository's root run `python3 -m http.server 8042 --bind 127.0.0.1 --directory bloodmoor/dist` and open [play.html](http://127.0.0.1:8042/play.html). Serve Build 330 from this repository's root on another port to isolate browser saves.
