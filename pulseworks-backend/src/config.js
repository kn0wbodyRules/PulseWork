export function readConfig(env = process.env) {
  const host = env.HOST?.trim() || '127.0.0.1'
  const rawPort = env.PORT ?? '4000'
  const port = Number(rawPort)
  if (!/^\d+$/.test(rawPort) || !Number.isInteger(port) || port < 1 || port > 65_535) {
    throw new Error('PORT must be an integer from 1 to 65535.')
  }

  const mongoUri = env.MONGODB_URI?.trim()
  if (!/^mongodb(?:\+srv)?:\/\//.test(mongoUri ?? '')) {
    throw new Error('Set MONGODB_URI to a MongoDB connection string.')
  }

  const origins = (env.CORS_ORIGINS ?? '').split(',').map((origin) => origin.trim()).filter(Boolean)
  return {
    host, port, mongoUri, allowedOrigins: new Set(origins.map(parseOrigin)), production: env.NODE_ENV === 'production',
    cloudinaryUrl: env.CLOUDINARY_URL?.trim(),
  }
}

function parseOrigin(origin) {
  try {
    const { protocol, origin: canonicalOrigin } = new URL(origin)
    if (['http:', 'https:'].includes(protocol) && [canonicalOrigin, `${canonicalOrigin}/`].includes(origin)) {
      return canonicalOrigin
    }
  } catch {
    // Use a consistent configuration error for malformed origins.
  }
  throw new Error('CORS_ORIGINS must contain comma-separated HTTP or HTTPS origins.')
}
