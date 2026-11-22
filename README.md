# Pip

**Every AI tutor teaches you. Pip learns from you.**

Pip is a small AI student that lives in your Chrome browser (Gemini Nano, on-device). You learn a topic by
teaching it to Pip. A cloud Gemini model writes Pip's exam and coaches you. If Pip fails, your explanation
had a gap. Fix the lesson and teach again until Pip passes.

Built for the #BuildHybridAI 2026 hackathon with **Firebase AI Logic hybrid inference**.

## Why hybrid is the product

Big models know too much to be honest students. Gemini Nano is small, and Pip measures what it does not
know (the "ignorance probe") so the exam only tests what you taught.

| AI call | Mode | Why |
| --- | --- | --- |
| Build exam | `ONLY_IN_CLOUD` | A strong model writes correct questions and tags misconceptions |
| Ignorance probe | `ONLY_ON_DEVICE` | Must measure Nano's own knowledge; a fallback would make it meaningless |
| Pip's exam | `ONLY_ON_DEVICE` | One model scores every answer; 3 samples per question, majority vote |
| Pip raises a hand | `PREFER_ON_DEVICE` | Runs while you type; not scored, so fallback is fine |
| Tutor hint | `PREFER_IN_CLOUD` | Quality first; offline falls back to Nano |

If Nano is not available, the whole session runs on a labeled "Cloud stand-in, less honest learner".
On-device and cloud answers are never mixed inside one exam.

## Run it locally

Requirements: Node 20+, Chrome 139+ on desktop.

1. Enable the on-device model in Chrome: open `chrome://flags/#prompt-api-for-gemini-nano-multimodal-input`,
   set it to **Enabled**, and restart Chrome.
2. Create a Firebase project, add a web app, and enable **Firebase AI Logic** (Gemini Developer API),
   **Anonymous Authentication** and **Cloud Firestore**.
3. Copy `.env.example` to `.env.local` and paste your web app config.
4. Install and run:
   ```
   npm install
   npm run dev
   ```
5. Open http://localhost:5173. On first run click **Download Pip** to fetch Gemini Nano (one time).

App Check: on localhost the app uses a debug token. Copy the token printed in the browser console into
Firebase console > App Check > Manage debug tokens. In production set `VITE_RECAPTCHA_SITE_KEY`.

## Step 0 kill test

`http://localhost:5173/kill-test.html` runs the three go/no-go gates on real models:

1. Teach Pip 5 deliberately wrong lessons. Pass if Pip follows the lesson in 4 of 5.
2. Build 30 questions for 3 topics and probe each. Pass if 10+ survive per topic.
3. Run the same lesson 3 times. Pass if scores stay within 1 of 12.

## Test

```
npm test        # unit tests: majority vote, probe filter, scoring, grouping
npm run build   # type check + production build
```

## Firebase products

AI Logic (hybrid, all four modes), App Check (reCAPTCHA Enterprise, limited-use tokens), Authentication
(anonymous), Cloud Firestore (persistent offline cache), Remote Config (model names, prompts, sample counts,
feature flags), Google Analytics (`pip_call`, `teach_attempt`, `score_up`, `hint_shown`), Performance
Monitoring (`pip_exam_on_device`, `exam_build_cloud`, `hint_cloud`), Hosting.

## License

Apache 2.0. See [LICENSE](LICENSE).
