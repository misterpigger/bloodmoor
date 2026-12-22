# Bloodmoor: hand-off plan (written after Build 246)

For the next Claude picking this up. Read `CLAUDE.md` first (house rules at "## House rules", then the notes for Builds 241–246, which are the current state). This file is the work list, in the order the player wants it. Delete items as they ship; keep the file until it is empty.

## Who you are working for and how
- The player directs and plays; he doesn't code. His benchmark is Half Sword. He judges by playing and by pictures, and he is blunt: "done but not done well" is his usual complaint. Do fewer things per build and finish them. Don't do side work he didn't ask for.
- Every build: branch from `origin/main`, next `const BUILD`, a note in `CLAUDE.md`, measure or render what you changed, run the smoke test (12 lines of `nan 0, mxBad 0` and `no page errors`), privacy grep, commit as `misterpigger <misterpigger@users.noreply.github.com>`, fast-forward merge to `main`, push. Never force-push. Send him pictures of anything visual.
- Before every commit, run the privacy check the player set up (search the files you're committing for his email, name, town and any local machine paths; it must find nothing). The exact pattern is not written in this public repo on purpose: ask him for it, or build it from what he tells you. Never write those words into any committed file, including inside a search pattern.
- Don't bring back anything on the rejected list without asking: motes, footprints, scanned rocks, haycocks, tabards in team modes, fight commentary, physical gait, jointed body by default, parchments, the hole-drop descent, a dark fade between floors, painted crypt stone canvases, proud wall blocks, talking to people with E, starting with a candle, the camera fill light, the scanned china jug, and the six Build 243 weapons (see item 6). Don't change the camera or aim without asking.
- Mechanics that trip people up: a `//` comment added inside one of `index.html`'s long lines comments out the rest of the line (use `/* */`); never toggle `visible` on lights; one headless browser job at a time; renders with many heavy meshes run the browser out of memory; foreground commands time out at about two minutes, so run the smoke test in the background.

## Test tools
`tools/lab/` holds the scratch scripts used through Build 246 (copied as they were; not tidied). They import `./harness.mjs`, which serves the repo two levels up (`BM_ROOT=` overrides, `INDEX=` picks another html). They need `node_modules` with `playwright` and `three` reachable from `tools/` (see `tools/package.json`); the copy was **not** re-run from its new place, so expect to fix a path or two first.
- `smoke.mjs` every mode. `desc236.mjs` five crypt floors. `bad.mjs` (`S0=` seed start) counts crypt floors with a doorway shut off. `pitup.mjs` falls into the dug-out hall. `trap246.mjs` walks onto the floor trap. `tbl.mjs` shoves tables.
- `cryptshot.mjs` renders the crypt: `Q='&ckinds=plain&shape=oct' SCN='clear,lamp,k_plain' OUT=dir TAG=x`. Scenes `k_<kind>`, `start`, `trap`, `trapopen`, `pitv`, `sunkb`; suffix `:fp` or `:d x_y_z_tx_ty_tz` (camera and target relative to the player). URL switches: `?cdepth=N ?sunk ?sv=0..3 ?shape=oct|under ?ckinds= ?ctraps=pit|swing|spikes|blade ?noarc`.
- Combat: `duel.mjs` (bot v bot: hit speed, damage, hit gap), `handle.mjs` (scripted player cuts at a dummy per weapon), `strip.mjs` (a film strip of a fight from the side), `fightp.mjs` (player v live bot), `react.mjs`, `stab.mjs`, `armcheck.mjs`-style scripts. `look.mjs` and `wshow.mjs` for close-ups of fighters and weapons.

## The work, in order

### State after Build 291 (one night's run through this list; the player had not yet played any of it)
- 287: a struck bot reels the way the blow went, on his feet; no more sliding in a squat (`hit287.mjs`). Still open under "hits connect": what the *striker's* blade and body do in the frames after contact, and sound, were looked at and left.
- 288: a committed cut follows through instead of springing back to point ahead (`swing288.mjs`). Found and not changed: from the close camera a right-to-left cut ends hidden behind the player's own body; the hands end a cut at the middle of the body, not at the far hip (`FT_H` is only 10 cm). Both need his call.
- 289: the lower room, galleries, the turnkey's room. Not done: rooms joined at angles (needs doors off a cell's centre lines), a raised dais, the "intentional placement" pass over `odd`/`rubble`/`stoolC`/`onTable`.
- 290: a light fall is caught on a hand or knee and got up from in about 1.5 s (`rise290.mjs`).
- 291: the six pulled weapons rebuilt and **sent to him as pictures; still out of play until he says yes** (`wrow291.mjs`).
- 292: cudgel (now a studded club) and billhook rebuilt again after his look at the pictures, rust toned down; crypt doorways off the middle of walls, a dais at a gallery's blind end, clutter gathered in a corner. Still not done: passages that bend or meet walls at an angle; the hands ending a cut at the far hip (blocked by the pommel meeting the body: needs more hip turn). The six weapons are **still waiting on his yes**.
- 293 (after his clip, Pit, arming sword): he didn't like 288's follow-through, so it is off (`?follow` brings it back); he was "Exhausted" after ~13 s of swinging because every step's small cost stopped the wind coming back at all; Build 279's close-quarters change hadn't helped (measured: at 0.85 m a thrust did 2 damage either way). Now one-handed swords stab close in from the hip (2 → 17), rushing bots stop at measure instead of running into you, and passages bend (a dog-leg where the two doorways sit at different places along their walls; about two a floor). Still open: chops close in are weak (half their damage at 1.1 m); passages are still square to the walls (no diagonals).
- 294: the arcade no longer stands across the door you arrive by on each floor; no roof prop over a dug floor.
- 295: the six rebuilt weapons are back in play (loot, crypt, armoury). The player then asked for the open list one item a build: close-in cuts, cuts through to the far hip, bot footwork, multiplayer check, sound check, crypt layout, Gothic harness and helmets, hair, house textures. Close camera and gravel are fine as they are.
- 296: close-in cuts (hands drawn in with a man within 1.25 m; haft blows count): chops at 0.85 m about doubled. Crawlways removed after his clip. Bent passages no longer read as a low roof beside their legs.
- 297: a cut carried across and low finishes at the far hip with the point down and across and the hips turned (follows the aim; not 288 follow-through).
- 298: bots step in with the blow and back out after (strikes moving in ~10% → 35–55%).
- 299: multiplayer test runs again (every mode ok, no errors); two trap sounds that never played fixed; Music and Effects volume sliders, music default 4 dB quieter (it sat 13 dB over the fight).
- 300: about half of the bent crypt passages run across at 45° between short stubs (rooms joined at odd angles).
- 301: Gothic harness and helmets reviewed: no skin at the jaw under the sallet or between the pauldron lames, closer mail skirt.
- 302: lit house windows are leaded panes with firelight behind, not flat orange slabs.
- 303: two new heads of hair, a tonsure and a pageboy with a fringe.
- 304: great helm rebuilt as a riveted helm (lapped plates, ridge, sight only in front, latten cross); bots heave chest lids open as a player does; garb extract.py fixed. Draped folds tried, not shipped (needs a belted, posed drape).
- 305: draped folds: every garment re-draped with cloth that buckles (low compression) and spare cloth (grown rest size round the belt, in the skirt, down the forearms); belts fitted to the finished garment.
- 306: skirts are cloth: a lattice of verlet nodes sprung to the garment, kept out of the legs, driving the skirt in the shader
- 307: skirt cloth (306) off by default, the player found it wrong; ?cloth turns it on
- 308: garments back to Build 304 (before the 305 re-drape), the player's call
- 309: bot temper after hits, skirts drape over a raised knee, crypt tables set square
- 310: Build 305 draped garments back (with the raised-knee drape)
- 311: deep flesh cuts slow the blade more
- 312: Pit edge: a foot on the boards holds you, a body draped over the edge stays on
- 313: recorded CC0 ambience beds and calls replace the synthesized birds, owl, crows, drone, rain, creaks and thunder
- 314: ambience quieter and rarer (no drip loop); blood on a blade where it went in
- 315: crypt slanted passages mitred (no vault ends through walls), string course; clashes sound by weapon weight and material, sparks streak with a flash; cast-off blood from a bloody blade
- 316: sparks few and small, blade blood band and cast-off off, no duel theme, arena without birds and with a crowd that does not sing, recorded splats and gurgles
- 317: clash ring removed (the "cooking pot" bonk)
- 318: upright on the move (run lean 17→9°, head no longer looks at the ground)
- 319: sprinting only forward (side-step and backpedal instead of a turned or reversed run), fists pump close in when running.
- 320: real sideways gallop and backpedal at running speed (no turned or reversed run clip), fist-run arms pump at the ribs, chest up (upper back no longer rounded past the skeleton).
- 321: the sideways run is a low defensive slide (step out, close in, always a foot down) instead of a hop.
- 322: physical fighter stage 1 (test switch): slides along walls, keeps up at low frame rates, no falls while a new body settles, tilt judged against the animation, the sword no longer shakes itself apart in the hand.
- 323: the forward run is worked out from a phase (feet land under the body, heel to knee height, no straight-legged reach), for every fighter; the clip no longer drives the run.
- 324: run feet plant and push off (heel strike, flat stance, heel rise about the toe, no skid at touchdown, stance foot out of the ground); ?pf swings with the classic weapon handling (the physical weapon was slow and sloshy)
- 325: walk from a phase (heel-toe roll, straight stance leg, no heel flick); physical fighter: upper body drawn near the animation, elbows bend as animated, arms ignore the other body, standing anchor (hits land again)
- 326: Build 325 taken back (walk and physical-fighter arm changes made things worse); index.html is Build 324's.
- 327: Physics on: legs solved with the animation's knee bend, gripping elbows likewise, the physics offset eased in (no jitter); the balance catch is a knee bend, not a full squat.

### 1. (done in Build 247) Build 246 checked; the crypt is dark again, floors are the wall stone, chests and coffins are loose things, traps only where people could walk round them
- Still to ask the player: whether the two pits being lethal (with the automatic edge catch) is what he wants in the crypt.
- The test harness now runs from `tools/lab` (it needs `tools/node_modules`: a symlink to a folder with `playwright` and `three` works; it's in `.gitignore`).

### 2. Combat: "night and day" beside Half Sword (the big one)
He agreed all four of these are wrong, and added "use real proportions". Work one at a time, each with before/after numbers and a film strip (`strip.mjs`) sent to him.
1. **Swings follow the hand.** The weapon still reads as steered by a spring, not carried by a body. Measure hand lag and how the blade trails the aim through a full cut for each weapon class; look at the shoulder and hip turn (`swTw`, Build 114) and weight shift (Build 212) during the cut in a strip, because the arms do most of the work on screen now.
2. **Hits connect.** Build 241 made contact precise (p50 1.7 cm off the skin). What's still missing is the moment after: the blade stopping in or dragging through, the body giving where it was struck, the sound. Compare a strip of one clean cut to the chest against his Half Sword clips.
3. **Enemy behaviour.** Bots land mostly slow contacts and reset the same way every exchange. Look at measure, feints, follow-ups after a landed hit, and what they do when hurt (`painT`, Build 230; `stabReact`, Build 243).
4. **Footwork and body.** Feet under a moving fight: stepping into a cut, recovering, not sliding. `lean3.mjs` and `strip.mjs` from the side.
- "Real proportions": check weapon lengths and masses against real ones (`WEAPONS` `len`, `WMASS`), the fighter's height and limb lengths (`FSCALE` 1.07, about 1.74 m in stance), and reach at which each weapon lands. Ask him what looked wrong if this doesn't find it.
- `FIRM` (Build 243) and `stabReact` were never looked at in motion. Do that first; they're part of this.
- Done in Build 248: bots chain two or three blows in a run (`A.chain`), the hips turn with the shoulders in a committed cut (`_hpTw`); weapon and body proportions were checked against real ones and left. Next: look at the player's own swing from his camera (`strip.mjs` with `window.__human`), the moment after a hit lands, and footwork.

### 3. Rooms, second pass ("in major need of improvement")
Build 246 added rotundas, undercrofts, candle wheels and flagstone floors. Still to do, from his free-camera recording of a Half Sword level (described in the Build 242 note):
- Rooms at different heights: steps down into a room, a raised dais, a gallery. `cryptGround`, `cryptCeil`, `cryptWall` and the way-finding all have to know (the dug-out hall, `c.sunk`, is the worked example).
- Long rooms and rooms joined at angles, so a floor stops reading as a grid of cells 15.5 m apart (`cryptPlan`).
- A marked key room: when the gate is locked, the turnkey's room should look like his (a table, his lamp, keys on a board).
- "Make sure the things that are placed are somewhat intentional": go through each room kind and each helper that scatters (`odd`, `rubble`, `stoolC`, `onTable`, `leanPlanks`, `propLadder`) and make every piece belong to something: against a wall, at a table, in a group. The reach check at the end of `buildCrypt` catches blocked doors but not clutter in the middle of a walkway.
- Everything movable: chests, coffins, floor skulls, the outer stones of rubble heaps, leaning planks, the barrow and the propped ladder are loose since Build 247. Still fixed: the stone altar, slab, tomb chest and niche coffins, the ossuary wall, wall sconces, the inner stones of rubble heaps, candle drifts.

### 4. The character: "close, needs a slight polish" in shape and movement (not the skin)
- Shape: look at the bare body and the shirt in the crypt's stance from his camera (`look.mjs`); shoulders, neck, waist and how the shirt hangs (its flared hem and bagged body have been on the open list since Build 237).
- Movement: the idle and walk as seen from behind in the crypt, the stance (Build 200), arms when carrying the lantern.
- New hair shapes and draped tunic folds need the offline tools (`tools/mh/garb`, Blender's Python module, not installed in the cloud container).

### 5. Getting up (done in Builds 247 and 290)
(Build 247: face down and already up on the hands or knees skips most of the first two stages.) Build 246 shortens it by damage taken. He also asked for "depending on how you fell or stumbled": a stumble caught on hands and knees should skip the push-up stage and the roll altogether. Look at `startRise` (stages P, A, B, C and `roll`).

### 6. The six pulled weapons (rebuilt in Build 291; waiting on his yes)
Cudgel, hayfork, billhook, rusted sword, knightly sword, gilt mace (Build 243; defs and makers still in the file, out of all loot). Rebuild each from the proper parts (`bladeP`, `crossP`, `hiltP`, `flatBlade`, the lathed hafts) to the standard of the Build 168 swords, render them with `wshow.mjs` (`IDX` 12–17 in `YARD_W`), and **send him pictures before putting any back in play**.

### 7. Smaller things carried over
- Clothes: more poor and fancy options; poor cloth, barred cloth, the fur collar and the narrowed rayed stripes have never been checked in a render.
- The grave robbers' breach and daylight blood decals, also never seen in a render.
- `tools/net.mjs` (two browsers) hasn't been run since Build 226, and `die()`, loot and the crypt have changed since. Run it before the next multiplayer-facing change.
- Bots still open chest lids the old way.

### Later (his words, not yet)
A castle to explore the way the crypt is explored, after the crypt is right. The physical fighter stays its own switch in Options.
- 328: Person-like mouse test; off elbow swivel capped at 12 rad/s (flips −70%), feet ease off a lock and on stopping (no snap), physics: a fall is cancelled if he's back over his feet.
- 329: Test switches ?calm (body follows swings less) for the player to try with ?pf and &tret=.85&brk=320.
- 330: off arm no longer shakes at the edge of the aim box; calmer body and less blade overshoot by default; sleeves, hems and belts refitted, creases on all cloth; filmic grade, flame glow per map, steel and mail neutral, even skin tone. Next: ChatGPT's branch (bundle not received yet), axe/greatsword off arm, forest on the Road, faces and beards, crypt levels.
- 332 (`next/`, trial): the two versions of the game combined. The main page is still Build 330 until the player has played it and said yes.
- 333 (`next/`): duels no longer always full harness and longswords; blows through armour are felt.
