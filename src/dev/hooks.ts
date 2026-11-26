// Dev only: expose the app's real AI functions to automated tests (window.__pip).
// Loaded from main.tsx behind import.meta.env.DEV, so it never ships in production builds.
import { probe } from '../ai/probe'
import { askPip, runExam } from '../ai/pipExam'
import { buildExam } from '../ai/buildExam'
import { hint } from '../ai/hint'
import { raiseHand } from '../ai/raiseHand'
import { groupByMisconception, scoreExam } from '../ai/scoring'
import { PACKS } from '../data/packs'
import * as aiSdk from 'firebase/ai'
import * as appSdk from 'firebase/app'
import * as appCheckSdk from 'firebase/app-check'
import * as authSdk from 'firebase/auth'
import { firebaseConfig } from '../firebase'
import { ensureSignedIn, fb, reportError } from '../firebase'
import { rawLog } from '../ai/client'
import { setCooldown } from '../lib/cooldown'
import { tutorTools } from '../ai/tutorTools'
import { verifyNumericKeys } from '../ai/verifyKeys'
import { buildPackFromSource } from '../ai/syllabus'
import * as live from '../lib/live'
import { classReport } from '../ai/classReport'
import * as rtdbSdk from 'firebase/database'
import { newClassCode, savePack, shareToHall } from '../lib/db'
import { moderateLesson } from '../ai/moderate'
import { vivaJudge, vivaQuestions } from '../ai/viva'
import { startLiveViva } from '../ai/liveViva'
import { liveRelayUrl } from '../lib/liveRelay'

;(globalThis as unknown as { __pip: unknown }).__pip = {
  probe,
  askPip,
  runExam,
  buildExam,
  hint,
  raiseHand,
  groupByMisconception,
  scoreExam,
  PACKS,
  ensureSignedIn,
  fb,
  aiSdk,
  appSdk,
  appCheckSdk,
  authSdk,
  firebaseConfig,
  reportError,
  rawLog,
  setCooldown,
  tutorTools,
  verifyNumericKeys,
  buildPackFromSource,
  live,
  classReport,
  rtdbSdk,
  savePack,
  shareToHall,
  moderateLesson,
  vivaQuestions,
  vivaJudge,
  startLiveViva,
  liveRelayUrl,
  newClassCode,
}
