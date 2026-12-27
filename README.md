# ssheet

[![build](https://github.com/Wowo10/spritesheeter/actions/workflows/build.yml/badge.svg?branch=main)](https://github.com/Wowo10/spritesheeter/actions/workflows/build.yml)
[![tests](https://github.com/Wowo10/spritesheeter/actions/workflows/test.yml/badge.svg?branch=main)](https://github.com/Wowo10/spritesheeter/actions/workflows/test.yml)

A browser tool that renders retro, 90s-RTS-style unit sprite sheets from 3D. It builds a procedural humanoid, or loads your own model, poses it through a set of animations, and renders every frame from 5 directions. The frames are downsampled into crisp pixel art on a fixed palette with team colours. You export a PNG sheet and a JSON atlas that your game can read.

## Quick start

```sh
npm install
npm run dev       # open the URL Vite prints
```

Other scripts:

| Command | What it does |
|---------|--------------|
| `npm run build` | Type-checks and builds a static site into `dist/` |
| `npm run preview` | Serves the built `dist/` |
| `npm test` | Runs the unit tests (Vitest) |
| `npm run insert_goatcounter -- <code>` | After `build`, writes your [GoatCounter](https://www.goatcounter.com/) code (the `yourname` in `yourname.goatcounter.com`) into `dist/index.html` in place of the `__GOATCOUNTER_CODE__` placeholder. Without it the placeholder stays and analytics is off. |
| `npm run insert_links -- <ko-fi name> <github user>` | After `build`, writes your Ko-fi and GitHub accounts into `dist/index.html` in place of the `__KOFI_ACCOUNT__` and `__GITHUB_ACCOUNT__` placeholders. This shows the **☕ ko-fi** and **⭐ github** buttons under **🎮 playground**. The GitHub value can also be `user/repo`. Pass `-` to leave a button hidden. Without it both buttons stay hidden. |

## The interface

- **Left:** a 3D preview of the unit. Turn on **View → sprite camera** to look through the camera the sprites are rendered with.
- **Right, top:** the selected animation playing in all 8 directions, as it will look in game.
- **Right, below that:** the unit's [portrait](#portrait).
- **Right, below that:** the whole sprite sheet, and under it the [effects sheet](#effects).
- **Control panel:** every setting. The sheet re-renders as soon as you change something.

Drag the divider to resize the panels. Double-click it to reset.

### Unit

Pick a **type**: `humanoid`, `beast` (four-legged animals, see [Beasts](#beasts)), `mounted` (a humanoid riding a beast, see [Mounted units](#mounted-units)), `vehicle` (siege engines, see [Vehicles](#vehicles)) `building` (houses, towers and halls, see [Buildings](#buildings)), `landmark` (a windmill, mine, portal and other one-of-a-kind buildings, see [Landmarks](#landmarks)), `tower` (defensive towers that shoot, see [Towers](#towers)) or `obstacle` (trees, campfires, crates, monuments and other map props, see [Obstacles](#obstacles)).

Pick a **preset** (villager, swordsman, axeman, spearman, archer, crossbowman, knight, champion, crusher, skirmisher, bomber, musketeer, necromancer, executioner, assassin, king, plagueDoctor, cook, fisherman, berserker, duelist, shieldbearer, worker, militia, mage, warlock, priest, shaman, guard, brute, pirate, monk, ghost, zombie, skeleton, golem, mummy, insectoid, hunchback, dwarf, ogre, demon, angel, samurai, druid, jester, cowboy) or **🎲 randomize**. Typing a **seed** gives a repeatable random unit. You can then tweak:

- **Body:** height, bulk, head size, torso, shoulders, arm and leg proportions
- **Gear:** headgear (cap, full helm, horned or Viking helm, hood, pirate tricorn or bandana, wizard's hat, crown, straw hat, feathered cap, chef's hat), a face accessory (an eyepatch) that goes with any headgear, a beard (moustache, goatee, full or long) in the hair colour, which hangs out below a full helm, teeth (orc tusks or fangs, hidden by a full helm or mask), ears (pointed or long goblin ears; a full helm or hood hides them), hair style, armour (none, leather, chain, plate or a robe), cape, and an item in each hand (swords, sabres, a practice sword, axes, hammers, a warhammer, a flail, a cleaver, daggers (which stab), a bone club, a pirate hook, polearms (spear, halberd, lance, trident, glaive, war banner), tools (pickaxe, shovel, sickle, frying pan, pitchfork, broom, rake, shepherd's crook, fishing rod; the blunt poles, banner and staff swing to whack rather than thrust), torch, staff, a magic orb, floating skull, lantern or open spellbook glowing in the magic colour, round, kite, tower, buckler or wooden board shields, bow, crossbow, two-handed weapons (greatsword, maul, greataxe, a slim katana, a scythe that reaps low), thrown ones (javelin, bomb, throwing axe), which leave the hand as they're thrown, another drawn by the end of the attack, and firearms (musket, flintlock pistol), which flash and smoke at the muzzle as they fire). A bow, a musket or a two-handed weapon takes both hands. A crossbow takes one: the other hand keeps what it holds, or steadies the crossbow if it's empty.
- **More headgear:** helmets (kettle hat, bascinet, great helm, sallet, barbute, morion, centurion, spartan, kabuto, pickelhaube, gladiator, winged, skull, dragon), cloth and hats (turban, fez, jester cap, beret, top hat, bowler, cowboy hat, sombrero, conical hat, ushanka, nightcap, headband, kerchief, wimple, executioner's hood, a hood thrown back, executioner's cap), ceremonial (mitre, nemes, circlet, tiara, halo, war bonnet, druid's antlers, flower crown) and pelts and trophies (wolf pelt, bear hood, lion hood, deer skull, a pot). The closed helms and the executioner's hood cover the face like a full helm; the turban, ushanka, kerchief, wimple, nemes and pelt hoods cover the ears.
- **More faces:** masks (skull, tribal, domino, oni, porcelain, gas mask, beak, veil, ninja wrap, plague mask, bandages; all but the domino hide the mouth), marks (tattoos, freckles, glowing runes, blush, stitches, cracks) and extras (nose ring, pipe, cigar, a gem on the brow, and a glowing visor that, like the eyepatch, shows over any helm).
- **More beards, teeth, ears and hair:** braided, forked, mutton chops, stubble, handlebar, Fu Manchu, chinstrap, pointed, mighty, beaded and tentacle beards; a single tusk, sabre fangs; elf and droopy ears; tied (ponytail, topknot, chonmage, bun, twin buns, a braid, pigtails, temple braids), loose (spiky, wild mane, bob, pompadour, cornrows, fringe, side shave), shaved (tonsure) and magic hair (flaming, smoking, floating, crystal in the magic colour, snakes).
- **horns:** ram, demon, unicorn, antlers or antennae, through any headgear but a closed helm
- **Worn on the body:** **shoulders** (pauldrons, spiked pauldrons, fur mantle, skulls, epaulettes, a parrot), **chest** (tabard, sash, bandolier, tooth necklace, holy symbol, apron, breastplate), **waist** (pouches, potions, kilt, loincloth, fur skirt, scabbard, keys), **arms** (bracers, bandages, an iron gauntlet on the right, an iron prosthetic left forearm), **legs** (a peg leg on the right, fur boots, sandals, bare feet), **back** (quiver, backpack, bedroll, sword, shield, firewood, sack, alchemist's tanks, sashimono banner), **wings** (angel, bat, insect, fairy; they don't flap) and **tail** (demon, cat, lizard, fox)
- **More armour:** scale, brigandine, hide, gambeson, samurai, ornate, rags, a monk's habit, bone
- **Colours:** skin (creature skins too: bone, stone, scales, red, tan, green), cloth, metal, hair, magic glow and cape. Every colour comes from a palette ramp.
- **Body:** besides `normal` and `ghost` (below): `skeleton` (bare bones, ribs showing where there's no armour), `golem` (stone, big fists, cracks glowing in the magic colour), `mummy` (wrapped in bandages), `fourArms` (a second, empty-handed pair of arms that moves with the first) and `hunchback` (stooped right over, a lumpy hump on the back, the head thrust forward). A rider keeps its body, except a ghost, which rides as `normal`.
- **Undead:**
  - **gait:** `walk`, `float` (hovers off the ground with the legs dangling) or `shamble` (lurches along dragging one leg, arms held out)
  - **body:** `normal`, or `ghost` (no legs; the body trails off into a wisp, and it fades away when it dies)
  - **opacity:** below 1 the sprite is drawn see-through as a dither pattern that shimmers between frames. Glowing colours (magic, eyes) stay more solid.
  - **glowing eyes:** eyes in the magic colour
  - **ground shadow:** a dark blob under the unit, which shrinks as the unit rises; it makes floating units readable

### Beasts

With **type** set to `beast`, the unit is a four-legged animal, or a spider. Presets: wolf, hound, warhound, hellhound, ghostWolf, bear, boar, lion, panther, horse, rat, crocodile, lizard, dragon, griffin, salamander, fox, sheep, cow, direRat, spider, widow. **🎲 randomize** varies one of the basic body plans. You can then tweak:

- **spider:** swaps the four legs for eight, with a big abdomen marked in the mane/spikes colour, a cluster of eyes and fangs. It walks in two alternating sets of four, raises its front legs to strike and threaten, and dies on its back with its legs curled. Ears, horns, the tail and wings are left off. **🎲 randomize** never rolls one
- **Body:** size, bulk, body length and depth, leg length, neck, head, snout (or a hooked **beak**) and tail
- **sprawl:** `0` puts the legs straight under the body (dogs, bears); `1` splays them out to the sides (lizards, crocodiles). Sprawled beasts swing their body side to side as they walk, and roll onto their backs when they die.
- **Features:** ears (pointed, floppy, round), horns or tusks, and a back of mane, spikes, a bristly ridge, or a horse's crest along the neck
- **barding:** the team-coloured gear that shows whose beast it is: a collar, a saddle cloth, or armour plates over a team-coloured skirt
- **wings:** `bat` (membrane between finger bones) or `feathered`, with their size and colour. Grounded beasts keep them folded along their sides and spread them to bite, roar and snarl.
- **flying:** with wings, the beast stays in the air the whole time, flapping once per loop, its legs tucked up and its tail streaming behind. It drops to the ground when it dies. Turn on **ground shadow** so it reads as airborne. Spread wings are wide, so flying beasts look best at 48 px or larger.
- **Colours:** hide, belly, mane/spikes, metal and magic
- **magic breath:** the beast spits its spell in `cast` and breathes a steady stream of it in `channel`
- **opacity, glowing eyes, ground shadow:** as for humanoids. A see-through beast fades away when it dies.

Beasts fill the same sheet rows as humanoids, apart from the extra spells: `attack` is a bite, `cast` is a roar (or spitting the spell, with magic breath), `death` keels over, `channel` is a snarling crouch (or the breath stream), `hit` is a yelp and recoil, `run` is a gallop (or a fast scramble for sprawled beasts), `work` digs with the front paws, `carry` plods along with packs on its back, and `taunt` rears up pawing the air (sprawled beasts snap and lash the tail instead; winged ones spread their wings). `decay` rots the body to a skeleton, leaving the horns, tusks, beak and any metal barding. Long beasts like crocodiles nearly fill a 32 px frame; use 48 px or larger to give them room.

### Mounted units

With **type** set to `mounted`, a humanoid rides a beast. Presets: knight (with a lance, on an armoured horse), wolfRider (an orc on a big wolf), griffinRider (a spearman on a flying griffin), horseArcher, lizardRider, boarRider, bearRider, dragonRider, ghostRider (a ghostly knight on a ghost wolf). **🎲 randomize** puts a random humanoid on a random horse, wolf, bear, boar or lion.

The **Rider** and **Mount** folders each start with a preset, to put any humanoid preset on any beast preset, followed by the usual controls for that unit. A few things are fixed by riding:

- The rider always sits the same way, so it has no gait, body, opacity or shadow controls.
- The mount always wears a seat: its **barding** is `saddle` or `armor`.
- The mount sets the opacity of the whole unit, and casts the only ground shadow. A ghost wolf makes its rider see-through too.
- Spells, and the effects sheet, use the rider's **magic color**.

The rider sits astride the saddle, knees out over the mount's flanks; on a low mount like a lizard, the legs stretch out forward instead. It moves with the mount, leaning forward when it rears. Each row plays a mount animation and a rider animation together:

| Row | Mount | Rider |
|-----|-------|-------|
| `idle` | idle | idle |
| `walk`, `carry` | walk, carry (with packs) | sits still, bobbing with the saddle |
| `run` | run | leans forward |
| `attack` | walks on | attacks with what it holds |
| `cast`, `channel` | stands | casts, channels |
| `hit` | flinches | flinches |
| `work` | digs | sits still |
| `taunt` | rears | shakes its weapon overhead |
| `death` | keels over | is thrown off and lands on the ground beside it |
| `decay` | rots to a skeleton | rots to a skeleton beside it |

A rider on its mount is far taller than a unit on foot, so switching to `mounted` raises the **frameSize** to 64 px. A wolf rider fits in 48 px.

### Vehicles

With **type** set to `vehicle`, the unit is a wheeled siege engine, without a crew. Presets: ram, catapult, ballista, flamethrower, cannon. **🎲 randomize** varies one of them. You can then tweak:

- **weapon:** what the frame carries:
  - `ram`: an iron-headed log hung on ropes from two A-frames
  - `catapult`: a throwing arm on a torsion axle, its cup holding a stone, with a winch at the back
  - `ballista`: a giant crossbow on a post, loaded with a javelin
  - `flamethrower`: a tank with a pump lever and a nozzle ending in a beast's head
  - `cannon`: an iron barrel on a wooden carriage, with a pile of cannonballs at the back
- **Frame:** size, length and width, wheels per side (1–3) and their size
- **roof:** a peaked roof of hides over the deck. Only the ram and flamethrower get one; it would be in the way of a throwing arm or a bow.
- **banner:** a flag on a pole at a back corner
- **Colours:** wood, metal, roof and flag (team by default), and the flamethrower's **flame color** (also the cannon's muzzle flash)

Vehicles fill the same rows as units:

| Row | Vehicle |
|-----|---------|
| `idle` | stands still, the flag stirring; a flamethrower keeps a pilot light burning |
| `walk`, `carry` | rolls along, jolting, the wheels turning a quarter turn per loop |
| `run` | rolls twice as fast |
| `attack`, `cast` | fires: the ram swings back and strikes; the catapult's arm whips up against its crossbar and is winched back down; the ballista looses and is wound back; the flamethrower pumps out a burst of fire; the cannon flashes and smokes, recoils, and is rolled forward and reloaded from its pile |
| `channel` | a flamethrower pours out a steady stream; anything else stands ready |
| `hit` | jolts and shudders |
| `work` | stands still |
| `taunt` | waves its flag; a flamethrower spurts fire |
| `death` | breaks down: the wheels on one side give way and it tips onto the ground, the flag pole falling |
| `decay` | the wreck burns out: the timbers scorch, then are thinner, charred beams; cloth, rope and leather burn away, and the metal fittings are left |

The wheels have four spokes, so a quarter turn per loop repeats seamlessly. To keep them from skidding, move a walking vehicle about 0.4 of a wheel's height per loop.

The stone, javelin and cannonball a catapult, ballista or cannon shoots are on the [effects sheet](#effects). Vehicles are long, so switching to `vehicle` raises the **frameSize** to 64 px.

### Buildings

With **type** set to `building`, the unit is a house, hall or keep; a crypt, spire or ziggurat of the undead; an orc hide tent or spiked fort; an elven hall under leaves; a crystal-topped shell; a dwarven stronghold in the rock; a desert house under an onion dome; a snowed-in nordic longhouse; or a demon spire over lava. Buildings have **no presets**: every one is put together from random blocks, laid out by its **seed**. 🎲 **randomize** or a new seed gives a new building; the same seed always gives the same one.

A main block goes down first, its front door facing the camera in the `S` column. More blocks are built flush against it and against each other: lower annexes along the walls, and narrow towers a storey taller at the corners. They never overlap, and the whole footprint stays small enough for a 128 px frame at the default **pixels / unit**. Each block gets a roof: a `gable` (two slopes and a ridge), a `hip` (sloping on all four sides, steep on towers), `flat` (behind a crenellated parapet), a tall `spire`, a `dome`, `stepped` tiers with a burning altar on top, `broken` (a gable fallen in, rafters showing), `hide` (a tent of skins, poles crossing out of the top), `leaf` (a crown of foliage) `crystal` (a glowing crystal floating and turning over a flat cap), `slab` (heavy courses of stone), `onion` (a swelling dome drawn to a point) or `steep` (a tall gable). You can then steer it:

- **style:** picking one brings its colours and trimmings for the seed, which you can then change one by one, and sets the roof back to `mixed`. The style decides what `mixed` roofs pick, the shape of the windows, how it goes up in `build` and what comes out of its chimneys:

  | style | `mixed` roofs | windows | `build` | chimneys | trimmings it tends to get |
  |---|---|---|---|---|---|
  | `town` | gable, hip, flat | ordinary | scaffolding | grey smoke | door columns, now and then |
  | `undead` | stepped, broken, flat, spire, dome | ordinary | pillars of soul light, scorched ground | wisps of its light | spikes, skulls & tusks, graves, door columns |
  | `orc` | hide, flat, broken | small, square | scaffolding | black smoke | spikes, skulls & tusks, palisade |
  | `elf` | leaf, dome, spire, hip | tall, narrow | pillars of light, green ground | motes of its light | vines, door columns |
  | `crystal` | dome, crystal, flat | strips of light | pillars of light | motes of its light | crystal pylons, door columns |
  | `dwarf` | slab, flat, gable; lower storeys, wide iron-banded door | small | scaffolding | grey smoke | rocks, door columns |
  | `desert` | flat, onion, dome | narrow | scaffolding | grey smoke | awnings, door columns |
  | `nordic` | steep, hip | small | scaffolding | grey smoke | dragon heads, snow |
  | `demon` | spire, stepped, flat | tall slits | pillars of light | black smoke | lava cracks, floating rocks, spikes |

  About 60% of random seeds come up in a style other than `town`.
- **size:** overall scale
- **blocks:** how many blocks it tries to fit (1–5). Raising it adds blocks without moving the ones already there.
- **storeys:** of the main block (1–4); annexes are as tall or lower, towers taller
- **roof:** `mixed` lets each block pick, or make them all one of the roofs above
- **windows:** how many of the places a window could go get one. None go where another block covers the wall.
- **chimneys:** the main block always gets one on a sloped roof, other blocks now and then
- **banner:** a team-coloured flag on the tallest roof
- **spikes:** on the top corners of the walls, along ridges and on peaks
- **skulls & tusks:** a band of skulls along the foot of the walls, and two bone tusks arching over the door
- **graves:** headstones and crosses on clear ground around it. Graves, the palisade and pylons come up first in `build`
- **door columns:** columns, a lintel and a step framing the front door
- **palisade:** a ring of sharpened stakes around it, open before the door
- **vines:** climbing the walls near the corners, leaves at their tips
- **crystal pylons:** two to four obelisks around it, a crystal floating and turning over each
- **rocks:** boulders heaped against the back and sides
- **awnings:** striped cloth over the door and ground-floor windows
- **dragon heads:** at the ends of gable ridges
- **snow:** on gables, hips, spires and flat tops
- **lava cracks:** glowing across the ground and up the walls
- **floating rocks:** chunks bobbing in the air around it
- **team color on roof:** on by default. A band of the team colour on every roof, whatever the roof's own colour: along the eaves of gables, around the foot of hips, spires, domes and hide tents, on the merlons of flat tops, the lips of stepped tiers and the rim of crystal caps, and as a sash under leaves
- **Colours:** walls, trim (plinth, corner posts, beams, window frames, chimneys), roof and light (what glows in the windows)

Colours, storeys and roof styles never move the blocks, so you can tweak a layout you like.

Buildings fill only some of the rows:

| Row | Building |
|-----|----------|
| `idle` | most windows lit, a few blinking on and off between frames; chimney smoke curling up, the flag stirring |
| `build` | goes up from bare foundations: scaffolding (soul-light pillars for the undead), the walls rising inside it, then the roofs, the main block first. Plays once; the last frame is finished with the scaffolding gone. A game can also pick the frame by how far along the building is |
| `work` | busy: every light on, smoke billowing out twice as fast, the front door open with light inside, the flag brisk |
| `hit` | a jolt, the lights knocked out for a moment, then back as it was |
| `death` | the lights go out, and the blocks crumble and lean over one after another, their roofs caving in, leaving rubble and wall stumps |
| `decay` | the ruins weather: the walls go grey and the timbers dark, and the rubble and stumps settle lower |

The other rows aren't in a building's sheet. Switching to `building` raises the **frameSize** to 128 px. The 🎮 playground is only for units that move and fight, so it doesn't open for buildings.

### Landmarks

With **type** set to `landmark`, the unit is a building with a shape of its own. Each **preset** is one of them, which the **landmark** dropdown can also switch, bringing its colours:

| Landmark | | `work` |
|---|---|---|
| `windmill` | an octagonal mill with four sails | the sails turn faster (they turn slowly in `idle`) |
| `mine` | a timbered tunnel into a mound, under a winding tower | the wheel turns; a cart goes in empty and comes out with ore |
| `forge` | a bottle kiln beside an open smithy | the hearth flares, a trip hammer strikes the anvil |
| `temple` | a colonnade on steps | the doorway shines, a halo appears over the roof |
| `portal` | a stone ring | the swirl opens to fill the ring |
| `hatchery` | a living mound among eggs | it and the eggs throb |
| `mushroomHouse` | a home in a toadstool | spores drift down, the chimney smokes |
| `skullCave` | a giant horned skull, its mouth a cave | the eyes and throat flare |
| `gearWorkshop` | a brick workshop with a saw-toothed roof | meshing cogs turn, a beam engine nods |

You can also set the size, height and colours, and turn off the **things around it** and the **team flag & trim**.

They have the same rows as [buildings](#buildings): `idle`, `build`, `work`, `hit`, `death` and `decay`. Most go up inside scaffolding, the portal and skull between pillars of light; the hatchery and mushroom grow. Switching to `landmark` raises the **frameSize** to 128 px. They don't open in the 🎮 playground.

### Towers

With **type** set to `tower`, the unit is a defensive building that shoots. The **presets** are `scoutTower`, `guardTower`, `ballistaTower`, `cannonTower`, `arcaneTower`, `watchTower`, `flameTower`, `spiritTower`, `boneTower`, `treeTower` and `moonTower`. Any **style** goes with any **weapon**:

| Style | |
|---|---|
| `stone` | an octagonal keep with buttresses and battlements |
| `wood` | a platform on four braced legs, with a ladder |
| `orc` | a hide-clad stump lashed with logs, spikes round the top |
| `undead` | a dark spire with bones up its corners and claws round the top |
| `elf` | a living tree with a deck in its crown |

| Weapon | Shoots (row of the [effects sheet](#effects)) |
|---|---|
| `lookout` | nothing: a beacon burns under a roof on posts, and there is no `attack` row |
| `archer` | `arrow` (`javelin` from an orc tower), out of a closed cabin with slits all round |
| `ballista` | `javelin` |
| `cannon` | `cannonball` |
| `arcane` | `bolt`, from a floating crystal |
| `flame` | `fireball`, from a bowl of fire |

**The sheet's direction is where the tower aims.** With **only the top turns** on (the default), the tower itself looks the same in every column and just the weapon turns, or the arrow flies another way, so a game can switch columns to follow a target without the building spinning. Turn it off to have all of it turn. The west-facing directions are mirrored, so the shading on the walls swaps sides there.

You can also set the size, height, width and colours, a **roof** over the lookout's beacon or the archers' cabin (battlements without), a **flag and banners** in the team colour, and a ring of **stakes**. Picking a style brings its colours.

| Row | Tower |
|-----|-------|
| `idle` | on watch: the crystal turns, the fire flickers, the flag stirs |
| `attack` | one shot |
| `hit` | a jolt, the lights and magic dimmed for a moment |
| `build` | goes up inside scaffolding (pillars of light for the undead and elves); the weapon appears in the last frame |
| `death` | crumbles into a heap |
| `decay` | the heap weathers and settles |

Switching to `tower` raises the **frameSize** to 128 px. In the 🎮 playground towers stay put: they shoot what you order them to if it's in range, and shoot back when hit; one with only a lookout doesn't open there.

### Obstacles

With **type** set to `obstacle`, the unit is a map prop that stands in the way. Each **preset** is one kind of object, which the **object** dropdown can also switch:

| Object | |
|---|---|
| `campfire` | logs leaning together over a fire, in a ring of stones; embers rise off it |
| `brazier` | a fire in an iron bowl on three legs |
| `tree` | a big broad tree, about 4 units tall |
| `pine` | a tall conifer of stacked tiers |
| `deadTree` | bare, crooked forking branches |
| `bush` | a clump of leaves, sometimes with berries |
| `crate` | one to three wooden crates, stacked |
| `barrels` | two or three barrels, one sometimes on its side |
| `haystack` | a domed stack of hay with a pitchfork in it |
| `boulder` | a big rock and a few smaller ones |
| `monument` | a statue raising a sword on a stepped plinth with a plaque |
| `obelisk` | a tall pointed pillar on a base |
| `altar` | a stone table with candles, a cloth, and a flame floating over it |
| `tombstone` | a rounded slab or a cross over a grave mound |
| `well` | a stone well under a little roof, with a crank and bucket |
| `fence` | a short run of wooden fence |
| `standingStones` | a ring of rough menhirs round a flat stone |

The **seed** varies the details (how many crates, barrels, rocks, posts or menhirs, the shape of the leaves). **Glowing runes**, **moss** and **team trim** (a banner, cloth, stencil or band in the team colour) can be added to any of them; the **fire / rune color** colours the flames and runes. Obstacles fill only some of the rows:

| Row | Obstacle |
|-----|----------|
| `idle` | the fire flickers, the runes glow (a few blinking), the leaves sway in a breeze |
| `work` | roused: the fire roars up, every rune blazes, the wind gusts |
| `hit` | a jolt, the fire knocked low and the runes dimmed for a moment |
| `death` | wrecked: the fire dies, the runes go dark, and its loose parts fall and scatter. Trees are felled, leaving a stump; crates are smashed; statues and obelisks break apart |
| `decay` | left to the weather: wood greys and rots, leaves, hay and cloth wither away; stone and metal stay |

Switching to `obstacle` raises the **frameSize** to 96 px; a felled tree needs 128 px for its `death` row. The 🎮 playground doesn't open for obstacles.

### Custom model

Load a **.glb / .gltf / .fbx / .obj** with **📂 load**, or drag it onto the page. For a `.gltf`, pick or drop its `.bin` and textures along with it.

- **add animations from file:** adds clips from animation-only files, such as Mixamo "without skin" downloads. Dropping such a file on the page does the same.
- **Sheet rows:** choose which clip fills each sheet row (idle, walk, attack, cast, death, channel, hit, run, work, carry, taunt). Rows are guessed from the clip names, and rows set to `(none)` are left out of the sheet. A model with a death clip also gets a `decay` row, made from that clip's last frame: skin and hide rot and pale to bone, and everything else darkens. It's only recoloured, because a skinned model can't be thinned down to bones. Looping clips are rendered in place, so root motion doesn't move the unit out of frame.
- **height / turn:** scale the model, and fix its facing if it was exported pointing the wrong way.
- **Materials → palette:** map each of the model's materials to a palette ramp. Map a material to `team` to make it team-coloured.

Use **show** to switch between the procedural unit and the loaded model.

### Animation

Pick which animation to **preview**, and set the frame count (1–12) for each one: `idle`, `walk`, `attack`, `cast`, `death`, `channel`, `hit`, `run`, `work`, `carry`, `taunt`, `build`, `decay`, `summon`, `raise`, `nova`, `buff`, `zap`, `slam` and `curse`. The last seven are extra spells, only for humanoids and riders. A row the unit doesn't have (`build` for anything but a building, landmark or tower) is left out of its sheet.

- `channel`: a looping, sustained spell pose.
- `hit`: a quick flinch when the unit takes damage, ending back in its stance.
- `run`: a faster gait than `walk`, leaning forward with long strides. Floaters rush along, and shamblers lurch.
- `work`: the tool or weapon hand swings its item overhead and down into the ground, with an empty other hand gripping it too. It reads as mining, chopping, digging or building.
- `carry`: walks with a sack over the shoulder of the empty hand (the left if both or neither are empty).
- `taunt`: plays once. Raises the weapon overhead and shakes it twice, shouting, while an empty free hand beckons.
- `decay`: the corpse the `death` row ends on, rotting away over a few stages, one per frame. The first frame is the body as it fell. The flesh then rots, and the clothes, belts, hair, beards and ears rot away, until the last frame is bare bones (tusks and fangs included), with any armour, helmet, weapons and shields left lying beside them. Each part rots in its own time, so the body comes apart piece by piece. **decay hold (s)** sets how many seconds a game shows each stage; the previews play it faster. Ghosts and see-through units fade away and leave no corpse, so they have no `decay` row.
- `build`: a building under construction; see [Buildings](#buildings). A custom model's clip named like `construct` goes here.

### Sprite

| Setting | Effect |
|---------|--------|
| frameSize | Cell size: 32, 48, 64 or 96 px for units; 128, 160, 192 or 256 px for buildings and other large models |
| pixels / unit | How large the unit is drawn inside the cell |
| elevation | Camera angle above the ground |
| ground anchor | Height in the cell where the feet stand |
| outline | None, inner or outer dark outline, or one of three outer outlines that keep narrow gaps between parts open. `colored` is in the darkest shade of the material it borders on the lit side and black on the shadowed side, and leaves 1 px gaps between parts open (2 px gaps are outlined on one side only). `stableColored` is the same, but always in the material's darkest shade, whatever the light. `gapBlack` is the black outer outline, except that it leaves gaps between separate parts open and doesn't fill holes of up to 4 px. The default is `gapBlack` |
| gap black pinholes | Shown with `gapBlack`. `fill` (the default) closes pinholes, single enclosed pixels that would show as specks of ground inside the sprite; `open` leaves them, as Gap Black did before |
| min coverage | How much of a pixel must be covered for it to be drawn. Higher values drop thin details. |
| downsample | `classic` draws every pixel covered at least **min coverage**. `ridge` draws thin parts (under 1.5 px across, like shafts, staffs and thin limbs) exactly 1 px wide wherever they fall between pixels, so they don't vanish or swell to 2 px as they move; everything else is as with `classic`. The default is `ridge` |
| materials | Which material a pixel shows. `classic` takes the one covering most of it. `features` also lets thin parts that contrast with what's behind them (straps, shafts in front of the body) and essential details (eyes, anything that glows) win a pixel they'd lose. `footprint` does the same, and draws each small eye as exactly one pixel in a steady colour, so eyes don't vanish or blink; best with **hold between frames** on. Other essential details big enough to see get at least one pixel. The default is `footprint`; links shared before it was keep `classic`. Neither makes a part wider or changes the silhouette |
| hold between frames | Keeps pixels near a threshold as they were in the frame before, so they don't blink. `coverage` holds which pixels are drawn, `coverage+shade` their shade too. Loops are held across the wrap; every direction and animation is on its own. The default is `coverage+shade`; links shared before it was keep `off` |
| supersample | Render resolution per output pixel. Higher values are smoother but slower. Big frames use less (256 px frames get at most 8×); the sheet info line shows when that happens. |

### Lighting

Light direction, height and strength, front fill, ambient, and the thresholds that split the lighting into the 4 shades of each ramp.

### Effects

The **Effects** panel shows a second, small sheet of what units fire and leave behind. It's drawn the same way as the unit, with the same palette, outline, lighting and scale:

| Effect | What it is | Frames |
|--------|------------|--------|
| `arrow` | wood shaft, steel head, team-coloured fletching | 1 |
| `bolt` | a spell shard trailing sparks, spinning | 4, looping |
| `fireball` | a glowing ball with flames streaming behind (breath attacks) | 4, looping |
| `impact` | the burst where a bolt or fireball hits | 5, plays once |
| `puff` | a cloud of grey dust where a unit fell | 5, plays once |
| `stone` | a boulder from a catapult, tumbling | 4, looping |
| `javelin` | a ballista's javelin, team-coloured fletching | 1 |
| `bomb` | a thrown bomb, tumbling, its fuse sparking | 4, looping |
| `throwingAxe` | a hand axe spinning end over end | 4, looping |
| `blast` | a bomb or cannonball going off in fire and smoke | 5, plays once |
| `bullet` | a musket or pistol ball with a pale streak behind | 1 |
| `cannonball` | a cannon's iron ball with a pale streak behind | 1 |

`bolt`, `fireball` and `impact` use the unit's **magic color** (a vehicle's **flame color**), so they match its cast effect. The effects sheet follows the **Sprite** and **Lighting** settings. It doesn't re-render when you change the unit's body, so tweaking a unit stays quick.

### Portrait

The **Portrait** panel shows a close-up of the unit for a selection panel or a command-card button. It's drawn like the sheet, with the same palette, outline and lighting, but always in the `black` team colours, whichever team is selected, and from its own camera:

- **Humanoids and beasts:** head and shoulders (or head and chest), sized by the skull. Every unit's face comes out the same size whatever it wears, and the frame rises to take in a tall hat. A beast is turned a further 35° toward profile, so its snout lies across the frame instead of pointing at the camera.
- **Mounted units:** the rider, without the mount, whose neck would hide the face.
- **Vehicles, buildings and custom models:** the whole thing.

The unit stands in the first frame of its `idle` row. In the **Portrait** folder:

| Setting | Effect |
|---------|--------|
| size | 32, 48, 64 or 96 px, square |
| zoom | above 1 closes in, below 1 shows more of the body |
| turn | which way the unit faces: 0 is straight at the camera, −30 (the default) turns it to the viewer's left with its weapon hand away (a beast another 35°, to −65) |
| elevation | camera angle above the ground; low, so the face shows |
| frames | 1 for a still; more plays the whole `idle` loop over that many frames, in the time `idle` takes |
| background | `none` (transparent), `dark`, or `team` (the darkest shade of `black`) |
| border | a 1 px bevel around the edge |

The portrait doesn't re-render when you change its own settings, only when the unit changes.

## Playground

**🎮 playground**, in the **Randomize & share** panel, opens the sheet in a little RTS test field. Two copies of the unit stand on a grid, one in the selected **team color** and one in a rival colour (blue, or red if yours is blue). Next to them are a gold mine and a depot. Everything is drawn from the sheets as they are, so you see the sprites as a game would show them: the rows in all 8 directions at their own fps, and the projectiles and hit effects from the [effects sheet](#effects). The grid is foreshortened to match the sprite camera's **elevation**.

- **Select:** click a unit, or drag a box. Shift adds to the selection. **1** and **2** pick a unit.
- **Right-click:** on the ground to move, on the other unit to attack, on the mine to gather, on the depot to drop off gold.
- **A** attack, **C** cast, **H** channel, then click the target: a unit, or the ground for cast and channel. Right-click or Esc cancels.
- **T** taunt, **G** gather, **S** stop. **R** switches moves between `walk` and `run`.
- **Wheel** zooms in whole pixels, **middle-drag** pans, **Esc** closes.

Units move as far per loop as their legs (or wheels) carry them, so you can see whether the feet slide. Bows and crossbows shoot arrows; javelins, throwing axes and bombs are thrown, bombs bursting into flame; muskets and pistols fire bullets; catapults, ballistas, flamethrowers and cannons shoot stones, javelins, fire and cannonballs, cannonballs bursting into flame. Everything else fights in melee. `cast` throws a spell bolt, or a fireball for beasts with **magic breath**. A beast without breath just roars. `channel` burns whatever it's aimed at. A hurt unit flinches (`hit`) and an idle one strikes back. At 0 HP it plays `death`, rots through `decay` at a stage a second, turns to dust and comes back a few seconds later. Gathering loops `work` at the mine for a few seconds, then `carry` back to the depot. Rows the sheet doesn't have are stood in for by similar ones (`run` by `walk`, `carry` by `walk`, `cast` by `attack`), or by `idle`.

## Undo

**↶ undo** and **↷ redo**, at the top of the **Randomize & share** panel, step back and forth through your changes: every slider (once, when you let go), choice, preset, 🎲 randomize and seed. Ctrl+Z (⌘Z on a Mac) undoes. Ctrl+Shift+Z or Ctrl+Y redoes. Inside a text or number field those keys edit the text as usual. Undo covers the same settings as a share link, so a loaded custom model's settings aren't included. It keeps the last 100 steps, for as long as the page is open.

## Sharing settings

**🔗 copy share link** puts every setting in the address bar and copies the link: the unit, frame counts, sprite and lighting settings, preview animation and team colour. Anyone who opens the link gets the same unit, rendered the same way. Bookmark it to keep a unit you like. A link records only the settings that differ from the defaults, so if a default changes in a later version of the app, an older link that left that setting out takes the new default: links made before Ridge + Gap Black became the default now open with them unless they chose another outline or downsampling.

The settings travel as URL-safe base64 of their JSON in the `s` query parameter (`?s=eyJ2IjoxLCJwcmVzZXQiOi...`). To read or edit one by hand, decode it with `atob` (after swapping `-`/`_` back to `+`/`/`). The JSON's `v` is the link format version; links of every earlier format still load, and a link from a newer version of the app is refused with a message. When a link is loaded, only settings this version of the app knows about are applied, and only with valid values; anything else is ignored. See [SHARE_LINK_VERSIONING.md](SHARE_LINK_VERSIONING.md).

A custom model isn't included in the link, because its file can't travel in a URL. The link still carries the sprite, lighting and animation settings.

## Exporting

The **Export** folder has a checkbox for each animation. Only the checked ones go into the exported sheet, packed top to bottom without gaps. By default that's `idle`, `walk`, `attack`, `death` and `build`. Check `cast`, `channel` and the other spells for spellcasters, `work` and `carry` for workers, `work` and `hit` for buildings, landmarks and obstacles, `hit` for towers, and `decay` for corpses that rot away. The previews always show every animation. The checkboxes are saved in share links too.

- **💾 export PNG + JSON:** writes `<name>-<team>.png` in the selected **team color**, plus `<name>.json`. The PNG is indexed: its palette is the JSON's `palette`, so a game can recolour a team by swapping 4 palette entries.
- **team mask:** also writes `<name>-team-mask.png`: the team-coloured pixels alone, grey per shade, for recolouring in a shader. It's saved in share links.
- **💾 export all team colors:** writes one PNG per team colour (red, blue, green, violet, orange, black, white, yellow) and a single JSON that lists them all.
- **💾 export portrait:** writes the [portrait](#portrait) as `<name>-portrait-black.png` (indexed, like the unit sheet; an animated one is a strip of frames, left to right) and `<name>-portrait.json`. **team mask** works for it too.
- **💾 export effects:** writes the effects sheet as `<name>-effects-<team>.png` (indexed, like the unit sheet) and `<name>-effects.json`. **team mask** works for it too.
- **💾 export 3D model (.glb):** writes the procedural unit as `<name>-<team>.glb`, a binary glTF you can open in Blender, Godot, Unity and most 3D tools. Every animation is in it as a clip with the row's name (all of them, not just the checked ones), lasting as long as the row plays in the sheet and sampled at 30 keyframes a second. The unit is made of rigid parts on a node hierarchy rather than a skinned mesh, with one plain material per palette ramp in that ramp's colour. The team ramp gets the selected team colour, magic ramps glow and metal ramps are shiny. Parts that only show up sometimes, like the spell effect and the carried sack, are scaled to zero while hidden. The ground shadow is left out. See-through units get transparent materials, but the fade-outs in their death animations aren't carried over. `decay` is left out, because it recolours parts, which a glTF clip can't do. A loaded custom model can't be exported this way; you already have its file.

**See [SPRITESHEET.md](SPRITESHEET.md) for how to use the exported sheet in a game:** the grid layout, the JSON fields, direction mirroring, the ground anchor, animation playback and team colours.

In short, columns are the directions `N, NE, E, SE, S`, and the west-facing ones are drawn mirrored. Rows are frames, with animations stacked top to bottom. The JSON gives each animation's starting row, frame count, fps and loop flag.

## Project layout

```
src/
  main.ts              app wiring, GUI, export actions
  settings.ts          the settings a share link carries: defaults, allowed values and ranges
  shareLink.ts         share links: format versions, reading and writing them, the URL
  share.ts             share links: settings to and from base64 JSON, merging and diffing
  history.ts           undo / redo
  rng.ts               seeded random numbers
  unit/                procedural humanoid, beast, mounted unit, vehicle, building, landmark, tower and obstacle: parameters, presets, body parts
  anim/                humanoid, beast, mounted and vehicle poses, animation definitions
  custom/              loading and posing imported models
  effects/             projectiles and hit effects for the effects sheet
  render/              palette, palette materials, sprite camera, pixel downsampling
  export/              sheet packing, PNG/JSON download
  ui/                  3D preview, direction preview, panel splitter
  playground/          the RTS test field: sheet slicing, props, units fighting and gathering
test/                  Vitest tests
scripts/               build helpers (GoatCounter code and link insertion)
```

Built with [three.js](https://threejs.org/), [lil-gui](https://lil-gui.georgealways.com/), TypeScript and Vite.
