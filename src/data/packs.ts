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
}

type Row = [stem: string, options: Question['options'], correct: number, tags: Question['tags']]

function mk(prefix: string, rows: Row[]): Question[] {
  return rows.map(([stem, options, correct, tags], i) => ({ id: `${prefix}-${i + 1}`, stem, options, correct, tags }))
}

export const PACKS: Pack[] = [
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
