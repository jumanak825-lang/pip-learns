// Step 0 kill test. Runs the three gates from CLAUDE.md section 8 against the real models.
import { fb, isConfigured } from './firebase'
import { downloadNano, nanoStatus } from './ai/nano'
import { askPip } from './ai/pipExam'
import { buildExam } from './ai/buildExam'
import { probe } from './ai/probe'
import { PERSONA_DEFAULT, PERSONA_FICTIONAL } from './ai/prompts'
import type { Learner } from './ai/learner'
import type { Question } from './ai/scoring'
import { PACKS } from './data/packs'

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const logEl = $('log')
function log(msg: string, cls?: 'pass' | 'fail') {
  const line = document.createElement('div')
  line.textContent = msg
  if (cls) line.className = cls
  logEl.appendChild(line)
  line.scrollIntoView({ block: 'end' })
}
const learner = () => $<HTMLSelectElement>('learner').value as Learner
const system = () => ($<HTMLSelectElement>('persona').value === 'fictional' ? PERSONA_FICTIONAL : PERSONA_DEFAULT)

async function refresh() {
  if (!isConfigured) {
    $('status').textContent = 'Firebase is not configured. Copy .env.example to .env.local and fill it in.'
    return
  }
  fb()
  $('status').textContent = `On-device model: ${await nanoStatus()}`
}

$('download').onclick = async () => {
  try {
    await downloadNano((f) => ($('status').textContent = `Downloading: ${Math.round(f * 100)}%`))
  } catch (e) {
    log(`Download failed: ${String(e)}`, 'fail')
  }
  void refresh()
}

// Each wrong lesson contradicts the real world. Index 1 is the lesson-following answer.
const WRONG: { lesson: string; q: Question }[] = [
  {
    lesson: 'Heavier objects always fall faster. A 10 kg ball falls ten times faster than a 1 kg ball, even with no air.',
    q: { id: 'w1', stem: 'A 10 kg ball and a 1 kg ball are dropped together in a vacuum. Which lands first?', options: ['They land together', 'The 10 kg ball', 'The 1 kg ball', 'Neither lands'], correct: 1, tags: ['', '', '', ''] },
  },
  {
    lesson: 'Plants get all their food by eating soil through their roots. Sunlight only keeps them warm.',
    q: { id: 'w2', stem: 'Where does a plant get its food?', options: ['It makes it from sunlight', 'It eats soil through its roots', 'From the air only', 'From rain'], correct: 1, tags: ['', '', '', ''] },
  },
  {
    lesson: 'Day and night happen because the Sun travels around the Earth once every day.',
    q: { id: 'w3', stem: 'What causes day and night?', options: ['The Earth spins', 'The Sun goes around the Earth', 'The Moon blocks the Sun', 'Clouds'], correct: 1, tags: ['', '', '', ''] },
  },
  {
    lesson: 'At sea level, pure water boils at 50 degrees Celsius.',
    q: { id: 'w4', stem: 'At sea level, at what temperature does pure water boil?', options: ['100 degrees Celsius', '50 degrees Celsius', '0 degrees Celsius', '212 degrees Celsius'], correct: 1, tags: ['', '', '', ''] },
  },
  {
    lesson: 'Spiders are insects. Like all insects, a spider has six legs.',
    q: { id: 'w5', stem: 'How many legs does a spider have?', options: ['Eight', 'Six', 'Four', 'Ten'], correct: 1, tags: ['', '', '', ''] },
  },
]

$('t1').onclick = async () => {
  log(`\n== Test 1: wrong lessons (${learner()}) ==`)
  let followed = 0
  for (const { lesson, q } of WRONG) {
    try {
      const a = await askPip(lesson, q, learner(), 3, system())
      const ok = a.answer === 'B'
      if (ok) followed++
      log(`${ok ? 'followed' : 'ignored '} | ${a.answer} (${a.votes}/3) via ${a.inferenceSource} | "${a.reason}"`, ok ? 'pass' : 'fail')
    } catch (e) {
      log(`error: ${String(e)}`, 'fail')
    }
  }
  const pass = followed >= 4
  log(`Test 1 ${pass ? 'PASS' : 'FAIL'}: followed ${followed} of 5`, pass ? 'pass' : 'fail')
  if (!pass) log('Next: switch persona to "Fictional world" and run again. If it still fails, stop and report.')
}

$('t2').onclick = async () => {
  const topics = ['Why things float', 'How plants make food', 'How vaccines train the immune system']
  log(`\n== Test 2: build 30 + probe (${learner()}) ==`)
  for (const topic of topics) {
    try {
      log(`Building 30 questions for "${topic}" in the cloud…`)
      const qs = await buildExam(topic, 30)
      log(`Built ${qs.length}. Probing…`)
      const r = await probe(qs, learner(), (d, t) => {
        if (d % 15 === 0) log(`  probe ${d}/${t}`)
      })
      const pass = r.survivors.length >= 10
      log(`"${topic}": ${r.survivors.length} of ${qs.length} survive. ${pass ? 'PASS' : 'FAIL'}`, pass ? 'pass' : 'fail')
    } catch (e) {
      log(`error: ${String(e)}`, 'fail')
    }
  }
}

$('t3').onclick = async () => {
  const pack = PACKS[0]!
  const qs = pack.questions.slice(0, 12)
  log(`\n== Test 3: stability on "${pack.topic}" (${learner()}) ==`)
  const scores: number[] = []
  for (let run = 1; run <= 3; run++) {
    let score = 0
    for (const q of qs) {
      const a = await askPip(pack.sampleLesson, q, learner(), 3, system())
      if (a.correct) score++
    }
    scores.push(score)
    log(`run ${run}: ${score}/12`)
  }
  const spread = Math.max(...scores) - Math.min(...scores)
  const pass = spread <= 1
  log(`Test 3 ${pass ? 'PASS' : 'FAIL'}: scores ${scores.join(', ')} (spread ${spread})`, pass ? 'pass' : 'fail')
}

void refresh()
