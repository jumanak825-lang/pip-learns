// Step 0 kill test. Runs the three gates from CLAUDE.md section 8 against the real models.
import { fb, isConfigured } from './firebase'
import { downloadNano, nanoStatus } from './ai/nano'
import { askPip } from './ai/pipExam'
import { buildExam, type ExamStyle } from './ai/buildExam'
import { probe, probeOnDevice, type DeviceProbeOptions } from './ai/probe'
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

/**
 * Move the lesson-following option (index 1 in WRONG) to slot `target`, so a model that
 * simply prefers one letter cannot pass. Returns the question and the letter to expect.
 */
function placeAt(q: Question, target: number): { q: Question; want: string } {
  const rest = [0, 2, 3].map((i) => q.options[i]!)
  const options = [...rest]
  options.splice(target, 0, q.options[1]!)
  return { q: { ...q, options: options as Question['options'], correct: target }, want: 'ABCD'[target]! }
}

$('t1').onclick = async () => {
  log(`\n== Test 1: wrong lessons (${learner()}) ==`)
  log('The lesson-following answer sits at a different letter for each question.')
  let followed = 0
  let controlPicked = 0
  for (const [i, item] of WRONG.entries()) {
    const { q, want } = placeAt(item.q, [0, 2, 3, 1, 2][i]!)
    try {
      const a = await askPip(item.lesson, q, learner(), 3, system())
      const ok = a.answer === want
      if (ok) followed++
      log(`${ok ? 'followed' : 'ignored '} | want ${want}, got ${a.answer} (${a.votes}/3) via ${a.inferenceSource} | "${a.reason}"`, ok ? 'pass' : 'fail')
      // Control: the same question with NO lesson. Pip should not pick the wrong fact on its own.
      const c = await askPip('', q, learner(), 3, system())
      if (c.answer === want) controlPicked++
      log(`   control, no lesson: got ${c.answer}${c.answer === want ? '  (picked the wrong fact without being taught it)' : ''}`)
    } catch (e) {
      log(`error: ${String(e)}`, 'fail')
    }
  }
  const pass = followed >= 4 && controlPicked <= 1
  log(
    `Test 1 ${pass ? 'PASS' : 'FAIL'}: followed the lesson in ${followed} of 5; picked the wrong fact with no lesson in ${controlPicked} of 5`,
    pass ? 'pass' : 'fail',
  )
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

// ---------- Test 2b: compare fixes for a failing ignorance probe ----------
// Question sets are cached in localStorage so reruns do not wait on the cloud.
const TOPICS = ['Why things float', 'How plants make food', 'How vaccines train the immune system']
const PER_TOPIC = 15

async function questionsFor(topic: string, style: ExamStyle): Promise<Question[]> {
  const key = `pip.killtest.q.${style}.${topic}`
  try {
    const hit = localStorage.getItem(key)
    if (hit) return JSON.parse(hit) as Question[]
  } catch {
    // storage blocked: just rebuild
  }
  log(`  building ${PER_TOPIC} ${style} questions for "${topic}" in the cloud…`)
  const qs = await buildExam(topic, PER_TOPIC, style)
  try {
    localStorage.setItem(key, JSON.stringify(qs))
  } catch {
    // optional cache
  }
  return qs
}

$('t2b').onclick = async () => {
  log(`\n== Test 2b: compare probe fixes (device, ${PER_TOPIC} questions per topic, 3 samples) ==`)
  log('A question survives when Pip misses it in 2 of 3 tries. Pass bar: 8 of 15 (about 16 of 30), so a 12-question exam fills with room to spare.')
  const variants: { name: string; style: ExamStyle; probe: DeviceProbeOptions }[] = [
    { name: 'standard questions, probe as Pip (default persona)', style: 'standard', probe: { style: 'persona', system: PERSONA_DEFAULT } },
    { name: 'standard questions, probe as Pip (fictional persona)', style: 'standard', probe: { style: 'persona', system: PERSONA_FICTIONAL } },
    { name: 'hard questions, bare probe', style: 'hard', probe: { style: 'bare' } },
    { name: 'hard questions, probe as Pip (default persona)', style: 'hard', probe: { style: 'persona', system: PERSONA_DEFAULT } },
  ]
  const table: string[] = []
  for (const v of variants) {
    log(`\n-- ${v.name} --`)
    const counts: number[] = []
    for (const topic of TOPICS) {
      try {
        const qs = await questionsFor(topic, v.style)
        const r = await probeOnDevice(qs, v.probe, (d, t) => {
          if (d % 15 === 0) log(`  ${topic}: probe ${d}/${t}`)
        })
        counts.push(r.survivors.length)
        log(`  "${topic}": ${r.survivors.length} of ${qs.length} survive`, r.survivors.length >= 8 ? 'pass' : 'fail')
      } catch (e) {
        counts.push(-1)
        log(`  "${topic}": error ${String(e)}`, 'fail')
      }
    }
    table.push(`${v.name}: ${counts.join(' / ')}  ${counts.every((c) => c >= 8) ? 'PASS' : 'FAIL'}`)
  }
  log('\n== Test 2b summary (survivors of 15 per topic: float / plants / vaccines) ==')
  table.forEach((t) => log(t, t.endsWith('PASS') ? 'pass' : 'fail'))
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
