import { v2 as cloudinary } from 'cloudinary'
import multer from 'multer'
import sharp from 'sharp'
import { ApiError } from './errors.js'

export const maxAttachments = 10
const maxBytes = 5 * 1024 * 1024
const formats = new Set(['jpeg', 'png', 'webp'])
const pngSignature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
const readFile = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: maxBytes + 1, files: 1, fields: 0, headerPairs: 100 },
}).single('image')

const tooLarge = () => new ApiError(413, 'IMAGE_TOO_LARGE', 'Images must be 5 MB or smaller.')

export function readAttachment(req, res, next) {
  if (!req.is('multipart/form-data')) {
    return next(new ApiError(415, 'UNSUPPORTED_MEDIA_TYPE', 'Use multipart/form-data with an image field.'))
  }
  readFile(req, res, (error) => {
    if (error?.code === 'LIMIT_FILE_SIZE' || req.file?.size > maxBytes) return next(tooLarge())
    if (error || !req.file) return next(new ApiError(400, 'INVALID_UPLOAD', 'Send exactly one file in the image field.'))
    next()
  })
}

export async function normalizeImage(buffer) {
  let normalized
  try {
    if (hasImageSignature(buffer)) {
      const image = sharp(buffer, { failOn: 'warning', limitInputPixels: 16_000_000 })
      const { format, pages } = await image.metadata()
      if (formats.has(format) && !(pages > 1)) normalized = await image.rotate().toFormat(format).toBuffer()
    }
  } catch {
    // Invalid or oversized decoded images share the same public error.
  }
  if (!normalized) throw new ApiError(415, 'INVALID_IMAGE', 'Send a valid JPEG, PNG, or WebP image up to 16 megapixels.')
  if (normalized.length > maxBytes) throw tooLarge()
  return normalized
}

function hasImageSignature(buffer) {
  return (buffer[0] === 255 && buffer[1] === 216 && buffer[2] === 255) ||
    buffer.subarray(0, pngSignature.length).equals(pngSignature) ||
    (buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP')
}

export function createCloudinaryStorage(connection) {
  if (!connection) return null

  let credentials
  try {
    const url = new URL(connection)
    if (url.protocol !== 'cloudinary:' || !/^[a-z0-9_-]+$/.test(url.hostname) || !url.username || !url.password || url.port) throw new Error()
    credentials = { cloud_name: url.hostname, api_key: decodeURIComponent(url.username), api_secret: decodeURIComponent(url.password) }
  } catch {
    throw new Error('CLOUDINARY_URL must be a valid Cloudinary connection string.')
  }

  const options = { ...credentials, resource_type: 'image', timeout: 20_000 }
  return {
    async upload(buffer, publicId) {
      const result = await new Promise((resolve, reject) => {
        cloudinary.uploader.upload_stream({ ...options, public_id: publicId, overwrite: false }, (error, uploaded) => {
          if (error) reject(error)
          else resolve(uploaded)
        }).end(buffer)
      })
      const url = new URL(result.secure_url)
      if (url.origin !== 'https://res.cloudinary.com' || url.username || url.password ||
          !url.pathname.startsWith(`/${credentials.cloud_name}/image/upload/`) || result.public_id !== publicId) {
        throw new Error('Invalid Cloudinary upload response.')
      }
      return url.href
    },
    async remove(publicId) {
      const { result } = await cloudinary.uploader.destroy(publicId, { ...options, invalidate: true })
      if (!['ok', 'not found'].includes(result)) throw new Error('Cloudinary asset removal failed.')
    },
  }
}

export async function removeAttachment(storage, publicId) {
  try {
    if (!storage) throw new Error('Storage unavailable.')
    await storage.remove(publicId)
  } catch {
    console.error('Could not clean up attachment:', publicId)
  }
}
