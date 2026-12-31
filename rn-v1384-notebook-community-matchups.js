/* RIVALSNOTEBOOK v14.16: Final Community attribution placement and Synergy identity alignment. */
(() => {
  'use strict';
  if (window.__rnV1396NativeNotebookTabsLoaded) return;
  window.__rnV1396NativeNotebookTabsLoaded = true;

  const $ = id => document.getElementById(id);
  const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({
    '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
  })[ch]);
  const stateRef = () => {
    try { if (typeof state !== 'undefined' && state) return state; } catch (_) {}
    return window.state || null;
  };
  const panels = {};
  const stats = window.createRivalsStats?.(HEROES,openDraftTeamUp,esc,
    () => localRecords('synergy').filter(isOfficialTeamUp).map(record => ({
      id:record.id, a:record.a, b:record.b,
      beneficiary:officialTeamupAbilityDetails(record)?.beneficiary
    })), {matches:matchingNotebookHeroes,open:openDraftEntry});

  function openDraftTeamUp(link) {
    openDraftEntry('synergy',link.hero,link);
  }
  function openDraftEntry(kind,hero,teamUp) {
    const panel = panels[kind];
    panel.view = 'mine';
    panel.draftFocus = {hero,teamUp,lineup:JSON.stringify(selectedHeroes(kind)),pending:true};
    window.switchPage(kind==='synergy'?'synergiesPage':'counterPage');
  }

  // Use the same records, filters and matchup direction as My Notebook.
  function matchingNotebookHeroes(kind,picks) {
    const selected = new Set(picks.map(identityText));
    const names = new Set();
    for (const record of privateRows(kind).concat(notebookExtras(kind,picks))) {
      if (kind==='synergy') {
        if (selected.has(identityText(record.a))) names.add(identityText(record.b));
        if (selected.has(identityText(record.b))) names.add(identityText(record.a));
      } else if (selected.has(identityText(record.against))) names.add(identityText(record.hero));
    }
    return new Set(HEROES.filter(hero=>names.has(identityText(hero.name))).map(hero=>hero.name));
  }

  // Keep navigation inside the app. Returning to a page must not undo lineup edits.
  let rememberView = () => {};
  function installNavigation() {
    const controls = $('rnHistory'), back = $('rnBack'), forward = $('rnForward');
    const previous = [], next = [];
    const switchPage = window.switchPage;
    const pagePanel = page => page==='synergiesPage' ? panels.synergy :
      page==='counterPage' ? panels.counter_tip : null;
    const scrollers = page => [...$(page).querySelectorAll('.result-scroll,.roster-scroll')];
    function capture() {
      const page = stateRef().activePage, panel = pagePanel(page);
      return {page,view:panel?.view,focus:panel?.draftFocus,
        top:window.scrollY,scroll:scrollers(page).map(node=>node.scrollTop)};
    }
    function update() {
      back.disabled = !previous.length;
      forward.disabled = !next.length;
      controls.hidden = back.disabled && forward.disabled;
    }
    rememberView = () => {
      previous.push(capture());
      if (previous.length>60) previous.shift();
      next.length = 0;
      update();
    };
    function show(page) {
      const old = pagePanel(stateRef().activePage);
      if (old && old!==pagePanel(page)) old.draftFocus = null;
      switchPage(page);
      // Synergies is already rendered by switchPage. Refresh counter links as well.
      if (page==='counterPage') renderPanel(panels.counter_tip);
    }
    window.switchPage = function(page=stateRef().activePage) {
      if (page!==stateRef().activePage) {
        if (pagePanel(page)) rememberView();
        else {
          // A direct tab switch ends the Notebook visit. Back/Forward use show() instead.
          previous.length = next.length = 0;
          update();
        }
      }
      show(page);
    };
    function move(from,to) {
      if (!from.length) return;
      to.push(capture());
      const saved = from.pop(), panel = pagePanel(saved.page);
      if (panel) {
        panel.view = saved.view;
        panel.draftFocus = saved.focus;
      }
      show(saved.page);
      update();
      requestAnimationFrame(()=>{
        if (stateRef().activePage!==saved.page) return;
        scrollers(saved.page).forEach((node,i)=>{node.scrollTop = saved.scroll[i] || 0;});
        window.scrollTo({top:saved.top,behavior:'instant'});
      });
    }
    back.addEventListener('click',()=>move(previous,next));
    forward.addEventListener('click',()=>move(next,previous));
    update();
  }

  // Keep the role-column renderer before the notebook takes over the public entry point.
  const renderCounters = window.renderCounterResults;
  const notify = message => {
    if (typeof window.toast === 'function') window.toast(message);
    else console.info('[RIVALSNOTEBOOK]',message);
  };
  const communityApi = {
    isConfigured:() => !!window.__rnCommunityMatchupsApi?.isConfigured?.(),
    currentUserId:() => String(window.__rnCommunityMatchupsApi?.currentUserId?.() || ''),
    isAdmin:() => !!window.__rnCommunityMatchupsApi?.isAdmin?.(),
    voteSummary:(kind,id) => window.__rnCommunityMatchupsApi?.voteSummary?.(kind,id) || {count:0,direction:0},
    load:kind => window.__rnCommunityMatchupsApi?.load?.(kind) ||
      Promise.resolve({data:null,error:{message:'Community API is not ready. Refresh the page.'}}),
    publish:(kind,record) => window.__rnCommunityMatchupsApi?.publish?.(kind,record) ||
      Promise.resolve({data:null,error:{message:'Community API is not ready. Refresh the page.'}}),
    deletePublished:(kind,record) => window.__rnCommunityMatchupsApi?.deletePublished?.(kind,record) ||
      Promise.resolve({ok:true,deleted:false}),
    vote:(kind,id) => window.__rnCommunityMatchupsApi?.vote?.(kind,id) || Promise.resolve(false)
  };
  window.__rnDeletePublishedCommunityRecord = (kind,record) => communityApi.deletePublished(kind,record);

  const localRecords = kind => {
    const s = stateRef();
    if (!s) return [];
    return kind === 'synergy' ? (s.combos || []) : (s.counterTips || []);
  };

  const OFFICIAL_TEAMUP_ABILITY_DETAILS = Object.freeze(Object.fromEntries([
    ["Hulk","Captain America","SAVAGE SLAM","Leap high and smash the ground, dealing damage to enemies and reducing the cooldowns of other abilities based on remaining Health.","When teaming up with Captain America, the ground slam additionally applies Vulnerability to enemies hit."],
    ["Hulk","Wolverine","GAMMA FASTBALL","Enter a Furious state upon activation, gaining Speed Boost and Attack Speed for a duration. Also unlocks the Dances With Werewolves ability, granting Unstoppable for a period when Health drops to a certain threshold.","When teaming up with Wolverine, unlocks the Fastball Special. Upon mutual confirmation, Hulk hurls Wolverine forward."],
    ["The Punisher","Daredevil","BESTIAL HUNT","Shoot a piercing bullet that carries a Damage Boost effect.","When teaming up with Daredevil, the bullet gains increased speed when piercing enemy summoned walls and shields."],
    ["The Punisher","Rocket Raccoon","AMMO OVERLOAD","Throw an Ammo Overload Device in the target direction. Upon entering the device's range, receive Faster Firing.","When teaming up with Rocket Raccoon, the device grants Infinite Ammo."],
    ["Storm","Thor","GOD OF THUNDER","Upgrade Wind Blade into a hitscan beam that detonates upon striking a target.","When teaming up with Thor, Bolt Rush becomes Chain Lightning, allowing it to bounce from foe to foe."],
    ["Storm","Jeff the Land Shark","JAWS OF FATE","Unleash a torrential downpour that continuously heals both herself and her teammates.","When teaming up with Jeff the Land Shark, casting Omega Hurricane allows Jeff to swim inside the cyclone, generating a localized Jeff-nado."],
    ["Loki","Hela","VILLAIN'S ILLUSION","Gain a new ability to target fallen heroes (friend or foe), letting Loki assume their form for a set time (cannot cast their Ultimate Ability). When Hela is selected as the Team-Up partner, each destroyed Illusion reduces the cooldowns of Doppelganger and Devious Exchange by 1s each.","When teaming up with Hela, Loki's transformation lasts slightly longer. Furthermore, taking lethal damage while transformed or in his Ultimate Ability state will merely revert him back to Loki with a sliver of Health, preventing a KO."],
    ["Loki","Mantis","VIBRANT VITALITY","The Runestone triggers a psychic catalysis, expanding the radius of Regeneration Domain; it no longer provides a Damage Boost to allies within range.","When teaming up with Mantis, deploying Regeneration Domain emits a shockwave of psychic energy that damages enemies within the radius and slightly launches them up."],
    ["Doctor Strange","Hulk","GAMMA MAELSTROM","Upgrade Maelstrom of Madness to Gamma Maelstrom. This drastically boosts energy charge rates and removes the Anti-Heal curse.","When teaming up with Hulk, releasing Gamma Maelstrom retains some energy, and stored Gamma energy doesn't decay over time."],
    ["Doctor Strange","Invisible Woman","PSIONIC VORTEX","Upgrade Maelstrom of Madness to Psionic Vortex. Enemies caught in it are launched toward you. Shield of the Seraphim also gains increased shield value.","When teaming up with Invisible Woman, any damage dealt by Psionic Vortex provides proportional Bonus Health for Doctor Strange."],
    ["Mantis","Star-Lord","STAR BLOSSOM","Recasting Healing Flower on a teammate with the effect enhances and spreads the healing aura.","When teaming up with Star-Lord, using Healing Flower on any teammate instantly triggers the enhanced Spell Field and healing effect."],
    ["Mantis","Adam Warlock","VITALITY PACT","Upon defeat, Mantis can freely move as a soul, healing nearby allies, and reforge her body at a chosen spot. After using Natural Anger, the effect of Nature's Favor is enhanced, increasing the amount of healing provided.","When teaming up with Adam Warlock, her soul state can forge Soul Bond with nearby teammates, granting Healing Over Time and distributing damage taken across the bond."],
    ["Hawkeye","Psylocke","SENBONZAKURA STRIKE","Upgrade Blast Arrow to Psionic Arrow. While drawn, Hawkeye can continuously bank extra Psionic Arrows. Releasing the bowstring rapidly fires all accumulated arrows forward in sequence.","When teaming up with Psylocke, the nocking speed for each Psionic Arrow is significantly quickened, and they explode upon hitting enemies or the environment."],
    ["Hawkeye","Cloak & Dagger","MOONLIT SLASH","Upgrade Crescent Slash to Moonlit Slash, projecting a radiant slash outward. It heals and boosts healing for allies, while damaging enemies and applying Vulnerability.","When teaming up with Cloak & Dagger, Moonlit Slash can be chained into a three-hit combo, firing off three consecutive sweeping light blades."],
    ["Captain America","Winter Soldier","STARS ALIGNED","Captain America can leap directly to a teammate, providing Bonus Health to both himself and the ally, while redirecting a portion of their incoming damage to himself.","When teaming up with Winter Soldier, the duo can trigger a mutual rally. Upon confirmation, they charge at one another, slamming together to grant Bonus Health and Movement Speed to all nearby friends. The original effect remains, now additionally granting a Speed Boost to the targeted teammate."],
    ["Captain America","Thor","VOLTAIC UNION","Modifies Sentinel Strike into a Lightning Shield projectile. After landing two hits, Captain America launches the piercing Lightning Shield four times.","When teaming up with Thor, the lightning energy imbued in the shield intensifies. Each hit from the Lightning Shield triggers an extra burst of damage in the surrounding area."],
    ["Rocket Raccoon","Squirrel Girl","MAMMALIAN BOND","Tosses out a scattered batch of augmented Vitality Acorns. Acorns that hit the floor can be collected. Whether struck directly or picked up, teammates receive a burst of healing and global cooldown reduction.","When teaming up with Squirrel Girl, the maximum charge count for this ability is increased."],
    ["Rocket Raccoon","Groot","PLANET X PALS","Converts Bombard Mode to launch Thorny Spores. Upon impact, they deal continuous damage to enemies within the radius while healing and granting Bonus Health to allies.","When teaming up with Groot, Rocket can ride on Groot's shoulders, and the active duration of the Thorny Spores field is extended."],
    ["Hela","Venom","HEL TENDRILS","Replace Soul Drainer with Hel Tendrils. Upon hit, tendrils pull nearby enemies toward the impact point and link them, slowing enemies that try to escape.","When teaming up with Venom, Piercing Night fires a dense volley of symbiote-infused Nightsword Thorns. Each direct Nightsword Thorn hit restores a portion of Hela's Health."],
    ["Hela","Namor","DEEP WRATH","Whenever Hela participates in a KO, an Undead Monstro spawns at the fallen enemy's position. While an Undead Monstro is present, casting Piercing Night will command the Monstro to spit a Nightsword Thorn at the nearest enemy.","When teaming up with Namor, each attack during Goddess of Death spawns an Undead Monstro at the point of impact."],
    ["Cloak & Dagger","The Hood","OBLIVION SHROUD","Veil of Lightforce and Terror Cape are warped by hellfire energy, changing into Veil of Light and Veil of Darkness while retaining their original effects. Both veils knock back enemies hit along their path. After traveling a set distance, the veils halt in place. Enemy damage passing through the Veil of Light is weakened, while enemy healing passing through the Veil of Darkness suffers Healing Reduction.","When teaming up with The Hood, the width of both the Veil of Light and Veil of Darkness expands. Additionally, allies passing through the veils are empowered by hellfire energy, gaining Damage Boost for a duration."],
    ["Cloak & Dagger","Luna Snow","FROZEN HAVEN","Channel frost energy outward to encase yourself in an absolute block of ice. This offers great protection, but freezes you in place. While frozen, you can be healed and emit a weak healing aura to nearby allies.","When teaming up with Luna Snow, the healing aura provided to allies while Frozen becomes significantly stronger."],
    ["Black Panther","Storm","DAMISA-YAO","Triggers the elemental power within his armor, dealing damage and applying Slow to surrounding enemies while attaching Vibranium Marks.","When teaming up with Storm, enemies within range are launched toward Black Panther."],
    ["Black Panther","Magik","DIMENSIONAL SHORTCUT","Activate a Limbo stepping disc to instantly return to your position from a few seconds ago, gaining Bonus Health in the process. When the teleport ends, the disc collapses in an explosion, damaging nearby enemies and applying Vibranium Marks.","When teaming up with Magik, the teleportation sequence can be manually canceled mid-transit."],
    ["Groot","Mantis","WILD WALL","Summon a Wild Wall that provides Continuous Healing and Bonus Health to allies within its range. Wild Wall is now also affected by the Flora Colossus passive, with the same effect as Thornlash Wall.","When teaming up with Mantis, the Wild Wall evolves after providing a certain amount of healing, increasing both its healing and range."],
    ["Groot","Jeff the Land Shark","BUBBLE BUDDIES","Retreat inside a Bubble Shield to enter an Invincible state, granting self-targeted Continuous Healing.","When teaming up with Jeff the Land Shark, the healing effect inside the bubble is enhanced, and any excess healing converts into Bonus Health."],
    ["Magik","Doctor Strange","CHAIN OF CYTTORAK","Chain of Cyttorak can tether two enemies simultaneously, dragging both targets to the same location.","When teaming up with Doctor Strange, Chain of Cyttorak can tether multiple enemies at once, pulling the entire group to a singular point."],
    ["Magik","The Hood","VOID PENTAGRAM","Casting Stepping Discs within a Hellish Magic Circle refunds energy, and each use of Stepping Discs summons a Limbo Demon.","When teaming up with The Hood, the summoned Limbo Demons have heavily increased Health and a wider attack range."],
    ["Moon Knight","Cloak & Dagger","LUMINOUS MOON","Enter Phased state and dash forward. Upon concluding, emit a Light Energy Healing Wave that heals Moon Knight and nearby allies.","When teaming up with Cloak & Dagger, the Phased state duration is extended, the dash distance increases, and the Light Energy Healing Wave boasts a larger radius and stronger healing output."],
    ["Moon Knight","Elsa Bloodstone","BLOOD MOON","Deploy an Ankh Trap. Upon triggering, an Ankh materializes at the location, while summoning a single Talon of Khonshu to launch enemies toward the trap's center.","When teaming up with Elsa Bloodstone, triggering the trap summons multiple Talons of Khonshu to bombard the area."],
    ["Luna Snow","White Fox","ATLAS BOND","Unleash a spirit fox forward that deals 45 damage to enemies hit and provides 80 healing to allies hit, without applying Charm. Activating the ability instantly cleanses all negative status effects on Luna Snow.","When teaming up with White Fox, the spirit fox automatically returns after reaching its maximum distance, and the self-cleanse is retained."],
    ["Luna Snow","Adam Warlock","DUALITY DANCE","Cast Soul Bond to tether all characters within range. Attacking tethered enemies or healing linked allies restores your Health.","When teaming up with Adam Warlock, scoring critical hits with Light & Dark Ice reduces the cooldowns of Absolute Zero and Ice Arts."],
    ["Squirrel Girl","Iron Man","SQUIRREL MISSILE","Squirrel Girl gains the Squirrel Missile ability. She directs a squirrel to ride Iron Man's nanotech glove as a homing missile. Upon hit, the squirrel flees just before a fiery explosion.","When teaming up with Iron Man, using Squirrel Blockade simultaneously fires a Squirrel Missile."],
    ["Squirrel Girl","Spider-Man","ESU ALUMNUS","Spider-Man gives Squirrel Girl a web bomb. She can launch it to unleash an explosion upon contact with the environment or an enemy, briefly slowing and damaging enemies caught in the blast.","When teaming up with Spider-Man, Squirrel Girl receives more Web Fluid. After throwing Webbed Acorn, viscous web fluid coats the ground alongside the explosion, leaving behind a sticky Web Area. Enemies within suffer a continuous Slow that scales into a Stun if they linger too long."],
    ["Black Widow","Hawkeye","ALLIED AGENTS","Landing hits with Red Room Rifle builds Focus. At three stacks, enter Focused state; the next bullet gains the Hunter's Sight effect, granting Damage Boost and pierce effects, while also granting Bonus Health based on damage dealt.","When teaming up with Hawkeye, landing a critical hit prevents the Focused state from expiring, allowing continuous enhanced fire until missing a crit."],
    ["Black Widow","Phoenix","BURNING BULLETS","Activation grants the Red Room Rifle a Fire Rate Boost. Additionally, the Plasma Cannon projectile becomes a hitscan laser that no longer requires charging.","When teaming up with Phoenix, her Plasma Cannon gains a second ability charge."],
    ["Iron Man","Hulk","GAMMA CHARGE","Upgrade Armor Overdrive to Gamma Overdrive. In this state, Iron Man gains a Gamma Shield and can fire significantly stronger Repulsor Blasts and Unibeams.","When teaming up with Hulk, releasing Invincible Pulse Cannon generates a Gamma Shield and heavily infuses the blast, creating a Gamma Pulse Cannon. Its radiation creates a massive damage increase while the projectile flies."],
    ["Iron Man","Thor","THUNDER OVERDRIVE","Enhance Unibeam both in and out of Armor Overdrive. When fired, a ring of volatile lightning energy forms, dealing bonus damage to enemies caught near the beam's edge.","When teaming up with Thor, Armor Overdrive cooldown is massively reduced."],
    ["Venom","Blade","BLOOD LEECH","Cellular Corrosion gains a new effect: while tethered to enemies, continuously siphon health from every linked target, restoring Venom's Health.","When teaming up with Blade, Venom gains a burst of one-time healing when using certain specific abilities."],
    ["Venom","Phoenix","ABYSSAL FLAMES","Ignite the symbiote with Phoenix Flames for a duration, replacing Dark Predation with a sweeping Phoenix Touch frontal slash.","When teaming up with Phoenix, Venom's Phoenix Force is enhanced: every Phoenix Touch applies Sparks. Upon reaching three stacks, the Sparks detonate."],
    ["Spider-Man","Venom","SYMBIOTE BOND","Venom shares a part of his symbiote with Spider-Man, activating their symbiote abilities. Spider-Man can convert the symbiotes into explosive spikes that inflict harm on nearby enemies and relentlessly drive them back.","When teaming up with Venom, this triggers additional Touch of Klyntar tendrils that continuously tether and damage enemies on top of the base effect."],
    ["Spider-Man","Peni Parker","PARKER POWER-UP","Peni Parker whips up a Sticky Spider-Bomb for Spider-Man! Prime it, then toss it before the timer's up for a blast that damages nearby enemies and attaches a Spider-Tracer to them. If not thrown in time, it explodes on Spider-Man, recharging all Web-Cluster shots.","When teaming up with Peni Parker, Spider-Tracers applied by Web-Cluster are upgraded. Detonating these upgraded marks generates Bonus Health for Spider-Man."],
    ["Magneto","Scarlet Witch","METALLIC CHAOS","Summons a Chaos Greatsword that deals damage to enemies in front.","When teaming up with Scarlet Witch, Magnetic Cannon becomes a charged ability. Charging consumes passive energy, and each energy segment consumed fires a Chaos Greatsword that deals damage to enemies."],
    ["Magneto","Emma Frost","MAGNETIC RESONANCE","Cast a magnetic projection that mimics Magneto's movement and ability casts perfectly from the enemy's perspective.","When teaming up with Emma Frost, the magnetic projection receives a massive Health bump and will persist indefinitely unless destroyed or manually recalled."],
    ["Scarlet Witch","Doctor Strange","SORCERERS SUPREME","Chthonian Burst is replaced with Mystic Burst upon activation. Hold down the attack button to unleash a rapid, relentless salvo of magical missiles in the target direction.","When teaming up with Doctor Strange, Scarlet Witch's maximum total Chaos Energy pool increases, and Chaos Control generates energy much faster when attacking."],
    ["Scarlet Witch","Jubilee","HEX FIREWORKS","Infuse firework energy into the Dark Seal forcefield, turning it into a Plasmoid Seal, allowing for a secondary blast. After expanding the Plasmoid Seal, pressing the Ability 1 key again while it persists will detonate the fireworks, dealing damage and inflicting Vulnerability.","When teaming up with Jubilee, Scarlet Witch receives constant healing from the firework energy while using Mystic Projection."],
    ["Thor","Hela","RAGNAROK REBIRTH","Receiving fatal damage prevents immediate defeat; Thor gains a decaying pool of Bonus Health. If he participates in a KO during this time, he resurrects and recovers a small amount of Health.","When teaming up with Hela, if either of them participates in a KO, Thor instantly revives, restoring Health equal to his remaining Bonus Health and gaining a Continuous Healing effect."],
    ["Thor","Angela","DIVINE ARMORY","Hurl a Thunder Spear that restores Thorforce for each enemy struck. Afterward, Thor can leap to the spear's explosion point, dealing a second wave of damage to all enemies within range while gaining Bonus Health.","When teaming up with Angela, leaping to the Thunder Spear fully restores all Thorforce."],
    ["Winter Soldier","The Punisher","TIMELESS VETERANS","Unlocks the Burst Spike ability. Using the bionic arm emits forward electricity, dealing damage and knocking back enemies.","When teaming up with The Punisher, the electric burst applies a Grounded effect and knocks back enemies even further."],
    ["Winter Soldier","Elsa Bloodstone","EXPERT INSTINCT","Securing or participating in a KO grants a stack of Culling Instinct. Each stack reduces the cooldowns of Winter Soldier's other abilities. All stacks are lost upon defeat.","When teaming up with Elsa Bloodstone, the Bonus Health generated by Ceaseless Charge is increased."],
    ["Peni Parker","Black Panther","VIBRANIUM MECH","Upon activation, briefly grants Cyber-Web Cluster an Attack Speed and Damage Boost.","When teaming up with Black Panther, activating the ability deploys a frontal Vibranium Shield, while reducing the Vibranium Energy cost of Cyber-Web Cluster."],
    ["Peni Parker","Rocket Raccoon","ROCKET NETWORK","Deploy an Armored Spider-Nest that periodically drops Spider-Drones and Armor Packs that grant Bonus Health.","When teaming up with Rocket Raccoon, the Armored Spider-Nest passively regenerates its own Health. Furthermore, Rocket's B.R.B. will generate Cyber-Webs, and spawn both Spider-Drones and Arachno-Mines."],
    ["Star-Lord","Groot","FLORA MUNITIONS","Gain a new ability to toss Twisted Thorn Seeds forward. Upon landing, they rapidly sprout and take root, generating Thorn Snares around the area. Enemies stepping on a snare take damage and suffer a Root effect.","When teaming up with Groot, the number of Thorn Snares deployed increases, and the damage dealt when an enemy steps on them is boosted."],
    ["Star-Lord","Adam Warlock","STAR-SOUL","Gain a new ability to place a Telekinetic Beacon. You can teleport back to the location where the beacon is deployed from anywhere on the map. Upon defeat, Star-Lord will cocoon and respawn at the Telekinetic Beacon's coordinates.","When teaming up with Adam Warlock, every time Star-Lord participates in a KO, Telekinetic Beacon cooldown is reduced."],
    ["Namor","Hulk","GAMMA MONSTRO","Summon an extra Gamma Monstro that continuously damages the nearest enemy. Upon landing critical hits, the Gamma Monstro gains increased Attack Speed. Hitting an enemy with Wrath of the Seven Seas prompts it to fire a powerful beam.","When teaming up with Hulk, casting Blessing of the Deep creates a water barrier infused with Gamma energy. Standing inside accelerates the Gamma Monstro cooldown and grants it a Damage Boost."],
    ["Namor","Luna Snow","CHILLING CHARISMA","Gain a new ability to summon a Frost Tide forward. The wave damages, pushes back, and inflicts a Slow on all enemies hit.","When teaming up with Luna Snow, the Frost Tide gains 1 charge and crashes down upon reaching its maximum range, dealing area damage and Slowing enemies caught near the endpoint."],
    ["Adam Warlock","Storm","COSMIC CYCLONE","Teammates linked by Soul Bond receive a Speed Boost.","When teaming up with Storm, linked teammates additionally gain a Damage Boost."],
    ["Adam Warlock","Ultron","FLAWLESS DESIGN","Cosmic Cluster now provides healing to allies.","When teaming up with Ultron, Cosmic Cluster creates an explosion upon impact."],
    ["Jeff the Land Shark","Venom","GUARDIAN OF THE DEEP","Shoot out healing tendrils; linked allies receive Continuous Healing, and excess healing is converted into Bonus Health.","When teaming up with Venom, symbiote tendrils can also lash out at nearby enemies within range, inflicting continuous damage."],
    ["Jeff the Land Shark","Deadpool","MR. POOL'S INTERDIMENSIONAL TOY BOX","Gain a new ability to spit out a Deadpool Plushie. The plushie continuously taunts nearby enemies while spraying a healing mist onto surrounding allies.","When teaming up with Deadpool, the Deadpool Plushie asserts a much stronger Taunt while concurrently damaging enemies caught in its radius."],
    ["Psylocke","Emma Frost","MENTAL PROJECTION","Create an illusory projection that automatically dashes forward to use Psi-Blade Dash, while Psylocke enters Stealth. If Psylocke attacks, the illusion mimics her strikes.","When teaming up with Emma Frost, Psylocke's mental powers are elevated, allowing her to reactivate the ability to instantly swap places with her illusion."],
    ["Psylocke","Cloak & Dagger","LIGHT & DARK DARTS","Unleash a ring of Light Darts in all directions that damage enemies and restore Psylocke's Health upon impact, leaving behind a Shadow Domain. Staying inside the domain for a short time will re-enter Stealth.","When teaming up with Cloak & Dagger, the radius of the Shadow Domain expands, and each time re-entering Stealth, the Light Darts are fired in all directions again."],
    ["Wolverine","Cyclops","BLAST SLASH","Activation extends the attack range of Savage Claw and Berserk Claw Strike. Vicious Rampage is replaced with Kinetic Claws, granting a brief forward lunge that unleashes a flurry of slashes around.","When teaming up with Cyclops, Blast Slash is permanently active."],
    ["Wolverine","Gambit","PAIR OF THREES","Upon activation, Wolverine receives Kinetic Enhancement, gaining increased Movement Speed and a Jump Boost. Attacking enemies applies Kinetic Particles that detonate after a short delay for bonus damage. The effect lasts for a duration.","When teaming up with Gambit, Wolverine receives Continuous Healing for the entire duration of the ability."],
    ["Iron Fist","The Thing","IRON & STONE","Unleash a powerful uppercut to launch up enemies; can be followed up with a sweeping kick after release.","When teaming up with The Thing, the uppercut can still be chained directly into a sweeping leg kick, and the damage dealt is increased."],
    ["Iron Fist","White Fox","KUMIHO PALM","Hitting an enemy with Yat Jee Chung Kuen provides a burst of healing to nearby allies.","When teaming up with White Fox, the lock-on distance for Yat Jee Chung Kuen is significantly increased."],
    ["Invisible Woman","Human Torch","UNITED SIBLINGS","Generate a Flame Shield for a targeted ally that blocks incoming damage while providing a Continuous Healing aura to everyone nearby. Projectiles from teammates shot through the Flame Shield receive a Damage Boost. Enemies that pass through the shield are Slowed.","When teaming up with Human Torch, the Flame Shield boasts a larger radius and heavily increased shield value."],
    ["Invisible Woman","Mister Fantastic","FIRST FAMILY","Invisible Woman and surrounding allies enter Invisible state, gaining healing and a Speed Boost. The effect ends if they take damage or the duration expires. Disengaging from combat for a duration will re-enter the Invisible state.","When teaming up with Mister Fantastic, the healing and Speed Boost effects are enhanced, and the Invisible state duration is increased."],
    ["Mister Fantastic","Rocket Raccoon","FANTASTIC AMPLIFIER","Equips the Fantastic Amplifier. For the duration, Mister Fantastic's maximum Elasticity is increased, and he can actively enter Inflation State.","When teaming up with Rocket Raccoon, Brainiac Bounce launches hit enemies."],
    ["Mister Fantastic","The Thing","CLOBBERIN' RESEARCH DEPT.","In brawler stance, Stretch Punch becomes a charged ability, firing a forward Brawling Punch. Hitting an enemy grants Bonus Health scaling with damage, and a full charge launches hit enemies.","When teaming up with The Thing, while in the brawling stance, Distended Grip also becomes a charged ability, slamming down a Distended Hammer. Hitting enemies grants Bonus Health based on damage, and launches enemies at full charge."],
    ["The Thing","Human Torch","TWO IN ONE","Enter an enhanced state upon activation. For the duration, The Thing's fists are violently engulfed in flames. Every Rocky Jab deals splash damage, and every Stone Haymaker creates an explosion, dealing damage in a frontal cone.","When teaming up with Human Torch, Human Torch can lift The Thing into the air and slam him down, dealing damage and Stun to enemies. The Thing then automatically enters his flaming enhanced state upon landing."],
    ["The Thing","Invisible Woman","UNBREAKABLE FORCES","Generate a layer of Psionic Armor upon activation, granting Bonus Health scaling off currently missing Health.","When teaming up with Invisible Woman, the Psionic Armor is fortified. While active, every time The Thing takes a set amount of damage, the armor pulses out a wave of area healing for allies. Furthermore, the conversion ratio for missing Health into Bonus Health is increased."],
    ["Human Torch","Jubilee","FIERY SPARKS","Passively detect enemies in the immediate vicinity and launch tracking Sparks to chip away their health.","When teaming up with Jubilee, successfully landing a Firework Spark on an enemy grants Human Torch Bonus Health."],
    ["Human Torch","Storm","STORMING IGNITION","Unleash a storm-driven blaze of fire forward, generating a persistent Fire Vortex upon impact that continuously damages and pulls in enemies.","When teaming up with Storm, her Omega Hurricane ignites into a Burning Hurricane if it crosses a Flame Tornado. Furthermore, any Omega Hurricane, Jeff-Nado, or Flame Tornado that sweeps across a Flame Field left by Human Torch will instantly generate a new Flame Tornado."],
    ["Ultron","Iron Man","STARK PROTOCOL","Upgrade Encephalo-Ray to Nano-Ray, firing multiple damaging nano-projectiles forward.","When teaming up with Iron Man, Imperative: Firewall fires powerful homing missiles at enemies in range, causing area damage."],
    ["Ultron","Peni Parker","SP//DR SYNC","Apply Imperative: Patch to all allies.","When teaming up with Peni Parker, Imperative: Firewall applies to all Drones, allowing the ability effects to be triggered multiple times simultaneously."],
    ["Emma Frost","Mantis","SPIRIT BREAKER","Deals damage to the summoned Soul Crystal, which can be converted into Bonus Health for yourself.","When Emma Frost teams up with Mantis, shattering the Soul Crystal grants a one-time Bonus Health and reduces the cooldown of Mind Control."],
    ["Emma Frost","Luna Snow","ICED OUT DIAMOND","Emma Frost releases winter energy forward, dealing damage and Slow to enemies. She can also enhance her diamond form, condensing frost in front of her to form Zero Diamond that blocks enemy attacks and movement.","When Emma Frost teams up with Luna Snow, after activating Diamond Form, all ability damage applies Slow, and Soul Wave also applies Slow."],
    ["Phoenix","Hela","CIRCLE OF LIFE","Psionic Detonation is replaced by Phoenix Netherfire, applying a Telekinetic Mark to the targeted location. Upon hitting, it triggers an initial small explosion that briefly Stuns enemies, followed by two larger explosions that apply a Healing Reduction effect. Every single blast inflicts Sparks onto the enemies.","When teaming up with Hela, every blast in the sequence applies multiple stacks of Sparks to enemies caught within."],
    ["Phoenix","Rogue","TELEKINETIC BEATDOWN","Fire a telekinetic shockwave forward. If it lands, the Phoenix Force rushes the enemy and delivers a powerful punch. If there are other targets nearby, the Phoenix Force rapidly blinks between them to strike them as well, inflicting Sparks on each victim while healing Phoenix.","When teaming up with Rogue, the width of the telekinetic shockwave expands, and the Phoenix Force's target detection range is increased."],
    ["Blade","Moon Knight","BLADE OF KHONSHU","Perform a heavy forward cleave with the Ancestral Sword while performing a short dash. At the end of the dash, swiftly slash four times, each strike sending a Darkmoon Blade forward. When a Darkmoon Blade hits an enemy, it bounces to nearby targets.","When teaming up with Moon Knight, each Whirlwind Slash triggered generates one additional Darkmoon Blade."],
    ["Blade","Captain America","BLEED FOR BATTLE","For every set amount of damage taken, Blade builds a stack of Bloodline Awakening.","When teaming up with Captain America, taking critical damage instantly triggers the Bloodline Awakening state, gaining bonus stacks while raising the overall stack cap."],
    ["Angela","Star-Lord","ASGARDIANS OF THE GALAXY","Activation grants Reveal within a targeted area. Activating the ability again performs a slam attack; enemies hit by the slam are Grounded.","When teaming up with Star-Lord, Angela gains Bonus Health scaling with the number of enemies struck by the slam."],
    ["Angela","Loki","ODIN'S UNACKNOWLEDGED","Project an Illusion forward. The illusion utilizes Assassin's Charge to thrust at enemies. Enemies struck head-on will be carried through the air for a short while.","When teaming up with Loki, the ability gains two charges."],
    ["Daredevil","Iron Fist","COMPREHENSIVE DEFENSE","Objection! is enhanced. Daredevil becomes Invincible while whirling billy clubs, and they now damage all enemies in range while deflecting Projectiles from all directions. Successfully deflecting attacks recovers Fury.","When teaming up with Iron Fist, Daredevil passively recovers Health for the entire duration of the ability."],
    ["Daredevil","Black Widow","DEVILISH AFFAIR","Swings Devil's Chain in a criss-cross pattern, dealing damage to enemies in front and inflicting a Slow.","When teaming up with Black Widow, the damage radius is expanded, and landing hits recovers Fury."],
    ["Gambit","Magneto","FAVORABLE ODDS","Throw two magnetic playing cards forward. Upon hitting the environment or a character, the two cards magnetically repel and unfurl, spinning in place for a duration. They heal allies they hit, while damaging and launching enemies.","When teaming up with Magneto, after the duration ends, the magnetic poles of the two cards reverse. They violently slam back together and explode, providing an extra burst of healing to allies and damage to enemies."],
    ["Gambit","Jubilee","SPARKLING STAFF","Twirl your firework-energy enhanced bo staff. The radiating firework sparks provide healing to nearby allies. Concurrently, the staff deals damage to close-range enemies, and the rapid spinning blocks incoming damage from most projectiles.","When teaming up with Jubilee, both Bayou Bash and Big Easy Impact gain an additional Continuous Healing aura."],
    ["Rogue","Gambit","MR. & MRS. X","After activation, every attack triggers a kinetic explosion, dealing area damage to surrounding enemies while simultaneously healing nearby allies.","When teaming up with Gambit, Rogue remains permanently locked in the Hearts as One state."],
    ["Rogue","Magneto","EXPLOSIVE ENTANGLEMENT","Defensive Stance is fortified. Activating the ability expands a magnetic field, drastically boosting the Damage Reduction ratio of Defensive Stance. Furthermore, all damage absorbed by the field is converted directly into damage for Southern Brawl.","When teaming up with Magneto, Southern Brawl knocks back enemies. Extra damage is dealt if they're propelled into a wall."],
    ["Deadpool","Hela","HEL-YEAH, HONEY","Receive upgrades from Hel, allowing the Desert Eagles or Katanas to be upgraded one additional time. Hel-Yeah Desert Eagles: Duelist and Vanguard gain pierce, and the thought bubbles transform into homing death-rattle bubbles. Strategist death-rattle bubbles also home in on allies, exploding to provide healing. Hel-Yeah Katanas: Every strike injects undead energy into the enemy. Hitting an enemy three times with the Katanas detonates the energy, dealing percentage-based true damage scaling off their max Health.","When teaming up with Hela, both the Desert Eagles and Katanas can be upgraded one extra time."],
    ["Deadpool","Gambit","GUMBO CHIMICHANGAS","Activate for kinetic energy, propelling Deadpool in a forward leap. Upon landing, he scatters a ring of kinetically charged chimichangas that deal damage to enemies.","When teaming up with Gambit, the kinetic energy causes Deadpool's landing to inflict a Stun effect on enemies in the blast radius."],
    ["Elsa Bloodstone","Devil Dinosaur","PREHISTORIC TRAP","After deploying the Smoky Snare trap, Diablo will monitor the area. If enemies approach, Diablo immobilizes and damages them. He also releases a lethal gas, causing continuous area damage.","When teaming up with Devil Dinosaur and activating Prehistoric Trap, Smoky Snare no longer gains an additional charge; its cooldown is reduced from 15s to 12s."],
    ["Elsa Bloodstone","Deadpool","LOUDMOUTH MERCS","Living Bullet changes to special rounds that Taunt targets with Deadpool's chatter, while Slowing and damaging nearby enemies over time. After a timer, the bullet auto-recalls, healing Elsa based on the damage dealt while adding one extra gauge block to her Inherited Instinct passive cap.","When teaming up with Deadpool, Deadpool breaks the fourth wall, significantly boosting Instinct acquisition rate."],
    ["White Fox","Black Cat","LUCKY LOAN","White Fox receives an Orb of Life from Black Cat. Upon use, it converts life energy into Nine-Tailed Aura that shoots out in all directions. This automatically tracks nearby allies and enemies, granting Speed and Healing to allies while damaging and Slowing enemies.","When teaming up with Black Cat, using the Orb triggers a state where Spirit Tail Energy is no longer consumed for a duration, allowing free use of Spectral Surge and Fox Form Awakening."],
    ["White Fox","Psylocke","PSIONIC FOX","Activating Fox Form Awakening no longer consumes Spirit Tail energy, and grants the maximum possible duration immediately upon use.","When teaming up with Psylocke, the cooldown for Fox Form Awakening is drastically reduced."],
    ["Black Cat","Black Panther","FELINE ALLIANCE","Taking damage accumulates Vibranium Energy. Upon reaching a specific threshold, Black Cat can unleash a violent explosion, damaging and knocking back surrounding enemies while gaining a brief Speed Boost and Bonus Health.","When teaming up with Black Panther, this explosion is no longer restricted by the energy threshold and can be triggered at any time."],
    ["Black Cat","Spider-Man","BINDING TIES","Turn of Fortune is replaced by Spider-Web Grapple, which has 2 charges. Landing the grapple on an enemy steals Fortune and applies a Spider-Tracer. If Black Cat hits an enemy carrying a Spider-Tracer with any other ability, she triggers the mark to deal bonus damage.","When teaming up with Spider-Man, using Spider-Web Grapple to hit an enemy already marked with a Spider-Tracer temporarily immobilizes them in place."],
    ["Devil Dinosaur","The Punisher","PRIMAL PUNISHMENT","Adds a new ability. Upon activation, Primal Bite is replaced. Devil Dinosaur gains 2 magnetic cannons that can be fired forward; the cannonballs detonate when hitting enemies or the environment.","When teaming up with The Punisher, the duo can request an interaction. Once accepted, The Punisher rides atop Devil Dinosaur, restricting him to only Adjudication/Deliverance and Scourge Grenade while disabling other abilities. While mounted, The Punisher gains Damage Reduction; Devil Dinosaur absorbs a portion of all damage inflicted on The Punisher."],
    ["Devil Dinosaur","Jeff the Land Shark","SURF & TURF","Impact Beam is replaced by a frontal water spray. This stream damages enemies while providing healing to teammates.","When teaming up with Jeff the Land Shark, Jeff can ride atop Devil Dinosaur's head. While riding, both gain some Damage Reduction and are swirled in therapeutic waters, receiving Continuous Healing. Jeff can only cast Joyful Splash, Aqua Burst, and Healing Bubble during this time."],
    ["Cyclops","Phoenix","SLIM AND RED","Hitting an enemy with Ricochet Force summons the Phoenix Force to ignite them, causing continuous burn damage over a set duration. Hitting an ignited target with Optic Blast or Concussive Beam instantly triggers a percentage of the remaining burn damage as a single burst.","When teaming up with Phoenix, Spark detonations reduce the cooldown of Ricochet Force."],
    ["Cyclops","Gambit","KINETIC KIN","Release stored kinetic energy to enter an enhanced state for a duration. While active, Cyclops gains significantly increased movement speed and jump height.","When teaming up with Gambit, during the enhanced state, the attack speeds for both Optic Blast and Concussive Beam are increased."],
    ["Jubilee","The Hood","HELLFIRE SPARKS","When Attack Speed is enhanced, Energy Plasmoids transform into a hitscan attack that grants self-healing on hit and is capable of dealing critical hits.","When teaming up with The Hood, the Void Magic Mark is never cleared, allowing her to indefinitely sustain the hitscan attack form."],
    ["Jubilee","Blade","VAMPIRIC KIN","Deploy a Vampiric Field. Allies standing within the field gain Life Steal when attacking enemies.","When teaming up with Blade, allies inside the field receive an additional Continuous Healing effect."],
    ["The Hood","Scarlet Witch","CHAOS COLLISION","Gain a new ability. Create an arcane zone that continuously damages enemies and applies stacking Damage and Healing Reduction. Reactivate to teleport to the zone's center.","When teaming up with Scarlet Witch, after teleporting, unleash a magical shockwave, dealing one-time damage to nearby enemies while launching them towards The Hood."],
    ["The Hood","Moon Knight","NO MOON'S SHADOW","Enhances Abyssal Veil into a Lunar Barrier that blocks projectiles. Upon breaking, it detonates, damaging enemies and applying Damage and Healing Reduction. Enemies passing through take damage and are briefly Blinded.","When teaming up with Moon Knight, the Lunar Barrier has greater shield value, and The Hood's attacks that pass through it gain a bounce effect."],
    ["Gorr the God Butcher","Hela","RAGNARÖK","Gain a new ability to morph the All-Black into a scythe and execute a sweeping strike, damaging and briefly Grounding nearby enemies. The weapon stays in scythe form for a short duration.","When teaming up with Hela, the scythe's attack range is expanded. Each hit scatters symbiote fragments, granting Bonus Health to Gorr and nearby allies."],
    ["Gorr the God Butcher","Venom","HIVE MIND","Gain a new ability to fire a Symbiote Claw forward, dealing piercing damage to enemies in its path. Upon reaching max distance, it retracts, launching caught enemies toward Gorr.","When teaming up with Venom, Black Berserkers receive a slight Damage Boost and apply a Slow effect to enemies they strike."],
    ["Dracula","Doctor Strange","VAMPIRIC VERSES","Send piercing blood blades forward, applying Corrosion; they spin at their endpoint.","Doctor Strange enables a second cast to bring the blades back, striking enemies and applying Corrosion along the return path."],
    ["Dracula","Wolverine","FEAST OF FANGS","Generate Blood for a limited period after dropping below half health.","Wolverine raises Dracula's Blood Crystal capacity and increases Blood generation during the low-health window."],
    ["Nightcrawler","Rogue","TIME CRYSTAL","Surge upward and leave an expanding field at the departure point that damages enemies and heals allies. After a short delay, Nightcrawler reappears above the original position and slams down, damaging enemies in the landing area.","When teaming up with Rogue, Nightcrawler reabsorbs the Time Crystal's energy on landing, healing nearby allies, damaging enemies and knocking them up toward Nightcrawler."],
    ["Nightcrawler","Magik","HOPE & SOUL","Each space shift (E's three casts, F's two casts, Shift's one cast) leaves behind a one-time field that damages enemies and heals allies.","When teaming up with Magik, each shift also forms demonic armor, granting Nightcrawler Bonus Health."]
  ].map(([owner,partner,title,base,enhanced]) => [
    owner + '|' + partner,
    {title: title + ' (' + owner + ')', base, enhanced}
  ])));

  function officialTeamupAbilityDetails(record) {
    if (!isOfficialTeamUp(record)) return null;
    // Existing roster records use Deadpool D for the legacy Deadpool entry.
    const abilityName = name => String(name || '').trim().replace(/^Deadpool D$/,'Deadpool');
    const a = abilityName(record.a), b = abilityName(record.b);
    const key = a + '|' + b, reversedKey = b + '|' + a;
    // The ability owner comes first in the catalog. Keep the actual roster name for its portrait.
    const direct = OFFICIAL_TEAMUP_ABILITY_DETAILS[key], reverse = OFFICIAL_TEAMUP_ABILITY_DETAILS[reversedKey];
    if (direct) return {...direct,beneficiary:record.a};
    if (reverse) return {...reverse,beneficiary:record.b};
    return null;
  }
  function applyOfficialTeamupDescriptions(records) {
    (Array.isArray(records) ? records : []).forEach(record => {
      const details = officialTeamupAbilityDetails(record);
      if (!details) return;
      record.reason = details.title + '\nBase Effect: ' + details.base + '\nEnhanced Effect: ' + details.enhanced;
    });
  }
  function renderOfficialTeamupAbilityDescription(card,record) {
    if (!card || !isOfficialTeamUp(record)) return;
    const description = card.querySelector('.rn-post-description .combo-reason,.combo-reason');
    if (!description) return;
    description.classList.add('rn-official-teamup-ability');
    const details = officialTeamupAbilityDetails(record);
    if (details) {
      description.innerHTML =
        '<div class="rn-official-teamup-name">' + esc(details.title) + '</div>' +
        '<div class="rn-official-teamup-effect"><strong>Base Effect:</strong> ' + esc(details.base) + '</div>' +
        '<div class="rn-official-teamup-effect"><strong>Enhanced Effect:</strong> ' + esc(details.enhanced) + '</div>';
    } else {
      description.textContent = 'Open Marvel’s official Team-Up database for this ability’s complete Base Effect and Enhanced Effect.';
    }
    const link = document.createElement('a');
    link.className = 'rn-official-teamup-source-link';
    link.href = String(record.sourceUrl || 'https://www.marvelrivals.com/heroes/teamup.html');
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.textContent = 'VIEW OFFICIAL ABILITY DETAILS';
    description.appendChild(link);
  }
  function cleanSubmitterName(value) {
    return String(value || '').trim().replace(/^submitted by\s*/i,'').trim();
  }
  function makeSubmittedToCommunityStatus() {
    const status = document.createElement('span');
    status.className = 'rn-notebook-submitted-status';
    status.textContent = 'Submitted to Community';
    return status;
  }
  function makeFromCommunityStatus() {
    const status = document.createElement('span');
    status.className = 'rn-notebook-origin-status';
    status.textContent = 'FROM COMMUNITY';
    status.title = 'Imported from the public Community directory';
    return status;
  }
  function renderCounterSubmitter(reason,host,record) {
    if (!reason) return;
    reason.querySelectorAll(
      '.rn-submitted-by,.rn-notebook-counter-submitter,.rn-counter-submitted-by'
    ).forEach(node => node.remove());
  }

  function selectedHeroes(kind) {
    const s = stateRef();
    return kind === 'synergy' ? (s?.ally || []) : (s?.enemy || []);
  }
  function matchesSelection(record,kind,selected) {
    if (kind === 'synergy') {
      return selected.has(identityText(record.a)) || selected.has(identityText(record.b));
    }
    return selected.has(identityText(record.against));
  }
  function isCustomRecord(record,kind) {
    if (!record) return false;
    if (kind === 'synergy' && (
      record.official === true || record.official === 'true' ||
      record.isOfficial === true || record.officialTeamUp === true
    )) return false;
    if (record.importedFromCommunity) return true;
    if (String(record.submittedByEmail || '').trim() || String(record.submittedByName || '').trim()) return true;
    const id = String(record.id || '');
    const source = String(record.source || '');
    if (kind === 'synergy') {
      return /^(combo-|combo-migrated-)/i.test(id)
        || /Community edited|Community synergy|Official Team-Up · user entry/i.test(source);
    }
    return /^(tip-|override-|tip-migrated-|rn-v135-c[0-9]+)/i.test(id)
      || /^(Community edited|Individual override|Community tip|Player-submitted mechanics tip)$/i.test(source);
  }
  function recordTitle(record,kind) {
    return kind === 'synergy'
      ? String(record.a || '') + ' ' + String(record.b || '')
      : String(record.hero || '') + ' ' + String(record.against || '');
  }
  const bundledDefaultMaps = {synergy:null,counter_tip:null};
  function bundledDefaultMap(kind) {
    if (bundledDefaultMaps[kind]) return bundledDefaultMaps[kind];
    const defaults = kind === 'synergy' ? DEFAULT_COMBOS : DEFAULT_COUNTER_TIPS;
    const normalizer = kind === 'synergy' ? normalizeCombos : normalizeTips;
    const normalized = normalizer(defaults);
    const migrated = typeof window.rnMergeBuiltInRecords === 'function'
      ? window.rnMergeBuiltInRecords(defaults, normalized, normalizer, [])
      : normalized;
    const map = new Map();
    [...(normalized || []), ...(migrated || [])].forEach(record => {
      if (!record?.id) return;
      const id = String(record.id);
      if (!map.has(id)) map.set(id,new Set());
      map.get(id).add(recordFingerprint(record));
    });
    bundledDefaultMaps[kind] = map;
    return map;
  }
  function recordFingerprint(record) {
    const copy = {...(record || {})};
    delete copy.votes;
    delete copy.myVote;
    delete copy.myVoteDirection;
    return JSON.stringify(Object.keys(copy).sort().map(key => [key, copy[key]]));
  }
  function isBundledDefaultRecord(record,kind) {
    const fingerprints = bundledDefaultMap(kind).get(String(record?.id || ''));
    return !!fingerprints && fingerprints.has(recordFingerprint(record));
  }
  function isChangedBundledDefaultRecord(record,kind) {
    const fingerprints = bundledDefaultMap(kind).get(String(record?.id || ''));
    return !!fingerprints && !fingerprints.has(recordFingerprint(record));
  }
  function isOfficialTeamUp(record) {
    if (!record) return false;
    const id = String(record.id || '').trim();
    const source = String(record.source || '').trim();
    return record.official === true || record.official === 'true' ||
      record.isOfficial === true || record.officialTeamUp === true ||
      /^r11-b\d+$/i.test(id) ||
      /^official team-up\b/i.test(source) ||
      /marvel rivals official team-up page/i.test(source);
  }
  function privateRows(kind) {
    return localRecords(kind)
      .filter(record => kind !== 'synergy' || !isOfficialTeamUp(record))
      .filter(record => String(record.source || '') !== 'Player-submitted mechanics tip')
      .filter(record => !/^rn-v135-c\d+$/i.test(String(record.id || '')))
      .filter(record => /^rn-s115-drac-[cs]\d+$/.test(String(record.id||'')) || !isBundledDefaultRecord(record,kind))
      .filter(record => /^rn-s115-drac-[cs]\d+$/.test(String(record.id||'')) || isCustomRecord(record,kind) || isChangedBundledDefaultRecord(record,kind));
  }
  function legacyCommunityRows(kind) {
    // Community tabs now show only rows explicitly published to the shared
    // Community directory. Bundled legacy creator examples are not submissions.
    return [];
  }
  function combineCommunityRows(kind,remoteRows) {
    const rows = Array.isArray(remoteRows) ? remoteRows.slice() : [];
    const sourceIds = new Set(rows.flatMap(row => [
      String(row?.source_id || ''),
      String(row?.payload?.id || '')
    ]).filter(Boolean));
    legacyCommunityRows(kind).forEach(row => {
      if (!sourceIds.has(String(row.source_id))) rows.push(row);
    });
    return rows;
  }
  function communityRows(panel) {
    return panel.rows.filter(row => row.payload &&
      (panel.kind !== 'synergy' || !isOfficialTeamUp(row.payload)));
  }
  function normalizeCommunityRecord(row,kind) {
    const payload = row.payload && typeof row.payload === 'object' ? Object.assign({},row.payload) : {};
    const votes = communityApi.voteSummary(kind,row.id);
    payload.id = String(row.id);
    payload.communityThreadKey = 'community-matchup:' + String(row.id);
    payload.votes = Math.max(0,Math.trunc(Number(votes.count) || 0));
    payload.myVote = Number(votes.direction) === 1;
    payload.myVoteDirection = Number(votes.direction) || 0;
    payload.source = String(row.submitted_by_name || 'Community member');
    payload.sourceUrl = '';
    payload.official = false;
    payload.isOfficial = false;
    return payload;
  }
  function mountFor(kind) {
    return kind === 'synergy' ? $('comboResults') : $('counterResults');
  }
  function relatedHeader(mount) {
    return mount?.previousElementSibling || null;
  }
  function makeButton(action,id,label,extraClass) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'rn-notebook-inline-action' + (extraClass ? ' ' + extraClass : '');
    button.dataset.rnAction = action;
    button.dataset.rnId = String(id);
    button.textContent = label;
    return button;
  }
  function canDeleteSubmission(row) {
    if (!row?.id) return false;
    const own = communityApi.currentUserId();
    return (!!own && own === String(row.owner_id || '')) || communityApi.isAdmin();
  }
  function appendSubmissionDeleteButton(host,row) {
    if (!host || !canDeleteSubmission(row) || host.querySelector('[data-rn-action="delete-submission"]')) return;
    const button = makeButton('delete-submission',row.id,'DELETE SUBMISSION','rn-notebook-delete');
    button.title = 'Delete this public Community submission';
    host.appendChild(button);
  }
  function appendDateSubmittedFooter(host,row) {
    if(!host||!row)return;
    host.querySelectorAll(':scope > .rn-community-date-submitted').forEach(node=>node.remove());
    // Display the original publication timestamp on every public Community entry.
    const rawDate=row.created_at;
    if(!rawDate)return;
    const submittedDate=new Date(rawDate);
    if(!Number.isFinite(submittedDate.getTime()))return;
    const isoDate=submittedDate.toISOString().slice(0,10);
    const date=document.createElement('span');
    date.className='rn-community-date-submitted';
    date.textContent='Date Submitted: '+isoDate;
    date.setAttribute('aria-label','Date submitted '+isoDate);
    date.title='ISO 8601 date (UTC)';
    host.appendChild(date);
  }
  function makeNotebookCommentsReadOnly(card) {
    if (!card) return;
    card.querySelectorAll('[data-community-comment-panel]').forEach(panel => {
      panel.setAttribute('data-community-comment-readonly','true');
      panel.querySelector('[data-community-comment-form]')?.remove();
      panel.querySelectorAll('[data-community-comment-delete]').forEach(button => button.remove());
    });
  }
  function importedLocalId(kind,rowId) {
    return (kind === 'synergy' ? 'combo-community-' : 'tip-community-') + String(rowId);
  }
  function alreadyImported(row,kind) {
    const mine = communityApi.currentUserId() === String(row.owner_id || '');
    const uniqueId = importedLocalId(kind,row.id);
    return localRecords(kind).some(record =>
      String(record.communitySourceId || '') === String(row.id)
      || String(record.id || '') === uniqueId
    ) || (mine && localRecords(kind).some(record => String(record.id || '') === String(row.source_id || '')));
  }
  function identityText(value) {
    return String(value ?? '').trim().replace(/\s+/g,' ').toLocaleLowerCase();
  }
  function samePublishedContent(kind,record,row) {
    const payload=row?.payload&&typeof row.payload==='object'?row.payload:{};
    if(kind==='synergy') {
      const localPair=[identityText(record?.a),identityText(record?.b)].sort().join('|||');
      const publicPair=[identityText(payload.a),identityText(payload.b)].sort().join('|||');
      return !!(identityText(record?.a)&&identityText(record?.b))
        && localPair===publicPair
        && identityText(record?.reason)===identityText(payload.reason);
    }
    return identityText(record?.hero)===identityText(payload.hero)
      && identityText(record?.against)===identityText(payload.against)
      && identityText(record?.tier)===identityText(payload.tier)
      && identityText(record?.reason)===identityText(payload.reason);
  }
  function isUnchangedCommunityImport(record,kind) {
    if(!record?.importedFromCommunity)return false;
    const snapshot=record.communityImportSnapshot;
    if(!snapshot||typeof snapshot!=='object')return false;
    if(kind==='synergy'){
      return identityText(record.a)===identityText(snapshot.a)
        &&identityText(record.b)===identityText(snapshot.b)
        &&identityText(record.reason)===identityText(snapshot.reason);
    }
    return identityText(record.hero)===identityText(snapshot.hero)
      &&identityText(record.against)===identityText(snapshot.against)
      &&identityText(record.tier)===identityText(snapshot.tier)
      &&identityText(record.reason)===identityText(snapshot.reason);
  }
  function publishedRowForPrivateRecord(panel,recordId,record) {
    const id=String(record?.id||recordId||'');
    const prefix=panel.kind==='synergy'?'combo-community-':'tip-community-';
    const idCommunity=id.startsWith(prefix)?id.slice(prefix.length):'';
    const sourceId=String(record?.communitySourceId||record?.communityMatchupId||idCommunity||'');
    const ownerId=communityApi.currentUserId();
    const rows=(panel.rows||[]).filter(row=>String(row.content_type||panel.kind)===String(panel.kind));
    const direct=rows.find(row =>
      (sourceId && String(row.id)===sourceId) ||
      (ownerId && String(row.owner_id)===ownerId && String(row.source_id)===String(recordId))
    );
    if(direct)return direct;
    // Legacy local copies may not retain the Community UUID. Only link an
    // exact content match from this same account when the match is unique.
    if(!ownerId||!record)return null;
    const matches=rows.filter(row=>
      String(row.owner_id)===ownerId && samePublishedContent(panel.kind,record,row)
    );
    if(matches.length!==1)return null;
    const match=matches[0];
    record.communityMatchupId=String(match.id);
    record.communitySourceId=String(match.id);
    record.communityThreadKey='community-matchup:'+String(match.id);
    window.persist?.();
    return match;
  }
  function bindCommunityThread(card,row,kind,record=null,additionalRows=[]) {
    if(!card||!row?.id)return;
    const key='community-matchup:'+String(row.id);
    const toggle=card.querySelector('[data-community-comment-toggle]');
    const panel=card.querySelector('[data-community-comment-panel]');
    const aliases=new Set();
    const addAlias=value=>{
      const alias=String(value||'').trim().slice(0,500);
      if(alias&&alias!==key)aliases.add(alias);
    };
    addAlias(toggle?.getAttribute('data-community-comment-toggle'));
    addAlias(record?.communityThreadKey);
    const relatedTargets=new Set();
    (additionalRows||[]).forEach(relatedRow=>{
      if(!relatedRow?.id)return;
      addAlias('community-matchup:'+String(relatedRow.id));
      if(relatedRow.source_id)addAlias('community-matchup:'+String(relatedRow.source_id));
      const payload=relatedRow.payload&&typeof relatedRow.payload==='object'?relatedRow.payload:{};
      if(kind==='counter_tip'){
        const relatedHero=String(payload.hero||'').trim();
        const against=String(payload.against||'').trim();
        if(relatedHero&&against){addAlias('counter:'+relatedHero+':'+against);relatedTargets.add(against);}
      }else{
        addAlias('synergy:'+String(relatedRow.id));
        if(relatedRow.source_id)addAlias('synergy:'+String(relatedRow.source_id));
      }
    });
    const sourceId=String(row.source_id||'');
    if(kind==='synergy'){
      addAlias('synergy:'+String(row.id));
      if(sourceId)addAlias('synergy:'+sourceId);
      if(record?.id)addAlias('synergy:'+String(record.id));
    }else{
      const heroName=String(card.getAttribute('data-counter-suggestion')||record?.hero||row.payload?.hero||'').trim();
      const targets=[...card.querySelectorAll('.rn-post-target-chip')].map(chip=>
        String(chip.lastElementChild?.textContent||'').trim()
      ).filter(Boolean).sort((a,b)=>a.localeCompare(b));
      if(heroName&&targets.length)addAlias('counter:'+heroName+':'+targets.join('|'));
      if(heroName&&relatedTargets.size)addAlias('counter:'+heroName+':'+[...new Set([...targets,...relatedTargets])].sort((a,b)=>a.localeCompare(b)).join('|'));
      if(heroName&&record?.against)addAlias('counter:'+heroName+':'+String(record.against));
      if(heroName&&row.payload?.against)addAlias('counter:'+heroName+':'+String(row.payload.against));
    }
    const aliasValue=JSON.stringify([...aliases]);
    const appState=stateRef();
    const openThreads=Array.isArray(appState?.openCommunityCommentThreads)?appState.openCommunityCommentThreads:[];
    const wasOpen=!!panel&&(!panel.hidden||openThreads.includes(key)||[...aliases].some(alias=>openThreads.includes(alias)));
    if(wasOpen&&panel){
      panel.hidden=false;
      appState.openCommunityCommentThreads=[...new Set([...openThreads,key])];
    }
    if(toggle){
      toggle.setAttribute('data-community-comment-toggle',key);
      toggle.setAttribute('data-comment-thread-aliases',aliasValue);
      toggle.setAttribute('aria-expanded',String(panel?.hidden===false));
    }
    if(panel){
      panel.setAttribute('data-community-comment-panel',key);
      panel.setAttribute('data-comment-thread',key);
      panel.setAttribute('data-comment-thread-aliases',aliasValue);
      const form=panel.querySelector('[data-community-comment-form]');
      if(form){
        form.setAttribute('data-comment-thread',key);
        form.setAttribute('data-comment-thread-aliases',aliasValue);
      }
    }
  }
  function moveSynergySubmitter(card,actionHost,record,row) {
    if(!card||!actionHost)return;
    card.querySelectorAll(
      '.rn-post-byline,.rn-submitted-by,.rn-counter-submitted-by,.rn-post-source-attribution'
    ).forEach(node=>node.remove());
    if(!row)return;
    const name=String(row.submitted_by_name || 'Community member').trim() || 'Community member';
    const byline=document.createElement('div');
    byline.className='rn-post-byline rn-notebook-synergy-submitter';
    byline.textContent='Submitted by '+name;
    byline.setAttribute('data-rn-submitter-line','true');
    const actionRow=card.querySelector('.rn-post-actions')||actionHost;
    actionRow.insertAdjacentElement('afterend',byline);
  }
  function addToNotebookButton(row,kind) {
    const imported = alreadyImported(row,kind);
    const button = makeButton('import',row.id,'ADD TO MY NOTEBOOK','rn-notebook-import');
    button.dataset.rnAlreadyImported = imported ? 'true' : 'false';
    if (imported) {
      button.classList.add('already-in-notebook');
      button.title = 'Already in My Notebook. Click to see a reminder.';
    }
    return button;
  }
  function communityVoteButton(row,kind) {
    const vote=communityApi.voteSummary(kind,row.id);
    const direction=Number(vote.direction)===1;
    const count=Math.max(0,Math.trunc(Number(vote.count)||0));
    const button=document.createElement('button');
    button.type='button';
    button.className='vote-btn rn-post-vote'+(direction?' voted':'');
    button.dataset.rnAction='vote';
    button.dataset.rnId=String(row.id);
    button.setAttribute('aria-pressed',String(direction));
    button.title=direction?'Remove your upvote':'Upvote this community entry';
    button.textContent='▲ '+count;
    return button;
  }
  function decorateSynergyCards(panel,rows,isCommunity) {
    const mount=panel.mount;
    const rowById=new Map(rows.map(row=>[String(row.id),row]));
    mount.querySelectorAll('.synergy-post,.synergy-match-card').forEach(card=>{
      const idButton=card.querySelector('[data-edit-combo],[data-vote-combo]');
      const id=String(idButton?.dataset.editCombo||idButton?.dataset.voteCombo||'');
      const actionHost=card.querySelector('.rn-post-actions')||card.querySelector('.combo-foot .reason-actions');
      if(!id||!actionHost)return;

      const nativeVote=card.querySelector('[data-vote-combo]');
      if(isCommunity){
        const row=rowById.get(id);
        if(!row)return;
        card.querySelectorAll('[data-edit-combo],[data-edit-combo-rule],[data-vote-combo-rule]').forEach(button=>button.remove());
        card.querySelectorAll('.rn-notebook-upvote').forEach(button=>button.remove());

        // The native Synergies renderer already places the directional up/down
        // vote stack and comments together in .rn-synergy-community-actions.
        // The old decorator added a second one-button vote into .rn-post-actions.
        // Keep the existing vote stack as the only voting control.
        const description=card.querySelector('.rn-post-description');
        let communityRow=card.querySelector('.rn-synergy-community-actions,.rn-matchup-community-actions');
        const legacy=!!row.legacyBundled;

        let importButton=card.querySelector('[data-rn-action="import"]');
        if(!importButton)importButton=addToNotebookButton(row,panel.kind);

        let deleteButton=card.querySelector('[data-rn-action="delete-submission"]');
        if(!legacy){
          if(!deleteButton){
            const temporaryHost=document.createElement('div');
            appendSubmissionDeleteButton(temporaryHost,row);
            deleteButton=temporaryHost.querySelector('[data-rn-action="delete-submission"]');
          }
        }else{
          deleteButton?.remove();
          deleteButton=null;
        }

        // Place import/delete controls immediately under the description, as in
        // Community Counterpicker, rather than in the header/actions line.
        let submissionActions=card.querySelector('.rn-synergy-community-submit-actions');
        if(!submissionActions){
          submissionActions=document.createElement('div');
          submissionActions.className='rn-synergy-community-submit-actions';
        }
        submissionActions.replaceChildren();
        if(importButton)submissionActions.appendChild(importButton);
        if(deleteButton)submissionActions.appendChild(deleteButton);
        if(description){
          description.insertAdjacentElement('afterend',submissionActions);
        }else if(communityRow){
          communityRow.insertAdjacentElement('beforebegin',submissionActions);
        }else{
          card.appendChild(submissionActions);
        }

        // Move points out of the coloured badge and into the bottom vote row as
        // simple text, matching the Community Counterpicker contribution label.
        const pointNode=actionHost.querySelector('.rn-post-points')
          ||communityRow?.querySelector('.rn-post-points,.rn-synergy-contribution-points');
        const pointText=String(pointNode?.textContent||'').replace(/\s+/g,' ').trim();
        pointNode?.remove();
        communityRow?.querySelectorAll('.rn-synergy-community-points').forEach(node=>node.remove());
        if(!legacy&&!communityRow){
          communityRow=document.createElement('div');
          communityRow.className='rn-matchup-community-actions rn-synergy-community-actions';
          card.appendChild(communityRow);
        }
        if(!legacy&&communityRow){
          const hasDirectionalStack=!!communityRow.querySelector('.rn-reddit-vote-stack,[data-rn-vote-direction],.rn-reddit-vote');
          if(!hasDirectionalStack){
            communityRow.insertBefore(communityVoteButton(row,panel.kind),communityRow.firstChild);
          }
          if(pointText){
            const points=document.createElement('span');
            points.className='rn-synergy-community-points';
            points.textContent=pointText;
            communityRow.appendChild(points);
          }
        }else if(legacy){
          card.querySelectorAll('[data-community-comment-toggle],[data-community-comment-panel]').forEach(node=>node.remove());
        }
        if(!communityRow&&String(row.owner_id||'')===communityApi.currentUserId()){
          communityRow=document.createElement('div');
          communityRow.className='rn-matchup-community-actions rn-synergy-community-actions rn-community-date-footer';
          card.appendChild(communityRow);
        }
        appendDateSubmittedFooter(communityRow,row);

        moveSynergySubmitter(card,actionHost,null,row);
        // Remove the old header-level controls, including the duplicate upvote.
        actionHost.querySelectorAll(
          '[data-rn-action="vote"],[data-vote-combo],[data-vote-combo-rule],.rn-post-vote,.vote-btn,.rn-reddit-vote-stack'
        ).forEach(node=>node.remove());
        actionHost.remove();

        // Keep the public comment panel immediately after the vote row so its
        // existing Community toggle continues to target the correct discussion.
        const commentPanel=communityRow?.nextElementSibling?.matches?.('[data-community-comment-panel]')
          ?communityRow.nextElementSibling
          :card.querySelector('[data-community-comment-panel]');
        const submitter=card.querySelector('.rn-notebook-synergy-submitter');
        if(submitter){
          if(commentPanel)commentPanel.insertAdjacentElement('afterend',submitter);
          else if(communityRow)communityRow.insertAdjacentElement('afterend',submitter);
        }
        if(!legacy)bindCommunityThread(card,row,panel.kind,null);
        return;
      }

      const record=findPrivateRecord(panel.kind,id);
      if(!record)return;
      if(isOfficialTeamUp(record)){
        card.querySelectorAll(
          '[data-edit-combo],[data-edit-combo-rule],[data-vote-combo],[data-vote-combo-rule],' +
          '[data-rn-action="submit"],[data-rn-action="vote"],[data-community-comment-toggle],' +
          '[data-community-comment-panel],.rn-notebook-upvote'
        ).forEach(button=>button.remove());
        card.querySelectorAll('.rn-post-byline,.rn-submitted-by,.rn-post-source-attribution')
          .forEach(node=>node.remove());
        return;
      }
      makeNotebookCommentsReadOnly(card);
      const fromCommunity=isUnchangedCommunityImport(record,panel.kind);
      const published=record.importedFromCommunity&&!fromCommunity
        ? null
        : publishedRowForPrivateRecord(panel,id,record);
      card.querySelectorAll('.rn-notebook-upvote').forEach(button=>button.remove());
      if(published){
        const sharedVote=communityVoteButton(published,panel.kind);
        if(nativeVote)nativeVote.replaceWith(sharedVote);
        else if(!actionHost.querySelector('[data-rn-action="vote"]'))actionHost.insertBefore(sharedVote,actionHost.firstChild);
        bindCommunityThread(card,published,panel.kind,record);
      }

      let editButton=card.querySelector('.rn-post-category-edit [data-edit-combo],.rn-post-category-edit [data-edit-combo-rule]');
      if(!editButton) editButton=card.querySelector('[data-edit-combo],.edit-btn');
      let submitButton=card.querySelector('[data-rn-action="submit"]');
      const existingSubmitButtons=[...card.querySelectorAll('[data-rn-action="submit"]')];
      existingSubmitButtons.slice(1).forEach(button=>button.remove());
      let submittedStatus=card.querySelector('.rn-notebook-submitted-status');

      let actionStatus;
      if(fromCommunity){
        existingSubmitButtons.forEach(button=>button.remove());
        submittedStatus?.remove();
        actionStatus=makeFromCommunityStatus();
      }else if(published){
        existingSubmitButtons.forEach(button=>button.remove());
        if(!submittedStatus) submittedStatus=makeSubmittedToCommunityStatus();
        actionStatus=submittedStatus;
      }else{
        submittedStatus?.remove();
        if(!submitButton) submitButton=makeButton('submit',id,'SUBMIT TO COMMUNITY','rn-notebook-submit');
        actionStatus=submitButton;
      }

      if(editButton){
        let actionPair=card.querySelector('.rn-notebook-synergy-edit-actions');
        if(!actionPair){
          actionPair=document.createElement('span');
          actionPair.className='rn-notebook-synergy-edit-actions';
          editButton.insertAdjacentElement('beforebegin',actionPair);
        }
        actionPair.replaceChildren(actionStatus,editButton);
      }else{
        actionHost.appendChild(actionStatus);
      }
      moveSynergySubmitter(card,actionHost,record,null);
    });
  }
  function decorateCounterCards(panel,rows,isCommunity) {
    const mount=panel.mount;
    const rowById=new Map(rows.map(row=>[String(row.id),row]));
    mount.querySelectorAll('.counter-post,.pick-card.counter-suggestion').forEach(card=>{
      const postActions=card.querySelector('.rn-post-actions');
      const topVote=postActions?.querySelector('[data-vote-counter],[data-vote-groupcounter]');
      const topId=String(topVote?.getAttribute('data-vote-counter')||'');
      const topRecord=!isCommunity&&topId?findPrivateRecord(panel.kind,topId):null;
      const topRow=isCommunity?(topId?rowById.get(topId):null):(topRecord?publishedRowForPrivateRecord(panel,topId,topRecord):null);
      const cardHero=String(card.getAttribute('data-counter-suggestion')||'').trim();
      const cardTargets=[...card.querySelectorAll('.rn-post-target-chip')].map(chip=>
        String(chip.lastElementChild?.textContent||'').trim()
      ).filter(Boolean);
      if (isAlly(cardHero)) markActive(card,card.querySelector('.rn-post-header-copy'));
      const relatedRows=(panel.rows||[]).filter(row=>{
        const payload=row?.payload&&typeof row.payload==='object'?row.payload:{};
        return String(row.content_type||panel.kind)===String(panel.kind)
          && identityText(payload.hero)===identityText(cardHero)
          && cardTargets.some(target=>identityText(target)===identityText(payload.against));
      });
      const threadRow=topRow||relatedRows[0]||null;

      if(isCommunity){
        // The native Counterpicker card has one primary submitter line after
        // the matchup details. Rebuild it from the canonical Community row so
        // it cannot inherit a stale source label or be left inside the header.
        card.querySelectorAll(':scope > .rn-post-byline.rn-counter-submitted-by').forEach(node=>node.remove());
        if(threadRow){
          let primaryByline=card.querySelector(':scope > .rn-community-counter-submitter');
          if(!primaryByline){
            primaryByline=document.createElement('div');
            primaryByline.className='rn-community-counter-submitter';
          }
          const primaryName=String(threadRow.submitted_by_name||threadRow.payload?.submittedByName||'Community member').trim();
          primaryByline.textContent='Submitted by '+(primaryName||'Community member');
          const matchupBody=card.querySelector(':scope > .counter-card-body');
          if(matchupBody)matchupBody.insertAdjacentElement('afterend',primaryByline);
          else card.appendChild(primaryByline);
        }
        topVote?.remove();
        const liveTopRow = topRow && !topRow.legacyBundled
          ? topRow
          : relatedRows.find(row => !row.legacyBundled) || null;
        if(liveTopRow&&postActions)postActions.insertBefore(communityVoteButton(liveTopRow,panel.kind),postActions.firstChild);
        if(liveTopRow)bindCommunityThread(card,liveTopRow,panel.kind,null,relatedRows.filter(row => !row.legacyBundled));
        else card.querySelectorAll('[data-community-comment-toggle],[data-community-comment-panel]').forEach(node=>node.remove());
      }else{
        card.querySelectorAll(
          '.rn-post-byline,.rn-submitted-by,.rn-counter-submitted-by,.rn-notebook-counter-submitter'
        ).forEach(node=>node.remove());
        makeNotebookCommentsReadOnly(card);
        if(topRow&&postActions){
          const sharedVote=communityVoteButton(topRow,panel.kind);
          if(topVote)topVote.replaceWith(sharedVote);
          else if(!postActions.querySelector('[data-rn-action="vote"]'))postActions.insertBefore(sharedVote,postActions.firstChild);
        }
        if(threadRow)bindCommunityThread(card,threadRow,panel.kind,topRecord,relatedRows);
      }

      card.querySelectorAll('.reason').forEach(reason=>{
        const legacyVotes=[...reason.querySelectorAll('[data-vote-counter],[data-vote-groupcounter]')];
        const editButton=reason.querySelector('[data-edit-counter],[data-edit-generated-counter]');
        const id=String(editButton?.getAttribute('data-edit-counter')||legacyVotes[0]?.getAttribute('data-vote-counter')||'');
        const host=reason.querySelector('.reason-bottom-actions')||reason.querySelector('.reason-bottom-row')||reason;
        const reasonActions=reason.querySelector('.reason-actions');
        if(!id)return;

        if(isCommunity){
          const row=rowById.get(id);
          legacyVotes.forEach(button=>button.remove());
          reason.querySelectorAll('[data-edit-counter],[data-edit-generated-counter]').forEach(button=>button.remove());
          if(!row)return;
          if(row.legacyBundled){
            reason.querySelectorAll('[data-community-comment-toggle],[data-community-comment-panel]').forEach(node=>node.remove());
            if(!host.querySelector('[data-rn-action="import"]'))host.appendChild(addToNotebookButton(row,panel.kind));
            return;
          }
          // The card header already carries the top matchup's vote control.
          if(reasonActions&&String(row.id)!==String(topRow?.id||'')){
            reasonActions.appendChild(communityVoteButton(row,panel.kind));
          }
          if(!host.querySelector('[data-rn-action="import"]'))host.appendChild(addToNotebookButton(row,panel.kind));
          appendSubmissionDeleteButton(host,row);
          const submitter = String(row.submitted_by_name || row.payload?.submittedByName || 'Community member').trim();
          let byline = reason.querySelector(':scope > .rn-notebook-counter-submitter');
          if (!byline) {
            byline = document.createElement('div');
            byline.className = 'rn-notebook-counter-submitter';
          }
          byline.textContent = 'Submitted by ' + (submitter || 'Community member');
          if(String(row.id)===String(threadRow?.id||'')){
            // The primary attribution lives below the complete matchup body.
            byline.remove();
          }else{
            const reasonText = reason.querySelector('.reason-text');
            const actions = reason.querySelector('.reason-bottom-actions');
            if (reasonText) reasonText.insertAdjacentElement('afterend',byline);
            else if (actions) actions.insertAdjacentElement('beforebegin',byline);
            else if (byline.parentElement !== reason) reason.appendChild(byline);
          }
          appendDateSubmittedFooter(host,row);
          return;
        }

        const record=findPrivateRecord(panel.kind,id);
        if(!record)return;
        renderCounterSubmitter(reason,host,record);
        const fromCommunity=isUnchangedCommunityImport(record,panel.kind);
        const published=record.importedFromCommunity&&!fromCommunity
          ? null
          : publishedRowForPrivateRecord(panel,id,record);
        if(published){
          // Keep one upvote control per public submission UUID in the rendered card.
          if(String(published.id)===String(topRow?.id||'')){
            legacyVotes.forEach(button=>button.remove());
          }else if(reasonActions){
            const sharedVote=communityVoteButton(published,panel.kind);
            if(legacyVotes[0])legacyVotes[0].replaceWith(sharedVote);
            else reasonActions.appendChild(sharedVote);
            legacyVotes.slice(1).forEach(button=>button.remove());
          }
        }

        let editControl=host.querySelector('[data-edit-counter],[data-edit-generated-counter]');
        host.querySelectorAll('[data-rn-action="submit"],.rn-notebook-submitted-status,.rn-notebook-origin-status').forEach(node=>node.remove());
        let submitOrStatus;
        if(fromCommunity){
          submitOrStatus=makeFromCommunityStatus();
        }else if(published){
          submitOrStatus=makeSubmittedToCommunityStatus();
        }else{
          submitOrStatus=makeButton('submit',id,'SUBMIT TO COMMUNITY','rn-notebook-submit');
        }
        let actionPair=host.querySelector('.rn-notebook-synergy-edit-actions');
        if(!actionPair){
          actionPair=document.createElement('span');
          actionPair.className='rn-notebook-synergy-edit-actions';
          if(editControl)editControl.insertAdjacentElement('beforebegin',actionPair);
          else host.appendChild(actionPair);
        }
        actionPair.replaceChildren(submitOrStatus);
        if(editControl)actionPair.appendChild(editControl);
      });
    });
  }
  function isAlly(name) {
    return selectedHeroes('synergy').some(ally => identityText(ally) === identityText(name));
  }

  function markActive(card,host,label='Active') {
    card.classList.add('rn-interaction-active');
    const badge = document.createElement('span');
    badge.className = 'rn-active-badge';
    badge.textContent = label;
    host.appendChild(badge);
  }

  function matchesFocusedTeamUp(record,focus) {
    if (!focus || !isOfficialTeamUp(record) || String(record.id || '') !== focus.id) return false;
    const a = identityText(record.a), b = identityText(record.b);
    const ally = identityText(focus.ally), suggestion = identityText(focus.hero);
    return (a===ally && b===suggestion) || (a===suggestion && b===ally);
  }

  function markDraftTarget(entry,focus) {
    const label = focus.teamUp ? 'Team-Up' : 'Notebook';
    entry.classList.add(focus.teamUp ? 'rn-teamup-target' : 'rn-notebook-target');
    entry.tabIndex = -1;
    entry.setAttribute('aria-label',focus.teamUp
      ? focus.hero+' + '+focus.teamUp.ally+' selected Team-Up'
      : focus.hero+' selected Notebook entry');
    const banner = document.createElement('div');
    banner.className = 'rn-draft-banner';
    banner.textContent = label+' · '+focus.hero;
    const dismiss = document.createElement('button');
    dismiss.type = 'button';
    dismiss.dataset.rnAction = 'dismiss-highlight';
    dismiss.setAttribute('aria-label','Clear '+label+' highlight');
    dismiss.textContent = '×';
    banner.appendChild(dismiss);
    entry.prepend(banner);
  }

  function renderSynergyGroups(panel,records,rows,isCommunity) {
    const cardRenderer = window.comboCardHtml;
    if (!records.length) {
      return window.rnEmptyRecommendationColumns?.(
        'synergy',
        'No saved synergies or Team-Ups match these allies and filters.'
      ) || '<div class="empty-state">No saved synergies or Team-Ups match these allies and filters.</div>';
    }
    if (typeof cardRenderer !== 'function') {
      return '<div class="empty-state">The original Synergy card renderer is not available. Refresh the page.</div>';
    }

    const staging = document.createElement('div');
    const stagingList = document.createElement('div');
    stagingList.className = 'combo-list rn-notebook-private-synergy-staging';
    staging.appendChild(stagingList);

    const entriesByCard = new Map();
    records.forEach(record => {
      const a = String(record.a || '').trim();
      const b = String(record.b || '').trim();
      if (!a || !b || identityText(a) === identityText(b)) return;
      const aSelected = isAlly(a), bSelected = isAlly(b);
      if (!aSelected && !bSelected) return;
      const holder = document.createElement('div');
      holder.innerHTML = String(cardRenderer(record) || '');
      const card = holder.querySelector('.synergy-post,.synergy-match-card');
      if (!card) return;
      if (isOfficialTeamUp(record)) renderOfficialTeamupAbilityDescription(card,record);
      stagingList.appendChild(card);
      entriesByCard.set(card,{record,a,b,aSelected,bSelected});
    });

    // Decorate each interaction once, before either hero takes a copy of its controls.
    decorateSynergyCards({...panel,mount:staging},rows,isCommunity);

    // Official built-ins share the same grouped-card layout, but are strictly
    // read-only and never expose Community, vote, comment, edit or submit actions.
    for (const [card,entryData] of entriesByCard) {
      if (!isOfficialTeamUp(entryData.record)) continue;
      card.querySelectorAll(
        '.rn-notebook-inline-action,[data-rn-action],' +
        '.vote-btn,.rn-post-vote,.rn-reddit-vote-stack,[data-rn-vote-direction],' +
        '[data-vote-combo],[data-vote-combo-rule],[data-edit-combo],[data-edit-combo-rule],' +
        '.edit-btn,[data-community-comment-toggle],[data-community-comment-panel],' +
        '.rn-post-comment-toggle,.rn-notebook-synergy-submitter,.rn-submitted-by'
      ).forEach(node => node.remove());
      card.querySelectorAll('.rn-synergy-community-actions,.rn-matchup-community-actions').forEach(row => {
        [...row.children].forEach(child => {
          if (!child.classList.contains('rn-post-points')) child.remove();
        });
      });
      card.querySelectorAll('.rn-post-byline,.rn-post-source-attribution')
        .forEach(node => node.remove());
    }

    const groups = new Map();
    function addSuggestion(card,record,teamMember,suggestion) {
      const key = identityText(suggestion);
      const points = Math.max(0,Math.round(Number(synergyPoints(record)) || 0));
      if (!groups.has(key)) {
        groups.set(key,{key,suggestion,entries:[],totalPoints:0,active:isAlly(suggestion)});
      }
      const group = groups.get(key);
      group.entries.push({card,record,teamMember,points});
      group.totalPoints += points;
    }
    // A selected pair contributes once to each hero, independent of storage or pick order.
    for (const [card,{record,a,b,aSelected,bSelected}] of entriesByCard) {
      if (aSelected) addSuggestion(card,record,a,b);
      if (bSelected) addSuggestion(aSelected ? card.cloneNode(true) : card,record,b,a);
    }

    const roles = ['Vanguard','Duelist','Strategist'];
    const byRole = new Map(roles.map(role => [role,[]]));
    const roleForSuggestion = name => {
      const suggestedRole = hero(name)?.role;
      if (typeof roleColumnForRole === 'function') return roleColumnForRole(suggestedRole);
      const normalized = String(suggestedRole || '').toLowerCase();
      return normalized === 'vanguard' ? 'Vanguard' :
        (normalized === 'strategist' || normalized === 'support') ? 'Strategist' : 'Duelist';
    };
    [...groups.values()].forEach(group => {
      const role = roleForSuggestion(group.suggestion);
      (byRole.get(role) || byRole.get('Duelist')).push(group);
    });

    const compareGroups = (a,b) =>
      b.totalPoints - a.totalPoints ||
      String(a.suggestion).localeCompare(String(b.suggestion));
    byRole.forEach(roleGroups => {
      roleGroups.sort(compareGroups);
      roleGroups.forEach(group => group.entries.sort((a,b) =>
        b.points - a.points || String(a.teamMember).localeCompare(String(b.teamMember))
      ));
    });

    const avatarFor = (name,className) => {
      // Resolve portraits from the actual hero name. Pair-array position changes
      // when the selected ally is record.b, so positional cloning can show the
      // wrong portrait for both the suggested hero and the selected teammate.
      const result = document.createElement('span');
      result.className = 'rn-post-pair-avatar ' + className;
      const itemHero = hero(name);
      if (itemHero?.img) {
        const image = document.createElement('img');
        image.src = itemHero.img;
        image.alt = '';
        image.loading = 'lazy';
        image.setAttribute('onerror',"this.parentElement.classList.add('broken');this.remove()");
        result.appendChild(image);
      }
      const initials = String(name || '?').split(/\s+/).map(word => word[0]).slice(0,2).join('');
      const fallback = document.createElement('span');
      fallback.textContent = initials;
      result.appendChild(fallback);
      return result;
    };

    const columns = roles.map(role => {
      const groupsForRole = byRole.get(role) || [];
      const roleClass = typeof roleColumnClass === 'function' ? roleColumnClass(role) : role.toLowerCase();
      const stack = document.createElement('div');
      stack.className = 'rn-role-card-stack';

      if (!groupsForRole.length) {
        const empty = document.createElement('div');
        empty.className = 'rn-role-empty';
        empty.textContent = 'No suggestions';
        stack.appendChild(empty);
      }

      groupsForRole.forEach(group => {
        const parent = document.createElement('article');
        parent.className = 'combo-card synergy-match-card rn-reddit-post rn-synergy-suggestion-post';
        parent.dataset.suggestionHero = group.suggestion;
        parent.dataset.rnCardKey = group.key;

        const header = document.createElement('div');
        header.className = 'rn-synergy-suggestion-header';
        header.appendChild(avatarFor(group.suggestion,'rn-synergy-suggestion-avatar'));

        const title = document.createElement('div');
        title.className = 'rn-synergy-suggestion-title';
        title.textContent = group.suggestion;
        const identity = document.createElement('div');
        identity.className = 'rn-suggestion-identity';
        identity.appendChild(title);
        if (group.active) markActive(parent,identity);
        header.appendChild(identity);

        const meta = document.createElement('div');
        meta.className = 'rn-synergy-header-meta';
        const total = document.createElement('span');
        total.className = 'rn-post-points rn-synergy-total-points';
        const totalValue = document.createElement('strong');
        totalValue.textContent = String(group.totalPoints);
        const totalLabel = document.createElement('span');
        totalLabel.textContent = 'PTS';
        total.append(totalValue,totalLabel);
        meta.appendChild(total);

        const hide = document.createElement('button');
        hide.type = 'button';
        hide.className = 'rn-synergy-collapse-control';
        hide.setAttribute('aria-expanded','true');
        hide.title = 'Hide teammate synergy details';
        hide.textContent = 'HIDE';
        meta.appendChild(hide);
        header.appendChild(meta);
        parent.appendChild(header);

        const list = document.createElement('div');
        list.className = 'rn-synergy-team-list';

        group.entries.forEach(item => {
          const card = item.card;
          const entry = document.createElement('section');
          entry.className = 'rn-synergy-team-entry';
          if (isOfficialTeamUp(item.record)) entry.classList.add('rn-official-teamup-entry');
          // A selected duo appears in two groups. Mark only the one we opened.
          if (!isCommunity && matchesFocusedTeamUp(item.record,panel.draftFocus?.teamUp) &&
              group.key===identityText(panel.draftFocus.hero)) {
            markDraftTarget(entry,panel.draftFocus);
          }

          const entryHeader = document.createElement('div');
          entryHeader.className = 'rn-synergy-team-entry-header';
          let categoryEdit = card.querySelector('.rn-post-actions .rn-post-category-edit');
          if (!categoryEdit) {
            categoryEdit = document.createElement('span');
            categoryEdit.className = 'rn-post-category-edit';
          }
          let actionPair = null;
          if (!isCommunity && !isOfficialTeamUp(item.record)) {
            // Always move the actual edit control, regardless of which native card
            // wrapper currently owns it, then put Submit immediately to its left.
            const editButton = card.querySelector('[data-edit-combo],[data-edit-combo-rule],.edit-btn');
            const submittedStatus = card.querySelector('.rn-notebook-submitted-status,.rn-notebook-origin-status');
            const submitButton = card.querySelector('[data-rn-action="submit"]')
              || (!item.record.generated && !submittedStatus ? makeButton('submit',item.record.id,'SUBMIT TO COMMUNITY','rn-notebook-submit') : null);
            actionPair = card.querySelector('.rn-notebook-synergy-edit-actions') || document.createElement('span');
            actionPair.className = 'rn-notebook-synergy-edit-actions';
            actionPair.replaceChildren();
            if (submittedStatus) actionPair.appendChild(submittedStatus);
            else if (submitButton) actionPair.appendChild(submitButton);
            if (editButton) actionPair.appendChild(editButton);
          }
          entryHeader.appendChild(categoryEdit);

          const identity = document.createElement('div');
          identity.className = 'rn-synergy-team-identity';
          const withLabel = document.createElement('span');
          withLabel.className = 'reason-vs rn-synergy-with-label';
          withLabel.textContent = 'WITH';
          identity.appendChild(withLabel);
          identity.appendChild(avatarFor(item.teamMember,'rn-synergy-team-avatar'));
          const teammateName = document.createElement('strong');
          teammateName.className = 'rn-synergy-team-name';
          teammateName.textContent = item.teamMember;
          identity.appendChild(teammateName);
          entryHeader.appendChild(identity);
          entry.appendChild(entryHeader);

          const description = card.querySelector('.rn-post-description');
          if (description) {
            description.querySelector('.rn-post-section-label')?.remove();
            description.classList.add('rn-synergy-entry-description');
            entry.appendChild(description);
          }

          const importActions = card.querySelector('.rn-synergy-community-submit-actions');
          if (importActions) entry.appendChild(importActions);
          const submittedBy = card.querySelector('.rn-notebook-synergy-submitter,.rn-submitted-by');
          const originalActions = card.querySelector('.rn-post-actions');
          const communityRow = card.querySelector('.rn-synergy-community-actions,.rn-matchup-community-actions');
          const pointsNode = originalActions?.querySelector('.rn-post-points,.points-badge')
            || communityRow?.querySelector('.rn-post-points,.points-badge,.rn-synergy-contribution-points');
          if (pointsNode) {
            pointsNode.classList.add('rn-synergy-contribution-points');
            if (communityRow && !communityRow.contains(pointsNode)) communityRow.appendChild(pointsNode);
          }
          if (communityRow) entry.appendChild(communityRow);
          // Keep the submitter attribution after the vote / comment-count row.
          if (submittedBy) {
            submittedBy.classList.add('rn-synergy-submitted-by');
            entry.appendChild(submittedBy);
          }

          const commentPanel = communityRow?.nextElementSibling?.matches?.('[data-community-comment-panel]')
            ? communityRow.nextElementSibling
            : card.querySelector('[data-community-comment-panel]');
          if (commentPanel && !isOfficialTeamUp(item.record)) entry.appendChild(commentPanel);

          const pocketFooter = card.querySelector('.combo-foot');
          if (pocketFooter) {
            pocketFooter.classList.add('rn-synergy-entry-footer');
            entry.appendChild(pocketFooter);
          }
          if (actionPair) {
            let footerActions = pocketFooter?.querySelector('.reason-actions');
            if (!footerActions) {
              footerActions = document.createElement('div');
              footerActions.className = 'reason-actions rn-synergy-entry-actions';
              entry.appendChild(footerActions);
            } else {
              footerActions.classList.add('rn-synergy-entry-actions');
            }
            footerActions.appendChild(actionPair);
          }

          list.appendChild(entry);
        });

        parent.appendChild(list);
        stack.appendChild(parent);
      });

      const column = document.createElement('section');
      column.className = 'rn-role-column rn-synergy-role-column';
      column.dataset.role = role.toLowerCase();
      const heading = document.createElement('div');
      heading.className = 'rn-role-column-head';
      const pill = document.createElement('span');
      pill.className = 'role-pill ' + roleClass;
      pill.textContent = role;
      const count = document.createElement('span');
      count.className = 'rn-role-column-count';
      count.textContent = groupsForRole.length + (groupsForRole.length === 1 ? ' PICK' : ' PICKS');
      heading.append(pill,count);
      column.append(heading,stack);
      return column;
    });

    const wrapper = document.createElement('div');
    wrapper.className = 'rn-role-columns rn-synergy-columns rn-synergy-role-columns';
    columns.forEach(column => wrapper.appendChild(column));

    const help = document.createElement('div');
    help.className = 'small-help';
    help.textContent = 'Heroes are ranked by total synergy points within each role. Active pairings count once for each teammate.';

    staging.replaceChildren(wrapper,help);
    return staging.innerHTML;
  }

  function notebookExtras(kind,heroes) {
    const synergy = kind === 'synergy';
    const includeOfficial = synergy && $('rnIncludeOfficialTeamups')?.checked !== false;
    const records = includeOfficial ? localRecords(kind).filter(isOfficialTeamUp) : [];
    const groups = $(synergy ? 'rnIncludeGroupSynergyRules' : 'rnIncludeGroupCounterRules');
    if (groups?.checked !== false) {
      const generated = synergy ? window.expandComboRules(heroes) : window.expandGroupRules(heroes);
      for (const row of generated) {
        if (!synergy || includeOfficial || !isOfficialTeamUp(row)) records.push(row);
      }
    }
    return records;
  }

  // Count distinct recommendation cards for each possible pick. A synergy works
  // in both directions, while a counter belongs only on the enemy it counters.
  function rosterCounts(kind,records) {
    const partners = new Map();
    function add(name,partner) {
      const from = identityText(name), to = identityText(partner);
      if (!from || !to || from === to) return;
      if (!partners.has(from)) partners.set(from,new Set());
      partners.get(from).add(to);
    }
    for (const record of records) {
      if (kind === 'synergy') {
        add(record.a,record.b);
        add(record.b,record.a);
      } else {
        add(record.against,record.hero);
      }
    }
    return new Map(Array.from(partners,([name,picks]) => [name,picks.size]));
  }

  function paintRosterCounts(panel) {
    const synergy = panel.kind === 'synergy';
    const grid = $(synergy ? 'synergyRosterGrid' : 'rosterGrid');
    if (!grid) return;
    if (synergy) {
      const partners = panel.teamUpPartners;
      for (const button of grid.querySelectorAll('.hero-card[data-hero]')) {
        const match = partners?.has(identityText(button.dataset.hero)) || false;
        button.classList.toggle('rn-teamup-partner',match);
        if (match && !panel.counts) button.setAttribute('aria-description','Official Team-Up with a selected ally');
        else if (!panel.counts) button.removeAttribute('aria-description');
      }
    }
    if (!panel.counts) {
      grid.querySelectorAll('.rn-hero-count').forEach(badge => {
        badge.closest('.hero-card:not(.rn-teamup-partner)')?.removeAttribute('aria-description');
        badge.remove();
      });
      return;
    }
    for (const button of grid.querySelectorAll('.hero-card[data-hero]')) {
      const count = panel.counts.get(identityText(button.dataset.hero)) || 0;
      const unit = synergy ? (count === 1 ? 'synergy' : 'synergies') : (count === 1 ? 'counterpick' : 'counterpicks');
      let badge = button.querySelector('.rn-hero-count');
      if (!badge) {
        badge = document.createElement('span');
        badge.className = 'rn-hero-count';
        badge.setAttribute('aria-hidden','true');
        button.querySelector('.hero-portrait').appendChild(badge);
      }
      if (badge.textContent !== String(count)) badge.textContent = count;
      badge.classList.toggle('is-empty',count === 0);
      button.setAttribute('aria-description',count + ' available ' + unit);
    }
  }

  function installCountControls() {
    const toggles = [$('rnShowSynergyCounts'),$('rnShowCounterCounts')];
    let enabled = false;
    try { enabled = localStorage.getItem('rnShowRosterCounts') === '1'; } catch (_) {}
    for (const toggle of toggles) {
      toggle.checked = enabled;
      toggle.addEventListener('change',() => {
        for (const control of toggles) control.checked = toggle.checked;
        try { localStorage.setItem('rnShowRosterCounts',toggle.checked ? '1' : '0'); } catch (_) {}
        renderAll();
      });
    }
    // Search rebuilds just the visible portraits. Reuse the full roster totals.
    $('heroSearch').addEventListener('input',() => paintRosterCounts(panels.counter_tip));
    $('synergyHeroSearch').addEventListener('input',() => paintRosterCounts(panels.synergy));
  }

  function renderUsingNativeCards(panel,rows,isCommunity,extras) {
    const records = isCommunity
      ? rows.map(row => normalizeCommunityRecord(row,panel.kind))
      : rows.concat(extras);
    if (panel.kind === 'synergy') {
      if (!isCommunity) applyOfficialTeamupDescriptions(extras.filter(isOfficialTeamUp));
      panel.mount.innerHTML = renderSynergyGroups(panel,records,rows,isCommunity);
    } else {
      renderCounters.call(window,{tips:records});
      decorateCounterCards(panel,rows,isCommunity);
    }
    const focus = panel.draftFocus;
    if (!isCommunity && focus) {
      const cards = panel.mount.querySelectorAll('[data-suggestion-hero],[data-counter-suggestion]');
      const card = [...cards].find(el=>identityText(el.dataset.suggestionHero ||
        el.dataset.counterSuggestion)===identityText(focus.hero));
      if (card) {
        // Reveal just this destination even when Hide All is the current default.
        const flag = panel.kind==='synergy' ? 'rnSynergyBulkInitialized' : 'rnCounterBulkInitialized';
        card.dataset[flag] = 'true';
        if (!focus.teamUp) markDraftTarget(card,focus);
      }
      if (focus.pending) requestAnimationFrame(()=>{
        if (panel.draftFocus!==focus || !focus.pending) return;
        const target = panel.mount.querySelector(focus.teamUp?'.rn-teamup-target':'.rn-notebook-target');
        if (!target) return;
        focus.pending = false;
        target.focus({preventScroll:true});
        // Center shorter cards like Team-Ups. Keep the banner in view for long notes.
        const available = Math.min(innerHeight,target.closest('.result-scroll')?.clientHeight || innerHeight);
        const block = focus.teamUp || target.offsetHeight+130<=available ? 'center' : 'start';
        target.scrollIntoView({block,inline:'nearest',behavior:'instant'});
      });
    }
    window.__rnRefreshCommunityCommentCounts?.(panel.mount);
    window.__rnLoadOpenCommunityComments?.(panel.mount);
  }
  function updateTabBar(panel) {
    const isSynergy = panel.kind === 'synergy';
    const communityLabel = isSynergy ? 'COMMUNITY SYNERGIES' : 'COMMUNITY COUNTERPICKER';
    panel.bar.querySelectorAll('[data-rn-notebook-view]').forEach(button => {
      const active = button.dataset.rnNotebookView === panel.view;
      button.classList.toggle('active',active);
      button.setAttribute('aria-selected',String(active));
    });
    const mine = panel.view === 'mine';
    const groupToggle = $(isSynergy ? 'rnIncludeGroupSynergyRules' : 'rnIncludeGroupCounterRules');
    const groupLabel = groupToggle?.closest('label');
    if (groupLabel) groupLabel.hidden = !mine;
    if (isSynergy) {
      const officialLabel = $('rnIncludeOfficialTeamups')?.closest('label');
      if (officialLabel) officialLabel.hidden = !mine;
    }
    const communityButton = panel.bar.querySelector('[data-rn-notebook-view="community"]');
    if (communityButton) communityButton.textContent = communityLabel;
  }
  function ensureMount(kind) {
    const mount = mountFor(kind);
    if (!mount) return null;
    const panel = panels[kind] || (panels[kind] = {
      kind, mount, view:'mine', rows:[], rowsLoaded:false, loading:false, error:'', loadToken:0, bar:null, header:null
    });
    panel.mount = mount;
    if (!panel.header) panel.header = relatedHeader(mount);
    if (!panel.bar) {
      panel.bar = document.createElement('div');
      panel.bar.className = 'rn-notebook-inline-head';
      panel.bar.innerHTML =
        '<div class="rn-notebook-tabs" role="tablist" aria-label="' +
        (kind === 'synergy' ? 'Synergies' : 'Counterpicker') + ' views">' +
        '<button type="button" class="active" data-rn-notebook-view="mine" role="tab" aria-selected="true">MY NOTEBOOK</button>' +
        '<button type="button" data-rn-notebook-view="community" role="tab" aria-selected="false">' +
        (kind === 'synergy' ? 'COMMUNITY SYNERGIES' : 'COMMUNITY COUNTERPICKER') + '</button></div>';
      panel.bar.addEventListener('click',async event => {
        const tab = event.target.closest('[data-rn-notebook-view]');
        if (!tab) return;
        if (panel.view!==tab.dataset.rnNotebookView) rememberView();
        panel.view = tab.dataset.rnNotebookView === 'community' ? 'community' : 'mine';
        updateTabBar(panel);
        renderPanel(panel);
        if (panel.view === 'community') await loadCommunity(panel);
      });

    }
    if (panel.kind === 'counter_tip') {
      let groupToggle = $('rnIncludeGroupCounterRules');
      let groupLabel = groupToggle?.closest('label');
      if (!groupToggle) {
        groupLabel = document.createElement('label');
        groupLabel.className = 'rn-include-group-counter-rules';
        groupLabel.innerHTML = '<input type="checkbox" id="rnIncludeGroupCounterRules" checked><span>Include Group Rules</span>';
        groupToggle = groupLabel.querySelector('input');
      }
      const counterActions=document.querySelector('#counterPage .result-scroll > .section-title > div');
      if(groupLabel&&counterActions&&groupLabel.parentElement!==counterActions){
        const addButton=counterActions.querySelector('#addCounterBtn');
        if(addButton)addButton.insertAdjacentElement('afterend',groupLabel);
        else counterActions.appendChild(groupLabel);
      }
      if (groupToggle && !groupToggle.dataset.rnNotebookCounterRuleBound) {
        groupToggle.dataset.rnNotebookCounterRuleBound = '1';
        groupToggle.addEventListener('change',() => { const live=panels.counter_tip; if(live) renderPanel(live); });
      }
    }
    if (panel.bar.parentElement !== mount.parentElement) mount.parentElement.insertBefore(panel.bar,mount);
    return panel;
  }
  function renderPanel(panel) {
    const {kind,mount,bar,header,view} = panel;
    const selected = new Set(selectedHeroes(kind).map(identityText));

    // Keep recommendation headings, filters, add actions and notebook tabs visible
    // even when the user has cleared the relevant hero lineup.
    mount.hidden = false;
    mount.style.display = '';
    bar.hidden = false;
    bar.style.display = '';
    if (header) header.style.display = '';
    updateTabBar(panel);
    if (panel.draftFocus && (view!=='mine' || panel.draftFocus.lineup!==JSON.stringify(selectedHeroes(kind)))) {
      panel.draftFocus = null;
    }

    const mine = view === 'mine';
    const showCounts = $(kind === 'synergy' ? 'rnShowSynergyCounts' : 'rnShowCounterCounts').checked;
    const ready = mine || (panel.rowsLoaded && !panel.loading && !panel.error);
    const needRows = ready && (showCounts || selected.size);
    // Use the same eligible records for badges and cards, narrowing to the
    // lineup only after counting. Expand group rules just once per render.
    const rows = !needRows ? [] : mine ? privateRows(kind) : communityRows(panel);
    const extras = mine && needRows
      ? notebookExtras(kind,showCounts ? HEROES.map(hero => hero.name) : selectedHeroes(kind))
      : [];
    if (kind==='synergy') {
      // Reveal only the requested entry when the user's saved filter is off.
      const focus = panel.draftFocus?.teamUp;
      if (mine && focus && !extras.some(r=>matchesFocusedTeamUp(r,focus))) {
        const requested = localRecords(kind).find(r=>matchesFocusedTeamUp(r,focus));
        if (requested) extras.push(requested);
      }
      panel.teamUpPartners = new Set();
      for (const record of extras) {
        if (!isOfficialTeamUp(record)) continue;
        const a = identityText(record.a), b = identityText(record.b);
        if (selected.has(a)) panel.teamUpPartners.add(b);
        if (selected.has(b)) panel.teamUpPartners.add(a);
      }
    }
    panel.counts = showCounts && ready
      ? rosterCounts(kind,mine ? rows.concat(extras) : rows.map(row => row.payload))
      : null;
    paintRosterCounts(panel);

    if (!selected.size) {
      const message = kind === 'synergy'
        ? '<strong>Select an allied hero to begin.</strong><br>Choose an allied hero to see matching saved and Community synergies.'
        : '<strong>Select an enemy hero to begin.</strong><br>Choose an enemy hero to see matching saved and Community counter picks.';
      mount.innerHTML = window.rnEmptyRecommendationColumns?.(kind,message)
        || '<div class="empty-state">' + message + '</div>';
      return;
    }

    // Keep Group Rules controls available in My Notebook. Only the duplicate count
    // is suppressed by the inline notebook tabs.
    document.querySelectorAll('#synergyCount').forEach(node => { node.style.display = 'none'; });
    const matches = record => matchesSelection(record,kind,selected);
    if (mine) {
      const personal = rows.filter(matches).sort((a,b) => recordTitle(a,kind).localeCompare(recordTitle(b,kind)));
      renderUsingNativeCards(panel,personal,false,extras.filter(matches));
      return;
    }
    if (panel.loading) {
      mount.innerHTML = window.rnEmptyRecommendationColumns?.(kind,'Loading public community entries…')
        || '<div class="empty-state">Loading public community entries…</div>';
      return;
    }
    if (panel.error) {
      mount.innerHTML = window.rnEmptyRecommendationColumns?.(kind,esc(panel.error))
        || '<div class="empty-state">' + esc(panel.error) + '</div>';
      return;
    }
    const published = rows.filter(row => matches(row.payload)).sort((a,b) =>
      Number(communityApi.voteSummary(kind,b.id).count) - Number(communityApi.voteSummary(kind,a.id).count)
      || String(a.created_at || '').localeCompare(String(b.created_at || ''))
    );
    if (!published.length) {
      const message = 'No community entries match the selected hero' +
        (kind === 'synergy' ? ' lineup.' : ' matchup.');
      mount.innerHTML = window.rnEmptyRecommendationColumns?.(kind,message)
        || '<div class="empty-state">' + message + '</div>';
      return;
    }
    renderUsingNativeCards(panel,published,true,[]);
  }
  function renderAll() {
    ['counter_tip','synergy'].forEach(kind => {
      const panel = ensureMount(kind);
      if (panel) renderPanel(panel);
    });
  }
  async function loadCommunity(panel,force=false) {
    if (!panel) return;
    if (panel.loading && !force) return;
    if (panel.loading && force) { panel.loadToken++; panel.loading = false; }
    if (panel.rowsLoaded && !force) {
      renderPanel(panel);
      return;
    }
    const token = ++panel.loadToken;
    panel.loading = true;
    panel.error = '';
    renderPanel(panel);
    if (!communityApi.isConfigured()) {
      panel.rows = combineCommunityRows(panel.kind,[]);
      panel.rowsLoaded = true;
      panel.loading = false;
      panel.error = panel.rows.length
        ? ''
        : 'Community features are temporarily unavailable. Please try again later.';
      renderPanel(panel);
      return;
    }
    try {
      const result = await communityApi.load(panel.kind);
      if (panel.loadToken !== token) return;
      if (result?.error) {
        const detail = String(result.error.message || result.error);
        console.warn('[RIVALSNOTEBOOK] Community submissions could not be loaded:', detail);
        panel.error = 'Community submissions are temporarily unavailable. Please refresh and try again.';
        panel.rows = [];
      } else {
        panel.rows = combineCommunityRows(panel.kind,Array.isArray(result?.data) ? result.data : []);
        panel.error = '';
      }
    } catch (error) {
      if (panel.loadToken !== token) return;
      console.warn('[RIVALSNOTEBOOK] Community loading failed:', error);
      panel.rows = combineCommunityRows(panel.kind,[]);
      panel.error = panel.rows.length
        ? ''
        : 'Community submissions are temporarily unavailable. Please refresh and try again.';
    }
    panel.rowsLoaded = !panel.error;
    panel.loading = false;
    renderPanel(panel);
  }
  function findPrivateRecord(kind,id) {
    return localRecords(kind).find(record => String(record.id) === String(id)) || null;
  }
  function importCommunityRecord(panel,rowId) {
    const row = (panel.rows || []).find(item => String(item.id) === String(rowId));
    if (!row || !row.payload || typeof row.payload !== 'object') return;
    if (alreadyImported(row,panel.kind)) { notify('Already in My Notebook.'); return; }
    const s = stateRef();
    if (!s) return;
    const copy = Object.assign({},row.payload);
    copy.id = importedLocalId(panel.kind,row.id);
    copy.importedFromCommunity = true;
    copy.communitySourceId = String(row.id);
    copy.communityMatchupId = String(row.id);
    copy.communityThreadKey = 'community-matchup:' + String(row.id);
    const originalSubmitter=String(row.submitted_by_name || row.payload.submittedByName || 'Community member').trim() || 'Community member';
    copy.submittedByName = originalSubmitter;
    copy.communitySubmitterName = originalSubmitter;
    copy.sourceSubmitterName = originalSubmitter;
    copy.communityImportSnapshot = panel.kind === 'synergy'
      ? {a:String(copy.a||''),b:String(copy.b||''),reason:String(copy.reason||'')}
      : {hero:String(copy.hero||''),against:String(copy.against||''),tier:String(copy.tier||''),reason:String(copy.reason||'')};
    copy.source = 'Community import';
    copy.votes = 0;
    copy.myVote = false;
    copy.myVoteDirection = 0;
    if (panel.kind === 'synergy') {
      copy.official = false;
      s.combos = [...(s.combos || []),copy];
    } else {
      s.counterTips = [...(s.counterTips || []),copy];
    }
    window.persist?.();
    window.render?.();
    renderPanel(panel);
    notify('Added to My Notebook.');
  }
  async function submitPrivateRecord(panel,id,button) {
    const record = findPrivateRecord(panel.kind,id);
    if (!record) { notify('This notebook entry is no longer available.'); return; }
    button.disabled = true;
    try {
      const result = await communityApi.publish(panel.kind,record);
      if (result?.error) notify('Could not submit this entry: ' + String(result.error.message || result.error));
      else {
        if(result?.data?.id) {
          record.communityMatchupId=String(result.data.id);
          record.communitySourceId=String(result.data.id);
          record.communityThreadKey='community-matchup:'+String(result.data.id);
          record.importedFromCommunity=false;
          delete record.communityImportSnapshot;
          delete record.communitySubmitterName;
          delete record.sourceSubmitterName;
          const newSubmitter=String(result.data.submitted_by_name||'').trim();
          if(newSubmitter) record.submittedByName=newSubmitter;
          window.persist?.();
        }
        await loadCommunity(panel,true);
        notify('Submitted to the public community.');
      }
    } catch (error) {
      notify('Could not submit this entry: ' + String(error?.message || error));
    } finally {
      button.disabled = false;
    }
  }
  async function handleAction(event,panel) {
    const button = event.target.closest('[data-rn-action]');
    if (!button) return;
    const action = button.dataset.rnAction;
    const id = button.dataset.rnId;
    event.preventDefault();
    event.stopPropagation();
    if (typeof event.stopImmediatePropagation === 'function') event.stopImmediatePropagation();
    if (action === 'dismiss-highlight') {
      panel.draftFocus = null;
      const card = button.closest('.rn-notebook-target');
      if (card) {
        // Keep the open note and its scroll position when clearing just the highlight.
        card.classList.remove('rn-notebook-target');
        card.removeAttribute('aria-label');
        card.focus({preventScroll:true});
        card.removeAttribute('tabindex');
        button.closest('.rn-draft-banner').remove();
      } else {
        // A Team-Up may need to be filtered out again.
        renderPanel(panel);
      }
    } else if (action === 'submit') {
      await submitPrivateRecord(panel,id,button);
    } else if (action === 'import') {
      importCommunityRecord(panel,id);
    } else if (action === 'delete-submission') {
      const row=(panel.rows||[]).find(item=>String(item.id)===String(id));
      if(!row){notify('This Community submission could not be found. Refresh the directory and try again.');return;}
      if(!canDeleteSubmission(row)){notify('You can only delete your own Community submissions.');return;}
      if(!window.confirm('Delete this Community submission? Its Community discussion and votes will also be removed. Your My Notebook copy will remain.'))return;
      button.disabled=true;
      try{
        const result=await communityApi.deletePublished(panel.kind,row);
        if(result?.error)notify('Could not delete this submission: '+String(result.error.message||result.error));
        else if(!result?.deleted)notify('The submission was not deleted. It may already be gone or you may not have permission.');
        else {notify('Community submission deleted.');await loadCommunity(panel,true);}
      }catch(error){
        notify('Could not delete this submission: '+String(error?.message||error));
      }finally{
        button.disabled=false;
      }
    } else if (action === 'vote') {
      button.disabled = true;
      try {
        await communityApi.vote(panel.kind,id);
        await loadCommunity(panel);
      } catch (error) {
        notify('Vote failed: ' + String(error?.message || error));
      } finally {
        button.disabled = false;
        renderPanel(panel);
      }
    }
  }
  function installNotebookStatusStyles() {
    if ($('rn-v1413-notebook-status-styles')) return;
    const style = document.createElement('style');
    style.id = 'rn-v1413-notebook-status-styles';
    style.textContent =
      '.rn-notebook-submitted-status{display:inline-flex!important;align-items:center!important;justify-content:center!important;min-height:23px!important;padding:4px 8px!important;border:1px solid #7d8793!important;border-radius:6px!important;background:#56616d!important;color:#f0f3f6!important;box-shadow:inset 0 1px 0 #ffffff12!important;font-size:7px!important;font-weight:900!important;line-height:1.2!important;white-space:nowrap!important}' +
      '.rn-notebook-origin-status{display:inline-flex!important;align-items:center!important;justify-content:center!important;min-height:23px!important;padding:4px 8px!important;border:1px solid #536d83!important;border-radius:6px!important;background:#263c4d!important;color:#c6d9e8!important;font-size:7px!important;font-weight:900!important;letter-spacing:.04em!important;line-height:1.2!important;white-space:nowrap!important}' +
      '.rn-notebook-counter-submitter{display:block!important;box-sizing:border-box!important;width:100%!important;margin:4px 0 0!important;padding:4px 0 0!important;border-top:1px solid rgba(255,255,255,.72)!important;color:#96a8b9!important;font-size:8px!important;font-weight:750!important;line-height:1.3!important;text-align:left!important}' +
      '#counterPage .counter-post>.rn-community-counter-submitter{display:block!important;box-sizing:border-box!important;width:100%!important;margin:6px 0 4px!important;padding:6px 0 0!important;border-top:1px solid rgba(255,255,255,.82)!important;color:#aebbc7!important;font-size:8px!important;font-weight:800!important;line-height:1.35!important;text-align:left!important}' +
      '.rn-community-date-submitted{display:block!important;max-width:100%!important;margin:0 0 0 auto!important;color:#8fa4b3!important;font-size:7px!important;font-weight:850!important;letter-spacing:.025em!important;line-height:1.35!important;text-align:right!important;white-space:nowrap!important;overflow-wrap:normal!important}' +
      '.rn-matchup-community-actions>.rn-community-date-submitted,.reason-bottom-actions>.rn-community-date-submitted{display:inline-flex!important;flex:0 1 auto!important;align-items:center!important;justify-content:flex-end!important;margin-left:auto!important}' +
      '.rn-matchup-community-actions.rn-community-date-footer{display:flex!important;align-items:center!important;justify-content:flex-end!important;width:100%!important;min-height:24px!important;margin-top:6px!important}' +
      '.rn-official-teamup-ability{display:block!important;white-space:normal!important;color:#d6e0e8!important;font-size:9px!important;line-height:1.45!important}' +
      '.rn-official-teamup-name{display:block!important;margin:0 0 6px!important;color:#f1d98b!important;font-size:10px!important;font-weight:950!important;letter-spacing:.025em!important}' +
      '.rn-official-teamup-effect{display:block!important;margin:5px 0 0!important;color:#d6e0e8!important}' +
      '.rn-official-teamup-effect strong{color:#f4f6f8!important;font-weight:900!important}' +
      '.rn-official-teamup-source-link{display:inline-flex!important;margin-top:7px!important;color:#95d8e5!important;font-size:8px!important;font-weight:900!important;letter-spacing:.035em!important;text-decoration:none!important}' +
      '.rn-official-teamup-source-link:hover{text-decoration:underline!important}';
    document.head.appendChild(style);
  }
  function installStyles() {
    if ($('rn-v1396-native-notebook-styles')) return;
    const style = document.createElement('style');
    style.id = 'rn-v1407-synergy-corrections-styles';
    style.textContent =
      '.rn-notebook-inline-head{box-sizing:border-box!important;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;margin:0 0 9px;padding-top:0!important;border-top:0!important}' +
      '.rn-notebook-tabs{display:flex;flex-wrap:wrap;align-items:center;gap:5px;min-width:0}' +
      '.rn-notebook-tabs button{min-height:27px;padding:5px 9px;border:1px solid #536574;border-radius:5px;background:#202b35;color:#b8c6d1;font-size:8px;font-weight:900;letter-spacing:.045em;cursor:pointer}' +
      '.rn-notebook-tabs button.active{border-color:#d5b75d;background:#4a432e;color:#ffe9a4;box-shadow:inset 0 0 0 1px #e0c35b22}' +
      '.rn-notebook-filter{display:flex;align-items:center;gap:6px;margin:0;color:#bdcbd5;font-size:9px;font-weight:750;cursor:pointer}' +
      '.rn-notebook-filter[hidden]{display:none!important}.rn-notebook-filter input{accent-color:#dfc26d}' +
      '.rn-notebook-inline-action{display:inline-flex;align-items:center;justify-content:center;min-height:24px;margin:2px 3px 2px 0;padding:4px 7px;border:1px solid #657887;border-radius:5px;background:#304451;color:#e4edf3;font-size:7px;font-weight:950;letter-spacing:.035em;line-height:1.2;cursor:pointer;white-space:normal}' +
      '.rn-notebook-inline-action:disabled{opacity:.55;cursor:default}' +
      '.rn-notebook-inline-action.rn-notebook-delete{border-color:#a85a5a;background:#522f35;color:#ffe3e5}' +
      '.rn-notebook-inline-action.rn-notebook-submit,.rn-notebook-inline-action.rn-notebook-import{border-color:#65aa90;background:#214b40;color:#d7fff0}' +
      '.rn-notebook-synergy-edit-actions{display:inline-flex!important;flex-direction:row!important;direction:ltr!important;align-items:center!important;justify-content:flex-start!important;flex-wrap:nowrap!important;gap:5px!important;vertical-align:middle!important}' +
      '.rn-notebook-synergy-edit-actions>.edit-btn{order:1!important}' +
      '.rn-notebook-synergy-edit-actions>.rn-notebook-submit,.rn-notebook-synergy-edit-actions>.rn-notebook-submitted-status{order:0!important}' +
      '.rn-notebook-synergy-edit-actions .edit-btn,.rn-notebook-synergy-edit-actions .rn-notebook-submit{display:inline-flex!important;align-items:center!important;white-space:nowrap!important;margin:0!important}' +
      '.rn-notebook-filter[hidden]{display:none!important}' +
      '.rn-notebook-inline-head[hidden]{display:none!important}' +
      '.rn-notebook-inline-action.rn-notebook-import.already-in-notebook{border-color:#7d927e;background:#35483d;color:#d5e6d6;opacity:.92}' +
      '#synergiesPage .synergy-post .rn-post-category-edit{display:inline-flex!important;align-items:center!important;gap:5px!important;flex-wrap:nowrap!important;white-space:nowrap!important}' +
      '#synergiesPage .synergy-post .rn-post-category-edit .rn-notebook-submit{margin:0!important;min-height:23px!important;padding:4px 8px!important;white-space:nowrap!important}' +
      '#synergiesPage .synergy-post .rn-post-actions{align-items:center!important}' +
      '#synergiesPage .rn-synergy-community-submit-actions{display:flex!important;align-items:center!important;justify-content:flex-start!important;flex-wrap:wrap!important;gap:6px!important;width:100%!important;margin:6px 0 0!important;padding:0!important}' +
      '#synergiesPage .rn-synergy-community-submit-actions .rn-notebook-inline-action{min-height:24px!important;margin:0!important;padding:5px 9px!important}' +
      '#synergiesPage .rn-synergy-community-actions .rn-synergy-community-points{display:inline!important;flex:0 0 auto!important;margin:0 0 0 auto!important;padding:0!important;border:0!important;border-radius:0!important;background:transparent!important;box-shadow:none!important;color:#f0d98a!important;font-size:8px!important;font-weight:950!important;line-height:1.2!important;white-space:nowrap!important}' +
      '.rn-notebook-synergy-submitter{display:block!important;box-sizing:border-box!important;width:100%!important;margin:4px 0 0!important;padding:4px 0 0!important;border-top:1px solid #344451!important;color:#aebbc7!important;font-size:8px!important;line-height:1.3!important;text-align:left!important}' +
      '#synergiesPage #allyLineup .team-slot.filled{overflow:visible!important}' +
      '#synergiesPage #allyLineup .team-slot.filled .slot-portrait{flex:0 0 40px!important;width:39px!important;height:40px!important}' +
      '#synergiesPage #allyLineup .team-slot.filled .slot-name{display:block!important;visibility:visible!important;opacity:1!important;position:static!important;flex:0 0 auto!important;margin:0!important;max-width:calc(100% - 4px)!important;overflow:hidden!important;text-overflow:ellipsis!important;white-space:nowrap!important;font-size:8px!important;line-height:1.05!important;color:#f1f3f6!important;text-align:center!important}' +
      '.rn-official-teamup-entry .rn-synergy-team-entry-header{display:flex!important;flex-direction:row!important;align-items:center!important;justify-content:flex-end!important;gap:8px!important;flex-wrap:nowrap!important;width:100%!important}' +
      '.rn-official-teamup-entry .rn-synergy-team-entry-header>.rn-post-category-edit{order:0!important;flex:0 0 auto!important;margin:0!important;text-align:right!important}' +
      '.rn-official-teamup-entry .rn-synergy-team-entry-header>.rn-synergy-team-identity{order:1!important;display:flex!important;flex-direction:row!important;align-items:center!important;justify-content:flex-end!important;gap:6px!important;flex:0 0 auto!important;margin:0!important;text-align:right!important;min-width:0!important}' +
      '.rn-synergy-entry-actions{display:flex!important;align-items:center!important;justify-content:flex-end!important;gap:6px!important;width:100%!important;margin:6px 0 0!important}' +
      '.rn-official-teamup-entry .rn-synergy-team-identity .rn-synergy-team-name{white-space:nowrap!important;text-align:right!important}' +
      'body.groups-mode #groupRulesManagerList .group-rules-grid,body.groups-mode #groupSynergyRulesManagerList .group-rules-grid{display:grid!important;grid-template-columns:repeat(4,minmax(0,1fr))!important;align-items:start!important;align-content:start!important;justify-items:stretch!important;gap:8px!important}' +
      'body.groups-mode #groupRulesManagerList .group-rules-grid>.group-rule-card,body.groups-mode #groupSynergyRulesManagerList .group-rules-grid>.group-rule-card{box-sizing:border-box!important;width:100%!important;min-width:0!important;max-width:100%!important;justify-self:stretch!important;align-self:start!important}' +
      '@media(max-width:900px){body.groups-mode #groupRulesManagerList .group-rules-grid,body.groups-mode #groupSynergyRulesManagerList .group-rules-grid{grid-template-columns:repeat(2,minmax(0,1fr))!important}}' +
      '@media(max-width:520px){body.groups-mode #groupRulesManagerList .group-rules-grid,body.groups-mode #groupSynergyRulesManagerList .group-rules-grid{grid-template-columns:minmax(0,1fr)!important}}' +
      '#synergiesPage .rn-synergy-content-toolbar{display:flex!important;align-items:center!important;justify-content:space-between!important;flex-wrap:nowrap!important;gap:12px!important;min-height:34px!important}' +
      '#synergiesPage .rn-synergy-content-toolbar-title{display:flex!important;align-items:center!important;align-self:center!important;margin:0!important;padding:0!important;line-height:1.2!important;white-space:nowrap!important}' +
      '#synergiesPage .rn-synergy-content-toolbar-actions,#synergiesPage #synergyAddMount{display:flex!important;align-items:center!important;align-self:center!important;gap:8px!important;margin:0 0 0 auto!important;min-width:0!important}' +
      '#synergiesPage #synergyAddMount>label{display:inline-flex!important;align-items:center!important;align-self:center!important;margin:0!important;line-height:1.1!important}' +
      '#synergiesPage #synergyAddMount>label input{margin:0!important;align-self:center!important}' +
      '#synergiesPage #synergyAddMount>button{align-self:center!important;margin:0!important}' +
      '@media(max-width:1050px){#synergiesPage .rn-synergy-content-toolbar{flex-wrap:wrap!important}#synergiesPage .rn-synergy-content-toolbar-actions,#synergiesPage #synergyAddMount{justify-content:flex-start!important;margin-left:0!important}}';
    document.head.appendChild(style);
  }
  function wrapRenderer(name,kind) {
    const original = window[name];
    if (typeof original !== 'function' || original.__rnV1396NativeNotebook) return;
    const wrapped = function() {
      const panel = ensureMount(kind);
      if (panel) renderPanel(panel);
    };
    wrapped.__rnV1396NativeNotebook = true;
    wrapped.__rnNativeOriginal = original;
    window[name] = wrapped;
  }
  function installSynergyAllySlotLabels() {
    const lineup = $('allyLineup');
    if (!lineup) return;
    // This is a one-pass correction only. slotHtml() already includes the
    // hero name on every subsequent lineup render. Observing childList here
    // would observe our own text-node replacement and repeatedly re-render,
    // locking the browser when a hero is selected.
    lineup.querySelectorAll('.team-slot.filled[data-hero]').forEach(slot => {
      const name = String(slot.getAttribute('data-hero') || '').trim();
      if (!name) return;
      let label = slot.querySelector(':scope > .slot-name');
      if (!label) {
        label = document.createElement('span');
        label.className = 'slot-name';
        slot.appendChild(label);
      }
      if (label.textContent !== name) label.textContent = name;
      label.hidden = false;
    });
  }
  function install() {
    if (typeof window.comboCardHtml !== 'function' || typeof renderCounters !== 'function') return false;
    installStyles();
    installNotebookStatusStyles();
    installSynergyAllySlotLabels();
    if (!$('counterResults') || !$('comboResults')) return false;
    ['counter_tip','synergy'].forEach(kind => {
      const panel = ensureMount(kind);
      if (panel && !panel.mount.__rnV1396ClickHandler) {
        panel.mount.__rnV1396ClickHandler = true;
        panel.mount.addEventListener('click',event => handleAction(event,panel),true);
      }
    });
    installCountControls();
    document.addEventListener('change',event=>{
      if (event.target.id==='rnIncludeOfficialTeamups' && panels.synergy) panels.synergy.draftFocus = null;
    },true);
    if (stats && $('draftSynergies') && $('draftCounters')) {
      installNavigation();
      window.renderDraft = () => {
        stats.render($('draftSynergies'),selectedHeroes('synergy'),'synergy');
        stats.render($('draftCounters'),selectedHeroes('counter_tip'),'counter_tip');
      };
      if (stateRef()?.activePage==='draftPage') window.renderDraft();
    }
    wrapRenderer('renderCounterResults','counter_tip');
    wrapRenderer('renderComboResults','synergy');
    renderAll();
    Object.values(panels).forEach(panel => { if(panel) loadCommunity(panel); });
    return true;
  }
  function boot() {
    if (!install()) window.setTimeout(boot,120);
  }
  boot();

  const priorRender = window.render;
  if (typeof priorRender === 'function' && !priorRender.__rnV1396NativeNotebookRender) {
    const wrapped = function() {
      const result = priorRender.apply(this,arguments);
      renderAll();
      return result;
    };
    wrapped.__rnV1396NativeNotebookRender = true;
    window.render = wrapped;
  }
  window.addEventListener('rn-account-state-changed',() => {
    Object.values(panels).forEach(panel => {
      if (panel) { panel.rowsLoaded = false; loadCommunity(panel,true); }
    });
    renderAll();
  });
  window.addEventListener('rn-community-matchups-changed',() => {
    Object.values(panels).forEach(panel => { if(panel) loadCommunity(panel,true); });
  });
})();
