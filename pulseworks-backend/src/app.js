import cors from 'cors'
import express from 'express'
import helmet from 'helmet'
import mongoose from 'mongoose'
import { ApiError, databaseUnavailable, errorHandler } from './errors.js'
import { taskRoutes, userRoutes } from './routes.js'

function requireDatabase(req, res, next) {
  if (mongoose.connection.readyState !== 1) throw databaseUnavailable()
  next()
}

export function createApp({ allowedOrigins = new Set(), production = false } = {}) {
  const app = express()
  app.disable('x-powered-by')
  app.set('query parser', 'simple')
  app.set('json escape', true)

  app.use(helmet({
    strictTransportSecurity: production,
    contentSecurityPolicy: {
      useDefaults: false,
      directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"], baseUri: ["'none'"] },
    },
  }))
  app.use((req, res, next) => {
    res.vary('Origin')
    res.set('Cache-Control', 'no-store')
    next()
  })
  app.use(cors({
    origin(origin, callback) {
      if (origin === undefined) return callback(null, false)
      if (allowedOrigins.has(origin)) return callback(null, true)
      callback(new ApiError(403, 'ORIGIN_NOT_ALLOWED', 'This origin is not allowed.'))
    },
    methods: ['GET', 'HEAD', 'POST', 'PATCH', 'DELETE'],
    allowedHeaders: ['Content-Type'],
    maxAge: 600,
  }))

  app.get('/api/health', requireDatabase, async (req, res) => {
    try {
      await mongoose.connection.db.command({ ping: 1 }, { timeoutMS: 1_500 })
    } catch {
      throw databaseUnavailable()
    }
    res.json({ status: 'ok' })
  })

  const jsonBody = express.json({ limit: '16kb', inflate: false })
  app.use('/api/tasks', jsonBody, requireDatabase, taskRoutes)
  app.use('/api/users', jsonBody, requireDatabase, userRoutes)
  app.use((req, res, next) => next(new ApiError(404, 'ROUTE_NOT_FOUND', 'Route not found.')))
  app.use(errorHandler)
  return app
}
