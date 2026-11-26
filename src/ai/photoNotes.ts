// Photo of notes: PREFER_ON_DEVICE with image input. Gemini Nano reads the learner's notes on the
// device (private, free, works offline); without Nano the cloud reads them instead.
// The text goes into the lesson in the learner's own words. Feature flag: `photo_notes`.
import { InferenceMode, PipAIError, runCall, type CallResult } from './client'
import { photoNotesPrompt, photoNotesSchema, photoNotesZod } from './prompts'
import { rcString } from '../config/remote'

/** On-device image input accepts JPEG and PNG inline. Long side capped to keep the prompt small. */
const MAX_SIDE = 1280

export interface NotesPhoto {
  /** base64 JPEG, no data: prefix */
  data: string
  width: number
  height: number
}

/** Downscale and re-encode any camera image as JPEG in the browser. */
export async function preparePhoto(file: File): Promise<NotesPhoto> {
  if (!file.type.startsWith('image/')) throw new PipAIError('not an image', 'Please choose a photo.')
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new PipAIError('decode failed', 'Could not open that photo. Try a JPEG or PNG.')
  })
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height))
  const width = Math.round(bitmap.width * scale)
  const height = Math.round(bitmap.height * scale)
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new PipAIError('no canvas', 'Could not read that photo.')
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, width, height)
  ctx.drawImage(bitmap, 0, 0, width, height)
  bitmap.close()
  const data = canvas.toDataURL('image/jpeg', 0.85).split(',')[1] ?? ''
  return { data, width, height }
}

export async function readNotesPhoto(topic: string, photo: NotesPhoto): Promise<CallResult<{ readable: boolean; text: string }>> {
  return runCall(
    'photo_notes',
    {
      key: 'photo_notes',
      mode: InferenceMode.PREFER_ON_DEVICE,
      cloudModel: rcString('cloud_model_hint'),
      schema: photoNotesSchema,
      mime: 'application/json',
      temperature: 0.2,
      imageInput: true,
    },
    [photoNotesPrompt(topic), { type: 'inlineData', inlineData: { mimeType: 'image/jpeg', data: photo.data } }],
    photoNotesZod,
  )
}
