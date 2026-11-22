// Which learner runs Pip's exam and probe for the whole session.
// Never mix on-device and cloud answers inside one exam.
import { InferenceMode, type Mode } from './client'
import { rcString } from '../config/remote'

export type Learner = 'device' | 'standin'

export const STANDIN_LABEL = 'Cloud stand-in, less honest learner'

export function learnerMode(l: Learner): Mode {
  return l === 'device' ? InferenceMode.ONLY_ON_DEVICE : InferenceMode.ONLY_IN_CLOUD
}

export function learnerCloudModel(): string {
  return rcString('cloud_model_standin')
}
