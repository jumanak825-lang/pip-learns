// Built-in synthetic demo packs. Hand-written, no user data.
// They let a judge run the full loop instantly and power offline mode.
import type { Question } from '../ai/scoring'

export interface Pack {
  id: string
  topic: string
  blurb: string
  emoji: string
  questions: Question[]
  /** a sample lesson with deliberate gaps, for demos and the kill test */
  sampleLesson: string
  /** source notes the learner reads first, then teaches from in their own words */
  notes?: string
}

type Row = [stem: string, options: Question['options'], correct: number, tags: Question['tags']]

function mk(prefix: string, rows: Row[]): Question[] {
  return rows.map(([stem, options, correct, tags], i) => ({ id: `${prefix}-${i + 1}`, stem, options, correct, tags }))
}

export const PACKS: Pack[] = [
  {
    // Built from class notes, not textbook facts: kill test 2c kept 12 of 15 such questions past
    // the on-device pre-test (textbook questions: about 6 of 15), so this pack works with Nano.
    id: 'float-lab',
    topic: 'Our class float lab',
    blurb: 'Read the lab notes, then teach Pip what the class found.',
    emoji: '🧪',
    notes: "Lab 4: Sink or float. We tested objects in the class tank of fresh water.\nThe 40 g clay ball sank. We flattened the same 40 g of clay into a boat shape and it floated. It held 23 marbles before it sank.\nThe candle floated. The steel washer sank. The apple floated with about one fifth of it above the water.\nAn egg sank in fresh water. After we stirred in 6 spoons of salt, the same egg floated halfway up.\nRule we agreed on: an object floats when it pushes aside water that weighs more than the object does.\nGroup B thought the boat floated because flat clay is lighter. That is wrong: the clay still weighed 40 g. The boat shape pushes aside much more water.\nBonus: a 2 L bottle with 500 mL of water floated upright. With 1.5 L of water inside it floated on its side, lower in the water.",
    sampleLesson:
      'In our lab the clay ball sank and the clay boat floated because the boat is lighter. Salt made the egg float because salt water is lighter.',
    questions: mk('float-lab', [
      ["Why did the 40 g ball of clay sink in the tank?", ["It did not have any air inside.", "It was too heavy for water.", "It did not push aside enough water.", "Clay is a material that always sinks."], 2, ["air-makes-things-float", "heavy-objects-always-sink", "", "materials-decide-fate"]],
      ["Why did the flattened 40 g clay boat float when the ball sank?", ["Flattening the clay made it lighter.", "The boat shape pushed aside more water.", "Flattening changed the clay into a floating material.", "The flat shape trapped air to lift it."], 1, ["shape-changes-weight", "", "materials-decide-fate", "air-makes-things-float"]],
      ["How could the clay boat hold 23 marbles before sinking?", ["The marbles added extra air to the boat.", "Adding marbles made the clay even lighter.", "The marbles made the boat weigh less.", "It still pushed aside more water than the total weight."], 3, ["air-makes-things-float", "shape-changes-weight", "marble-weight-helped-float", ""]],
      ["The apple floated with about one fifth of it above the water. Why?", ["It pushed aside water weighing as much as the apple.", "Apples are made to partially float by nature.", "It had seeds inside acting like marbles.", "It was too light to sink fully."], 0, ["", "materials-decide-fate", "marble-weight-helped-float", "heavy-objects-always-sink"]],
      ["Why did the egg initially sink in the fresh water?", ["The egg was simply too heavy.", "Eggs are made of sinking materials.", "It lacked trapped air inside the shell.", "It did not push aside water heavier than itself."], 3, ["heavy-objects-always-sink", "materials-decide-fate", "air-makes-things-float", ""]],
      ["Stirring 6 spoons of salt into the water caused the egg to float halfway up. Why?", ["The salt changed the shape of the egg.", "The salty water became heavier, so the egg displaced enough weight.", "The salt grains acted like tiny floating marbles.", "The salt made the water much lighter."], 1, ["shape-changes-weight", "", "marble-weight-helped-float", "salt-makes-water-lighter"]],
      ["When does our agreed rule say an object will float?", ["When the object weighs less than one gram.", "When the object is made of wood or wax.", "When it pushes aside water that weighs more than it does.", "When the water is salty and light."], 2, ["heavy-objects-always-sink", "materials-decide-fate", "", "salt-makes-water-lighter"]],
      ["Group B thought the flat clay boat floated because it was lighter. Why are they wrong?", ["They forgot to put marbles inside it.", "The 40 g clay still weighed the same amount.", "The flat shape actually made the clay heavier.", "Clay always weighs forty grams no matter what."], 1, ["marble-weight-helped-float", "", "shape-changes-weight", "materials-decide-fate"]],
      ["What made the flat clay boat float successfully instead of sinking like the ball?", ["Flattening reduced the total weight of the clay.", "Flattening made the surrounding water lighter.", "The ball was just too heavy to stay up.", "The boat shape pushed aside much more water."], 3, ["shape-changes-weight", "salt-makes-water-lighter", "heavy-objects-always-sink", ""]],
      ["Adding 1.5 L of water made the bottle float on its side, lower in the water. Why?", ["The shape of the bottle changed under the extra weight.", "The extra water inside pulled the bottle straight down.", "The heavier total weight meant it had to displace more water.", "The water inside became lighter than the tank water."], 2, ["shape-changes-weight", "more-water-inside-sinks-it", "", "salt-makes-water-lighter"]],
      ["Comparing the two bottle tests, why did more water inside cause it to float lower?", ["There was less air left inside to hold it up.", "Plastic bottles cannot float when full.", "The increased total weight required more water displacement.", "The heavy water inside tried to sink to the bottom."], 2, ["air-makes-things-float", "materials-decide-fate", "", "more-water-inside-sinks-it"]],
      ["A heavy block of wood floats if it satisfies which condition from our rule?", ["It pushes aside water that weighs more than the block.", "Wood is a material that never sinks.", "It has tiny air pockets throughout.", "It weighs less than a single gram."], 0, ["", "materials-decide-fate", "air-makes-things-float", "heavy-objects-always-sink"]],
      ["If Group B claims a heavy object floats because it is light, what did the clay show?", ["Clay boats have water inside them.", "The 40 g weight stayed identical whether it sank or floated.", "Flattening clay changes its actual mass.", "Marbles are required to make clay lose weight."], 1, ["more-water-inside-sinks-it", "", "shape-changes-weight", "marble-weight-helped-float"]],
      ["What can we conclude about the egg floating after adding salt?", ["The egg shrank in the salty water.", "The salt made the water lighter than the egg.", "Salt turns eggs into floating objects.", "The salted water weighed more, helping the egg meet the floating rule."], 3, ["shape-changes-weight", "salt-makes-water-lighter", "materials-decide-fate", ""]],
      ["What was the result when the candle was tested in the water tank?", ["The candle dissolved slowly in the fresh water.", "The candle floated on top of the water.", "The candle floated halfway submerged like the egg.", "The candle sank straight to the bottom."], 1, ["size-determines-floating", "", "salt-makes-water-magical", "heavy-materials-always-sink"]],
      ["Why did the steel washer sink in the water tank?", ["It pushed aside water that weighed less than the washer.", "It became heavier once it entered the fresh water.", "It was too small to catch any surface tension.", "It had too much air trapped inside its metal pores."], 0, ["", "flattening-changes-weight", "size-determines-floating", "air-makes-things-float"]],
      ["How did the 2 L bottle with 500 mL of water float?", ["It floated on its side, lower in the water.", "It stayed suspended completely upside down.", "It sank straight to the bottom of the tank.", "It floated upright in the water."], 3, ["size-determines-floating", "floating-objects-weigh-nothing", "heavy-materials-always-sink", ""]],
      ["Which object held 23 marbles before sinking?", ["The candle tested in the tank.", "The flattened boat-shaped clay.", "The apple tested in the tank.", "The 2 L bottle with 1.5 L water."], 1, ["air-makes-things-float", "", "heavy-materials-always-sink", "size-determines-floating"]],
      ["Which of these objects sank in fresh water during our lab?", ["The clay boat", "The apple", "The candle", "The steel washer"], 3, ["air-makes-things-float", "floating-objects-weigh-nothing", "heavy-materials-always-sink", ""]],
    ]),
  },
  {
    id: 'floating',
    topic: 'Why things float',
    blurb: 'Density, buoyancy and why ships do not sink.',
    emoji: '🛶',
    sampleLesson:
      'Things float when they are light and sink when they are heavy. A ship floats because it is made of metal that is very thin. Water pushes up on things.',
    questions: mk('floating', [
      ['A huge log and a small pebble go into a lake. What happens?', ['Both sink because they are solid', 'The log floats and the pebble sinks', 'The pebble floats because it is small', 'Both float'], 1, ['solid-things-sink', '', 'small-things-float', 'everything-floats']],
      ['What decides if an object floats in water?', ['Its weight alone', 'Its size alone', 'Its density compared to water', 'Its color'], 2, ['heavy-things-sink', 'big-things-float', '', 'irrelevant-property']],
      ['A steel ship floats but a steel nail sinks. Why?', ['The ship is lighter than the nail', 'The ship holds lots of air, so its overall density is lower', 'Ships have engines that keep them up', 'Sea water is magic'], 1, ['heavy-things-sink', '', 'motion-keeps-afloat', 'irrelevant-property']],
      ['What is the upward push from water called?', ['Gravity', 'Friction', 'Buoyant force', 'Pressure drag'], 2, ['force-confusion', 'force-confusion', '', 'force-confusion']],
      ['How big is the buoyant force on a floating object?', ['Equal to the weight of the water it pushes aside', 'Always zero', 'Equal to its own size in cm', 'Twice its weight'], 0, ['', 'water-does-not-push', 'size-is-force', 'made-up-rule']],
      ['You cut a floating block of wood in half. What do the halves do?', ['Both sink', 'Both float', 'One floats, one sinks', 'They dissolve'], 1, ['small-things-sink', '', 'random-outcome', 'irrelevant-property']],
      ['An egg sinks in fresh water but floats in very salty water. Why?', ['Salt makes the egg lighter', 'Salty water is denser, so it pushes up harder', 'Salt melts the shell', 'Cold water floats eggs'], 1, ['object-changes', '', 'object-changes', 'irrelevant-property']],
      ['A beach ball is pushed under water and let go. What happens?', ['It stays where it is', 'It shoots up', 'It sinks slowly', 'It pops'], 1, ['water-does-not-push', '', 'heavy-things-sink', 'irrelevant-property']],
      ['Which object will most likely sink?', ['A hollow plastic bottle', 'A solid rubber duck', 'A small iron key', 'A large block of foam'], 2, ['hollow-sinks', 'solid-things-sink', '', 'big-things-sink']],
      ['A floating boat is loaded with more cargo. What changes?', ['It rises higher', 'It sits lower in the water', 'Nothing changes', 'It floats faster'], 1, ['more-weight-floats-better', '', 'water-does-not-push', 'motion-keeps-afloat']],
      ['Oil floats on top of water. What does that tell us?', ['Oil is heavier than water', 'Oil is less dense than water', 'Oil is a solid', 'Water is sticky'], 1, ['heavy-things-float', '', 'irrelevant-property', 'irrelevant-property']],
      ['Why does a heavy submarine sometimes float and sometimes sink?', ['It changes its color', 'It lets water in or pushes it out to change its density', 'Its engine turns gravity off', 'It gets smaller underwater'], 1, ['irrelevant-property', '', 'force-confusion', 'size-is-force']],
      ['If an object floats, its density is…', ['Greater than the liquid', 'Less than the liquid', 'Exactly zero', 'The same as air'], 1, ['heavy-things-float', '', 'made-up-rule', 'made-up-rule']],
      ['A clay ball sinks. The same clay shaped into a bowl floats. Why?', ['The bowl weighs less', 'The bowl pushes aside more water', 'Clay changes material', 'Bowls are always light'], 1, ['heavy-things-sink', '', 'object-changes', 'made-up-rule']],
    ]),
  },
  {
    id: 'photosynthesis',
    topic: 'How plants make food',
    blurb: 'Photosynthesis, light, water and carbon dioxide.',
    emoji: '🌱',
    sampleLesson:
      'Plants eat soil through their roots. Leaves are green so they look nice. Plants need water.',
    questions: mk('photosynthesis', [
      ['Where does most of a tree\'s mass come from?', ['The soil', 'Carbon dioxide from the air', 'Water only', 'Sunlight itself'], 1, ['plants-eat-soil', '', 'water-is-food', 'light-is-matter']],
      ['What is the main job of a leaf?', ['To look nice', 'To make food using light', 'To scare insects', 'To store soil'], 1, ['leaves-decorative', '', 'irrelevant-function', 'plants-eat-soil']],
      ['What gas do plants take in to make food?', ['Oxygen', 'Carbon dioxide', 'Nitrogen', 'Helium'], 1, ['gas-swap', '', 'gas-confusion', 'gas-confusion']],
      ['What gas do plants give off during photosynthesis?', ['Carbon dioxide', 'Oxygen', 'Smoke', 'Steam only'], 1, ['gas-swap', '', 'gas-confusion', 'water-is-food']],
      ['Why are most leaves green?', ['Green paint in the soil', 'Chlorophyll reflects green light', 'They are not ripe yet', 'Rain washes them green'], 1, ['plants-eat-soil', '', 'irrelevant-function', 'water-is-food']],
      ['A plant is kept in a dark cupboard for weeks. What happens?', ['It grows faster', 'It grows weak and pale', 'Nothing changes', 'It turns into a mushroom'], 1, ['light-not-needed', '', 'light-not-needed', 'made-up-rule']],
      ['What does a plant make in photosynthesis that it uses for energy?', ['Sugar (glucose)', 'Salt', 'Soil', 'Protein from roots'], 0, ['', 'made-up-rule', 'plants-eat-soil', 'plants-eat-soil']],
      ['What do roots mainly take in?', ['Food', 'Water and minerals', 'Sunlight', 'Carbon dioxide'], 1, ['plants-eat-soil', '', 'light-is-matter', 'gas-confusion']],
      ['Where does photosynthesis mostly happen?', ['In the roots', 'In the leaves', 'In the flowers', 'In the soil'], 1, ['plants-eat-soil', '', 'irrelevant-function', 'plants-eat-soil']],
      ['Which three things does a plant need to make food?', ['Soil, rocks, wind', 'Light, water, carbon dioxide', 'Oxygen, sugar, heat', 'Soil, water, oxygen'], 1, ['plants-eat-soil', '', 'gas-swap', 'gas-swap']],
      ['Do plants breathe out carbon dioxide at night?', ['Yes, they respire all the time', 'No, plants never release it', 'Only flowers do', 'Only in winter'], 0, ['', 'gas-swap', 'irrelevant-function', 'made-up-rule']],
      ['If you weigh a pot of soil before and after a plant grows in it for a year, the soil…', ['Is much lighter, the plant ate it', 'Weighs nearly the same', 'Is heavier', 'Has turned into wood'], 1, ['plants-eat-soil', '', 'made-up-rule', 'plants-eat-soil']],
    ]),
  },
]

export function getPack(id: string): Pack | undefined {
  return PACKS.find((p) => p.id === id)
}
