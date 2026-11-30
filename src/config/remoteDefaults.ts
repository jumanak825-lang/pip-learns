// In-app defaults for Remote Config. The console can override any of these.
// Cloud model names live here, never inside AI modules.
export const REMOTE_DEFAULTS: Record<string, string | number | boolean> = {
  cloud_model_exam: 'gemini-3.5-flash-lite',
  cloud_model_hint: 'gemini-3.5-flash-lite',
  cloud_model_standin: 'gemini-3.5-flash-lite',
  // "standard" or "hard" exam questions (see buildExamPromptHard). Set from kill test results.
  exam_style: 'standard',
  // Ignorance probe: "bare" asks Nano plainly; "persona" asks Pip (lesson-only persona) with no lesson.
  // Kill test 2b/2c: probing as Pip (same persona as the exam) keeps far more honest questions.
  probe_style: 'persona',
  samples_per_question: 3,
  // An on-device call that takes longer than this counts as a failed try (Nano can hang).
  device_timeout_ms: 45000,
  questions_per_exam: 12,
  // On device, stream the first sample so Pip's reason appears as Nano writes it.
  stream_reason: true,
  questions_to_build: 30,
  ignorance_threshold: 2,
  thinking_budget_exam: 2048,
  thinking_budget_hint: 512,
  raise_hand_debounce_ms: 2000,
  // Without Nano, raise hand falls back to the cloud quota, so it waits longer between checks.
  raise_hand_cloud_debounce_ms: 10000,
  // Client-side pacing for cloud calls; keep under the project's per-minute quota (free tier is 15).
  cloud_rpm: 14,
  // The cloud stand-in answers in one batched call; 1 sample is enough at low temperature.
  standin_samples: 1,
  voice: true,
  photo_notes: true,
  raise_hand: true,
  minimum_version: '0.1.0',
  // ---- Priority 2 extras, each behind its own flag ----
  // Tutor uses function calling to mark the lesson lines that caused wrong answers + add practice.
  tutor_tools: true,
  // Code execution re-computes numeric answer keys after an exam is built; wrong keys are dropped.
  verify_numeric_keys: true,
  // Teachers can build a pack from a syllabus link (URL context + Google Search grounding) or a PDF.
  syllabus_link: true,
  pdf_packs: true,
  // Students can build a topic from their own notes (paste or PDF). Source-specific questions
  // survive the ignorance probe far better than textbook ones (kill test 2c).
  notes_packs: true,
  // Google Search grounding for link packs. Off: the free plan has no Search grounding quota.
  search_grounding: false,
  // Free stand-in for Search grounding: Wikipedia intro facts check the answer keys of link packs.
  wiki_facts: true,
  // Pip reads its answers aloud with the browser voice.
  pip_speaks: true,
  // Read every exam answer aloud (uses many voice calls; Gemini TTS free tier is 10 a day).
  speak_each_answer: false,
  // Gemini TTS voice for Pip; empty string = browser voice only. Falls back to the browser voice
  // offline or when the TTS quota runs out.
  cloud_model_tts: 'gemini-2.5-flash-preview-tts',
  tts_voice: 'Puck',
  // A/B Testing: "socratic" (question only) or "worked_example" (a parallel solved example).
  hint_style: 'socratic',
  // ---- Priority 3 ----
  // Live Teach-off: a class teaches Pip at once; projector view with presence and a live leaderboard.
  live_teachoff: true,
  // ---- Optional extras ----
  // Inside Pip's head: what Pip believes after a lesson (on device when possible).
  pip_head: true,
  // Pip's sketch: the cloud text model describes a drawing as shapes; the app draws it (no image quota).
  pip_sketch: true,
  // Pip forgets: memory of a topic fades over days unless you re-teach it.
  pip_forgets: true,
  // Hall of lessons: share a lesson that made Pip pass, after an AI moderation check.
  hall_of_lessons: true,
  // The Professor's spoken viva after Pip passes (speech in, Gemini judges, the Professor speaks).
  viva: true,
  // Live viva over the Gemini Live API. Needs Pip's relay (relay/server.mjs) because the web SDK
  // cannot send App Check on Live WebSockets. Empty = the turn-based viva.
  live_relay_url: '',
  cloud_model_live: 'gemini-3.1-flash-live-preview',
  live_voice: 'Charon',
  // Cloud Functions (need the Blaze plan). Turn on after `firebase deploy --only functions`:
  // server-side class stats, roles, and the Genkit weekly teacher report.
  server_stats: false,
  // Teacher class report through Firebase AI Logic (works on the free plan).
  class_report: true,
  functions_enabled: false,
  // Pip's server on Render (relay/): roles, class stats, vector search. Empty = the Live relay's host.
  server_url: '',
  // Teachers: group the class's lessons by meaning (embeddings + Firestore vector search).
  similar_lessons: true,
  // Pip forgets: web push reminders (FCM). Needs vapid_key (Firebase console, Cloud Messaging).
  push_reminders: true,
  // Web Push public key (public by design; the private half stays in Firebase).
  vapid_key: 'BIT0BxhGxr7w6GFHZCjVpvIiLXo0olOGs4zACSbKPPZX1gNmphN6eYQ17H4gu9x65_YBgQF5CDRV8JEXp2rJKHw',
  // Opt-in: keep a copy of a notes photo in your account (Firestore, up to about 700 KB).
  save_uploads: true,
  // Prompt overrides: empty string means "use the built-in prompt".
  prompt_persona: '',
  prompt_build_exam: '',
  prompt_hint: '',
  prompt_photo_notes: '',
  prompt_tutor_tools: '',
  prompt_verify_keys: '',
  prompt_source_rules: '',
  prompt_class_report: '',
  prompt_tts: '',
  prompt_pip_head: '',
  prompt_pip_sketch: '',
  prompt_moderation: '',
  prompt_viva_questions: '',
  prompt_viva_judge: '',
  prompt_live_viva: '',
}
