// In-app defaults for Remote Config. The console can override any of these.
// Cloud model names live here, never inside AI modules.
export const REMOTE_DEFAULTS: Record<string, string | number | boolean> = {
  cloud_model_exam: 'gemini-3.5-flash-lite',
  cloud_model_hint: 'gemini-3.5-flash-lite',
  cloud_model_standin: 'gemini-3.5-flash-lite',
  // "standard" or "hard" exam questions (see buildExamPromptHard). Set from kill test results.
  exam_style: 'standard',
  // Ignorance probe: "bare" asks Nano plainly; "persona" asks Pip (lesson-only persona) with no lesson.
  probe_style: 'bare',
  samples_per_question: 3,
  questions_per_exam: 12,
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
  // Prompt overrides: empty string means "use the built-in prompt".
  prompt_persona: '',
  prompt_build_exam: '',
  prompt_hint: '',
}
