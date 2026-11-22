// In-app defaults for Remote Config. The console can override any of these.
// Cloud model names live here, never inside AI modules.
export const REMOTE_DEFAULTS: Record<string, string | number | boolean> = {
  cloud_model_exam: 'gemini-3.5-flash-lite',
  cloud_model_hint: 'gemini-3.5-flash-lite',
  cloud_model_standin: 'gemini-3.5-flash-lite',
  samples_per_question: 3,
  questions_per_exam: 12,
  questions_to_build: 30,
  ignorance_threshold: 2,
  thinking_budget_exam: 2048,
  thinking_budget_hint: 512,
  raise_hand_debounce_ms: 2000,
  voice: true,
  photo_notes: true,
  raise_hand: true,
  minimum_version: '0.1.0',
  // Prompt overrides: empty string means "use the built-in prompt".
  prompt_persona: '',
  prompt_build_exam: '',
  prompt_hint: '',
}
