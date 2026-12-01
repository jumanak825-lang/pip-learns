# Pip

**Every AI tutor teaches you. Pip learns from you.**

Pip is a small AI student that lives in your Chrome browser (Gemini Nano, on-device). You learn a topic by
teaching it to Pip. A cloud Gemini model writes Pip's exam and coaches you. If Pip fails, your explanation
had a gap. Fix the lesson and teach again until Pip passes.

Built for the #BuildHybridAI 2026 hackathon with **Firebase AI Logic hybrid inference**.

**Try it:** https://pip-hackathon.web.app (Chrome 139+ on desktop; see "Run it locally" below for the on-device model)

## Demo video

[![Pip demo video (2:37)](docs/screens/thumbnail.png)](https://www.youtube.com/watch?v=0wcvz9Ybdik)

**Watch on YouTube:** https://www.youtube.com/watch?v=0wcvz9Ybdik (2:37, English subtitles)

The video was recorded on a machine without Gemini Nano, so Pip runs as the labeled cloud stand-in. On a
machine with Nano the same loop runs the pre-test and the exam on the device.

| Time | What you see |
| --- | --- |
| [0:00](https://www.youtube.com/watch?v=0wcvz9Ybdik&t=0s) | Home screen and the 3D Pip |
| [0:10](https://www.youtube.com/watch?v=0wcvz9Ybdik&t=10s) | Nano check: on device, or the labeled cloud stand-in |
| [0:22](https://www.youtube.com/watch?v=0wcvz9Ybdik&t=22s) | Pick a pack; the pre-test (ignorance probe) keeps only questions Pip gets wrong |
| [0:40](https://www.youtube.com/watch?v=0wcvz9Ybdik&t=40s) | Teach with a photo of handwritten notes (image input) |
| [0:53](https://www.youtube.com/watch?v=0wcvz9Ybdik&t=53s) | Exam: Pip quotes the lesson as its reason and fails on the wrong idea |
| [1:11](https://www.youtube.com/watch?v=0wcvz9Ybdik&t=71s) | Tutor hint and the marked lesson line (function calling) |
| [1:26](https://www.youtube.com/watch?v=0wcvz9Ybdik&t=86s) | Fix the lesson, re-teach, the score climbs |
| [1:42](https://www.youtube.com/watch?v=0wcvz9Ybdik&t=102s) | Live viva with the Professor (Gemini Live API) |
| [1:57](https://www.youtube.com/watch?v=0wcvz9Ybdik&t=117s) | Offline: the app still opens |
| [2:11](https://www.youtube.com/watch?v=0wcvz9Ybdik&t=131s) | Under the hood: on-device vs cloud calls per job |
| [2:24](https://www.youtube.com/watch?v=0wcvz9Ybdik&t=144s) | Teachers: class pack and misconception totals |

<details>
<summary>Screenshots</summary>

| | |
| --- | --- |
| ![Home](docs/screens/1-home.png) | ![Pre-test](docs/screens/2-pretest.png) |
| ![Photo of notes](docs/screens/3-photo-notes.png) | ![Exam](docs/screens/4-exam.png) |
| ![Tutor hint](docs/screens/5-feedback-hint.png) | ![Re-teach score](docs/screens/6-reteach-score.png) |
| ![Live viva](docs/screens/7-live-viva.png) | ![Under the hood](docs/screens/8-under-the-hood.png) |

</details>

## Why hybrid is the product

Explaining something is the fastest way to find out what you do not understand. But a big AI model makes a
bad student: it already knows the answers, so it "passes" even when your explanation is wrong.

Gemini Nano is small, and Pip measures what it does not know (the **ignorance probe**) before the exam.
Only questions Nano gets wrong on its own make it into the exam, so a passing score has to come from your
lesson. The small model's weakness is the feature. The cloud does what needs a strong model: writing a
correct exam, tagging misconceptions and coaching you.

## The loop

1. **Pick a topic:** a ready pack, a class code from your teacher, any new topic, or **your own notes**
   (paste them or add a PDF).
2. **Pre-test:** Pip answers the exam with no lesson, on the device. Questions Pip already knows are dropped.
3. **Teach:** write, dictate, snap a **photo of your notes** (read on the device), or add text you
   highlighted on any web page with the **Pip Chrome extension**. Pip raises a hand live when something is
   unclear, and **Inside Pip's head** shows what Pip now believes, each belief linked to the sentence that
   taught it.
4. **Exam:** Pip answers 12 questions one at a time, quoting your lesson as its reason ("You said heavier
   things sink"). Three samples per question, majority wins.
5. **Feedback:** wrong answers grouped by misconception, one tutor hint, the exact lesson lines that caused
   them, a practice question for you, and **Pip's sketch** of what it understood. Edit the lesson and
   re-teach. Your score line climbs.
6. **After Pip passes:** a **viva** where the Professor questions you out loud (turn based, or live over
   the Gemini Live API), and you can share your lesson to the moderated **Hall of lessons**.
7. **Pip forgets:** what Pip learned fades on a forgetting curve. Streaks, badges and an optional push
   reminder bring you back to re-teach.

## Every AI call and its inference mode

All AI runs on **Firebase AI Logic** (`firebase/ai`). Each job has its own model instance and mode.

| AI call | Mode | Why |
| --- | --- | --- |
| Build exam | `ONLY_IN_CLOUD` | A strong model writes correct questions and tags a misconception on every wrong option |
| Ignorance probe | `ONLY_ON_DEVICE` | Must measure Nano's own knowledge; a cloud fallback would make it meaningless |
| Pip's exam | `ONLY_ON_DEVICE` | One model scores every answer; 12 questions x 3 samples, structured output (answer enum + reason) |
| Pip raises a hand | `PREFER_ON_DEVICE` | Runs while you type (debounced); nothing is scored, so fallback is fine |
| Tutor hint | `PREFER_IN_CLOUD` | Quality first; offline it falls back to Nano for a simpler hint |
| Tutor marks lines | `ONLY_IN_CLOUD` | **Function calling**: `highlightSentence()` marks the lesson line behind a wrong answer, `addPractice()` adds a practice question |
| Check number answers | `ONLY_IN_CLOUD` | **Code execution** re-solves numeric answer keys in Python; questions with a wrong key are dropped |
| Pack from notes, PDF or link | `ONLY_IN_CLOUD` | **PDF input** and **URL context**; optional **Google Search grounding** (needs a paid plan, off by default) |
| Pip speaks | `ONLY_IN_CLOUD` | **Gemini TTS** gives Pip a voice; offline it falls back to the browser voice |
| Class report | `ONLY_IN_CLOUD` | Turns a class's misconception counts into a summary and a next-lesson idea (totals only, never lesson text) |
| Photo of notes | `PREFER_ON_DEVICE` | **Image input**: Nano reads your handwritten notes on the device (private, free, offline); the cloud reads them without Nano |
| Inside Pip's head | `PREFER_ON_DEVICE` | Pip lists its beliefs from your lesson, each linked to the sentence that taught it |
| Pip's sketch | `PREFER_IN_CLOUD` | Pip draws what it understood as simple shapes (JSON), drawn in the browser as an SVG |
| Professor's viva | `ONLY_IN_CLOUD` | Spoken questions from your lesson, each spoken answer judged; **live mode uses the Gemini Live API** |
| Hall moderation | `ONLY_IN_CLOUD` | Checks a lesson is on topic, has no personal info and nothing harmful before it is shared |

Rules Pip follows:

- **Never mix sources in one exam.** If Nano is not available (for example on a judge's machine), the whole
  session runs on a "Cloud stand-in, less honest learner", clearly labeled in the UI.
- **Every response is checked:** JSON is validated with zod (retry once, then a friendly error), and
  `response.inferenceSource` is shown as an On-device or Cloud badge on every answer.
- **Every call is measured:** an Analytics `pip_call` event `{source, stage}`, a Performance trace, and the
  **Under the hood** drawer (on-device vs cloud counts, cloud calls avoided, average latency per source).
  Firebase's AI monitoring has no on-device data; these events fill that gap.
- **Cloud model names, prompts and sample counts come from Remote Config**, never hard-coded.

## For teachers

Create a class pack from a topic, your syllabus link or a PDF, share the class code, and watch a
misconception heatmap fill in as students teach. Teachers see class totals only, never a student's lesson.

**Live Teach-off:** start a live round and put the projector view on screen. The whole class teaches Pip at
once; a leaderboard reorders in real time as each student's Pip finishes an exam (Realtime Database with
presence). Students appear under generated nicknames.

## Firebase products

| Product | What Pip uses it for |
| --- | --- |
| AI Logic | All AI above, all four hybrid modes, function calling, code execution, URL context, PDF input, TTS |
| App Check | reCAPTCHA Enterprise in production, enforced on AI Logic, Firestore and Auth. Limited-use tokens (replay protection) on the Live relay and the server; AI Logic uses the standard cached token, because an exam makes many calls in a row. Debug token on localhost only |
| Authentication | Anonymous sign-in, so anyone can try Pip with no account; upgrade to Google sign-in keeps your progress |
| Cloud Firestore | Packs, probes, attempts, class stats; persistent local cache for offline use |
| Realtime Database | Live Teach-off presence (`onDisconnect`) and leaderboard |
| Remote Config | Model names, prompts, samples per question, exam size, thresholds, feature flags for every extra |
| Google Analytics | `pip_call`, `teach_attempt`, `score_up`, `hint_shown`, `tutor_marked`, `teachoff_*` |
| A/B Testing | `hint_style` (Socratic question vs worked example), goal event `score_up` |
| Performance Monitoring | Custom traces `pip_exam_on_device`, `exam_build_cloud`, `hint_cloud` and more |
| Crashlytics (web, preview) | Wired in, needs the Blaze plan; turn it on with `VITE_CRASHLYTICS=1`. On the free plan every error goes to Analytics `app_error` and a write-only Firestore `errors/` log, shown in Under the hood |
| Cloud Messaging | "Pip forgets" web push reminders, opt in; shown by our service worker |
| Firestore vector search | `findNearest` groups students' lessons by meaning for teachers (no lesson text shown) |
| Hosting | HTTPS URL, installable PWA, offline app shell via a service worker |

**Free plan stand-ins (no Blaze needed).** Pip runs entirely on the Spark plan:

| Instead of | Pip uses |
| --- | --- |
| Cloud Functions | A small Node server on Render (`relay/`) with Firebase Admin: teacher roles, class stats counted once on the server, vector search. Every call checks the App Check token and the ID token |
| Scheduled functions and Extensions | A daily GitHub Actions job (`.github/workflows/daily.yml`): push reminders, a **Genkit** weekly teacher report (email via SMTP), and an anonymous export to the **BigQuery** sandbox (no lesson text, hashed user ids) |
| Cloud Storage | Opt-in copies of notes photos, shrunk to a small JPEG inside an owner-only Firestore document |
| Google Search grounding | Wikipedia intro facts added to link packs as a free fact check |
| Image generation | Pip's sketch: the model returns shapes as JSON and the browser draws them |
| Live API App Check headers | The same Render server relays the Live API WebSocket and adds App Check and Auth headers |
| Cloud Functions (optional) | `functions/` holds the same work as 2nd gen functions for projects on Blaze; off by default |

## Run it locally

Requirements: Node 20+, Chrome 139+ on desktop.

1. **On-device model:** open `chrome://flags/#prompt-api-for-gemini-nano-multimodal-input`, set it to
   **Enabled**, and restart Chrome. The model downloads the first time you click **Download Pip** in the app
   (one time, a few minutes). Without it, Pip runs as the labeled cloud stand-in.
2. Create a Firebase project and a web app. Enable **Firebase AI Logic** (Gemini Developer API),
   **Anonymous Authentication**, **Cloud Firestore** and **Realtime Database**.
3. Publish the rules: `firestore.rules` and `database.rules.json` (console, or `firebase deploy --only firestore:rules,database`).
4. Copy `.env.example` to `.env.local` and paste your web app config.
5. Install and run:
   ```
   npm install
   npm run dev
   ```
6. Open http://localhost:5173.

**App Check on localhost:** the app uses a debug token. Either set `VITE_APPCHECK_DEBUG_TOKEN` in `.env.local`
to a UUID you register in Firebase console > App Check > Manage debug tokens, or copy the token the browser
console prints. Never add localhost to the reCAPTCHA allowed domains.

## How to test it

No login needed: Pip signs you in anonymously. The steps follow the [demo video](https://www.youtube.com/watch?v=0wcvz9Ybdik).

1. Open the app, click **Download Pip** (or continue with the cloud stand-in).
2. Pick **Our class float lab** and read the class notes. Pip takes the pre-test and gets most questions wrong.
3. Teach a short lesson that is wrong on purpose, for example "The clay boat floats because flat clay is lighter." Give Pip the exam.
   Pip fails and quotes your lesson back to you.
4. Read the tutor hint and the marked lines, fix the lesson, re-teach. The score line goes up.
5. Open **Under the hood** to see which calls ran on the device and which in the cloud.
6. Turn Wi-Fi off and reload: the app still opens, and with Nano an exam still runs on the device.
7. Teachers: click **Teachers**, create a class, start a **Live Teach-off**, and join the code from another
   browser profile. **Group lessons** shows students' explanations grouped by meaning.
8. After Pip passes, try the **viva**. Click Pip on the home screen: the 3D Pip follows your mouse.

If a message says the security check did not pass, reload the page once. The first server call can take
about 50 seconds while the free server wakes up.

**Chrome extension (optional):** load `extension/` as an unpacked extension (`chrome://extensions`,
Developer mode, Load unpacked). Highlight text on any page, right click, **Add to Pip's lesson**.

## Step 0 kill test

`/kill-test.html` runs the go/no-go gates from our plan on the real models:

1. **Wrong lessons:** teach Pip 5 deliberately wrong lessons, with the lesson-following answer at a different
   letter each time and a no-lesson control. Pass: follows the lesson in 4 of 5, picks the wrong fact with no
   lesson in at most 1 of 5.
2. **Ignorance probe:** build questions for 3 topics and probe each on the device. 2b compares probe styles;
   2c probes packs built from notes.
3. **Stability:** the same lesson 3 times. Pass: scores within 1 of 12.

Results (Gemini Nano in Chrome, on device, 3 samples per question):

| Test | Result |
| --- | --- |
| 1. Wrong lessons, plain persona | Pass: followed the wrong lesson in 4 of 5; with no lesson, picked the wrong fact in 0 of 5 |
| 1. Wrong lessons, **fictional-world persona** | **Pass: followed 5 of 5**; with no lesson, 0 of 5 wrong facts (it answered "unsure" 4 of 5 times) |
| 2. Plain probe, 30 textbook questions per topic | Fail: 1, 4 and 0 of 30 survived. Nano already knows textbook facts |
| 2b. Textbook questions, 4 probe setups | Best: probe as Pip with the fictional persona kept 6, 7 and 6 of 15 |
| 2c. Questions built from class notes, probe as Pip | **Pass: 12, 15 and 15 of 15 survived** (plain probe: 6, 10 and 7) |
| 3. Stability, same lesson 3 times | **Pass: 10, 10, 10** |

What we changed because of these numbers:

- Pip's persona frames the lesson as the only truth in a made-up world. Nano follows the lesson more
  reliably and leaks less of what it already knows.
- The pre-test asks Pip itself (same persona, empty lesson), so it measures exactly what could leak
  into the exam.
- Exams built from **your own notes, a PDF or a link** ask about the source's own examples and results.
  The built-in **Our class float lab** pack works this way: with a wrong lesson Pip scored 1 of 12, with
  a good one 11 of 12.
- If too few questions survive, the exam adds ones Pip only sometimes got right (and says so). If Pip
  already knows a topic, the app says so and offers to build the exam from your notes.

## Server and daily jobs (optional)

`relay/` is a small Node server (deployed on Render's free plan) for the Live API relay and the `/api/*`
routes. Set `FIREBASE_SERVICE_ACCOUNT` (service account JSON) and `GEMINI_API_KEY` as environment variables
on the host and as GitHub Actions secrets. The app finds the server through `VITE_LIVE_RELAY_URL` or Remote
Config `server_url`. Without it, the app falls back to client-side work and hides server-only features.

Remote Config: import `remoteconfig.template.json` in the console (Remote Config, menu, Publish from a file).
Regenerate it with `node scripts/rc-template.mjs`.

## Tests

```
npm test        # unit tests: majority vote, probe filter, scoring, grouping, tool-call parsing, leaderboard
cd relay && npm test   # server: forgetting curve, reminders, lesson grouping
npm run build   # type check + production build (also writes the service worker)
```

## License

Apache 2.0. See [LICENSE](LICENSE).
