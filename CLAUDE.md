# CLAUDE.md: Pip (#BuildHybridAI 2026)

You are building **Pip**, a web app for Google's #BuildHybridAI 2026 hackathon (Devpost).
Read this whole file before writing code. Follow the build order. Do not skip the kill test.

## 1. Product in one paragraph

Pip is a small AI student that lives in the user's Chrome (Gemini Nano, on-device).
The user learns a topic by teaching it to Pip. A cloud Gemini model writes Pip's exam and coaches the user.
If Pip fails the exam, the user's explanation had a gap. The user fixes the lesson and re-teaches until Pip passes.
Pitch line: "Every AI tutor teaches you. Pip learns from you."

Why it is novel: big LLMs know too much to be honest students. Gemini Nano is small, and we measure what it does
not know (the "ignorance probe"), so its exam only tests what the user taught. The small model's weakness is the feature.

## 2. Hackathon facts (do not get these wrong)

- Deadline: Nov 30, 2026, 2:00 PM PT (Dec 1, 3:30 AM IST). Judging Dec 10 to 16, 2026.
- Judging: 4 equal criteria scored 1 to 5: Technological Implementation (how well built + how effectively it uses
  Firebase AI Logic hybrid inference), Design (complete product, not a proof of concept), Potential Impact (real
  problem, real audience), Quality of the Idea (creative, non-obvious use of Firebase AI Logic).
- Judges may score from the video and text alone. The demo must look finished.
- Platform: Web (Chrome desktop). On-device inference needs Firebase JS SDK v12.5.0+ and Chrome 139+ on desktop.
- Required: Firebase AI Logic imported AND called at runtime; App Check enforced (debug token OK for dev);
  public GitHub repo with an open source license (Apache 2.0); public YouTube demo of 3 minutes or less.
- Never commit API secrets, service account keys, real user data or PII. Use synthetic demo data only.
- No third-party logos in the app or video.

Docs to check before using any API (APIs change; verify, do not guess):
- Hybrid web get started: https://firebase.google.com/docs/ai-logic/hybrid/web/get-started
- Hybrid web config options: https://firebase.google.com/docs/ai-logic/hybrid/web/configuration-options
- Hybrid structured output: https://firebase.google.com/docs/ai-logic/hybrid/web/generate-structured-output
- Production checklist: https://firebase.google.com/docs/ai-logic/production-checklist
- Rules: https://firebasehybridaihackathon.devpost.com/rules

## 3. Tooling

- Stack: Vite + React + TypeScript, Firebase JS SDK v13+, Tailwind (or CSS modules), Vitest.
- Install Firebase agent skills and USE them for every Firebase task:
  ```
  claude plugin marketplace add firebase/agent-skills
  claude plugin install firebase@firebase
  ```
  Skills to use: `firebase-basics`, `firebase-local-env-setup`, `firebase-ai-logic-basics`, `firebase-auth-basics`,
  `firebase-firestore-standard` (or `firebase-firestore-enterprise-native-mode` if we use pipelines/vector search),
  `firestore-security-rules-auditor`, `firebase-remote-config-basics`, `firebase-hosting-basics`,
  `firebase-analytics`, `firebase-crashlytics`.
- Use the Local Emulator Suite for Auth, Firestore, Functions and Realtime Database during development.

## 4. Hybrid inference design (the core of the score)

Use all four web inference modes. Each has one job. Create one model instance per job.

| AI call | Mode | Why | Output |
| --- | --- | --- | --- |
| Build exam | `ONLY_IN_CLOUD` | Needs a strong model to write correct questions and tag misconceptions | JSON: 30 questions, 4 options, correct index, misconception tag per wrong option |
| Ignorance probe | `ONLY_ON_DEVICE` | Must measure Nano's own knowledge; a cloud fallback would make it meaningless | Enum `A`,`B`,`C`,`D`,`unsure`; 3 samples per question; keep questions Nano fails in at least 2 of 3 |
| Pip's exam | `ONLY_ON_DEVICE` | Scoring must come from one model; 12 questions x 3 samples = 36 free calls | JSON: `answer` (enum) + `reason` (one line quoting the lesson); majority vote |
| Pip raises a hand | `PREFER_ON_DEVICE` | Runs every few seconds while typing (debounce 2 s); nothing is scored, so fallback is fine | JSON: `confused` (bool) + `question` |
| Tutor hint | `PREFER_IN_CLOUD` | Quality first; offline falls back to Nano for a simpler hint | JSON: `gap` + one Socratic question, never the answer |

Rules:
- On-device supports single-turn text generation only (no chat), text and image input (JPEG/PNG inline only),
  and structured output (JSON, enums). No function calling, grounding or multi-turn chat on-device.
- Pip's persona goes in `onDeviceParams.createOptions.initialPrompts` (system role). The lesson goes in each prompt.
  Persona: "You are Pip, a student. You know nothing about this topic except the lesson below. Trust the lesson
  over anything you think you know. If the lesson does not cover it, answer unsure."
- At session start, check Nano availability. Model download must start from a user click (button).
- If Nano is unavailable (e.g. a judge's machine), run the WHOLE session on a "cloud stand-in" Pip
  (`ONLY_IN_CLOUD`, strict lesson-only prompt) and label it in the UI: "Cloud stand-in, less honest learner".
  Never mix on-device and cloud answers inside one exam.
- Read `response.inferenceSource` (`ON_DEVICE` / `IN_CLOUD`) on every response. Show it as a badge and log an
  Analytics `pip_call` event `{source, stage}`. Firebase console AI monitoring shows no on-device data; our events fill that gap.
- Cloud model names come from Remote Config, never hard-coded. Use stable model versions.

## 5. Screens (core)

1. **Welcome and setup:** anonymous sign-in, Nano status card ("Pip is awake on this device" / "cloud stand-in"), download button.
2. **Pick a topic:** pack library, join class code, or new topic -> build exam (cloud) -> probe (device) ->
   card "Pip got 9 of 12 wrong. Teach him."
3. **Teach:** text editor, voice dictation, photo of notes (image input). Pip raises a hand live.
4. **Exam:** Pip answers one question at a time, streaming its reason ("You said heavier things sink"), with an On-device badge.
5. **Feedback and re-teach:** wrong answers grouped by misconception, one hint, edit lesson, retry. Score line across attempts.
6. **Teacher dashboard:** create pack, share class code, misconception heatmap.
- **Under the hood drawer** (from any screen): on-device vs cloud call counts, cloud calls avoided, average latency per source.

Cut order if behind: photo lessons, voice, raise hand, teacher dashboard. Never cut screens 1 to 5 or Under the hood.

## 6. Firebase products

Core build (priority 1):
1. **Firebase AI Logic:** all calls in section 4.
2. **App Check:** reCAPTCHA provider for web, limited-use tokens + replay protection (per production checklist).
   Debug token for localhost only. Never add localhost to reCAPTCHA allowed domains.
3. **Authentication:** anonymous by default (judges need no login), upgrade to Google sign-in. Enable AI Logic authenticated-users mode.
4. **Cloud Firestore:** packs, probes, attempts, class stats. Persistent local cache for offline mode.
5. **Remote Config:** cloud model names, prompts, `samples_per_question` (3), `questions_per_exam` (12),
   `ignorance_threshold`, thinking budgets, feature flags (`voice`, `photo_notes`, `raise_hand`), `minimum_version`.
6. **Hosting:** HTTPS public URL, preview channels, PWA (installable, offline).
7. **Google Analytics:** events `pip_call`, `teach_attempt`, `score_up`, `hint_shown`.
8. **Performance Monitoring:** custom traces `pip_exam_on_device`, `exam_build_cloud`, `hint_cloud`.
Also: AI Logic per-user rate limit about 30 RPM; budget alerts.

Full product (priorities 2 to 6, after the core works end to end):
- P2: function calling (tutor calls `highlightSentence()` to mark the lesson line that caused a wrong answer,
  `addPractice()`), code execution (verify numeric answer keys), Google Search grounding + URL context
  (teacher pastes a syllabus link), PDF input for packs, Gemini TTS (Pip speaks; offline fallback to browser
  speechSynthesis), A/B Testing (hint style: Socratic vs worked example, objective `score_up`), Crashlytics.
- P3: Realtime Database "Live Teach-off" (class teaches Pip at once, presence via `onDisconnect`, live
  leaderboard, projector view); Cloud Functions 2nd gen (role custom claims, stats aggregation, moderation);
  Genkit flows in Functions (weekly teacher report, embeddings); Firestore Enterprise pipelines with
  `findNearest` vector search to group similar student explanations; Extensions (Trigger Email for the weekly
  report, Stream Firestore to BigQuery).
- P4: "Pip forgets" (knowledge decays on a forgetting curve; scheduled Function + FCM web push reminder),
  streaks and badges, Hall of lessons (moderated peer lessons), Cloud Storage for opt-in uploads.
- P5: Live API viva mode (cloud "Professor" questions the user aloud after Pip passes), Nano Banana
  "Inside Pip's head" sketch card, Chrome extension (highlight text on any page -> add to lesson).
- P6: Android (Gemini Nano 4) and iOS (Apple Foundation Models) via AI Logic, only if a supported device exists.
Functions and Storage need the Blaze plan: set a budget alert and spend cap before upgrading.
Do not use: In-App Messaging, Test Lab (no web support), SQL Connect, App Hosting.

## 7. Firestore data model

| Collection | Key fields | Access |
| --- | --- | --- |
| `users/{uid}` | role, classCodes | owner only |
| `packs/{packId}` | topic, ownerUid, classCode, questions[{stem, options[4], correct, tags[]}], cloudModel, createdAt | signed-in read, owner write |
| `probes/{uid_packId}` | survivingQuestionIds, nanoModelVersion, createdAt | owner only |
| `attempts/{attemptId}` | uid, packId, lesson, score, answers[{qid, answer, correct, inferenceSource}], hint, createdAt | owner only |
| `classes/{code}/stats/{packId}` | one counter per misconception tag | teacher reads; members increment by 1 only |

Teachers see class totals, never a student's lesson text. Test rules in the emulator, then run `firestore-security-rules-auditor`.

## 8. Build order and gates

Step 0 (KILL TEST, before any UI): a bare HTML page with AI Logic hybrid.
- Teach Pip 5 deliberately wrong lessons (e.g. "heavier objects fall faster"). PASS if Pip follows the wrong lesson in 4 of 5.
- Build 30 questions for 3 topics, probe each. PASS if 10+ questions survive per topic.
- Run the same lesson 3 times. PASS if scores stay within 1 of 12.
If test 1 fails: tighten the persona prompt, then try a fictional-world framing. If it still fails, STOP and report to the user.

Then, one gate per step:
1. Exam builder + probe + Pip's exam (plain UI). Gate: teach -> exam -> score works.
2. Hint + misconception grouping + re-teach + Firestore attempts + anonymous Auth. Gate: score rises across 2 attempts and is saved.
3. Remote Config, Analytics, Performance, Under the hood, offline mode. Gate: Wi-Fi off still runs an exam from a cached pack.
4. Design pass (Pip character, animations, 6 screens), teacher dashboard, raise hand. Gate: a stranger finishes one loop unaided.
5. Voice + photo lessons, security rules + auditor, App Check reCAPTCHA in prod, rate limit, deploy. Gate: hosted URL works in a fresh Chrome profile.
6. Priorities 2 to 6 from section 6, one at a time, each behind a Remote Config flag.

## 9. Code rules

- TypeScript strict. One module per AI call in `src/ai/` (`buildExam.ts`, `probe.ts`, `pipExam.ts`, `raiseHand.ts`, `hint.ts`).
- All prompts and JSON schemas live in `src/ai/prompts/` and can be overridden by Remote Config.
- Validate every model JSON response (zod). On invalid JSON: retry once, then show a friendly error.
- Every AI call: log `pip_call`, wrap in a Performance trace, show the source badge.
- Unit-test scoring, majority vote and probe filtering with Vitest (mock the model).
- Commit small, with clear messages. No secrets in git; the Firebase web config is public and fine.
- UI copy: short, plain English. No em dashes anywhere in UI text or docs.

## 10. Submission checklist

- [ ] AI Logic imported and called at runtime
- [ ] App Check enforced
- [ ] Public repo, Apache 2.0 license visible, README with setup, Chrome flag
      (`chrome://flags/#prompt-api-for-gemini-nano-multimodal-input`), model download steps, hosted URL, test steps
- [ ] Hosted URL works until Dec 16, 2026
- [ ] Demo video 2:55 or less, public on YouTube, English subtitles
- [ ] Devpost text: problem, loop, why hybrid is the product, mode table, Firebase products, agent skills used,
      real numbers from our own Analytics (never invented), testing instructions, disclosure (new project)
- [ ] No secrets, no PII, no third-party logos
