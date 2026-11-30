import { once } from 'node:events'
import { createServer } from 'node:http'
import mongoose from 'mongoose'
import { createApp } from './app.js'
import { readConfig } from './config.js'
import { Task, User } from './models.js'

async function start() {
  const config = readConfig()
  try {
    await mongoose.connect(config.mongoUri, { serverSelectionTimeoutMS: 5_000 })
    await Promise.all([Task.init(), User.init()])
  } catch {
    throw new Error('Could not connect to MongoDB or initialize its indexes. Check MONGODB_URI and database availability.')
  }

  const server = createServer({ requestTimeout: 30_000, headersTimeout: 15_000 }, createApp(config))
  try {
    const listening = once(server, 'listening')
    server.listen(config.port, config.host)
    await listening
  } catch (error) {
    throw new Error(`Could not listen on the configured host and port (${error.code ?? error.name}).`)
  }

  console.log(`PulseWorks API listening on ${config.host}:${config.port}`)
  async function stop() {
    process.off('SIGINT', shutDown)
    process.off('SIGTERM', shutDown)
    try {
      await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()))
    } finally {
      await mongoose.disconnect()
    }
  }

  function shutDown() {
    stop().catch(() => {
      console.error('Could not shut down the API cleanly.')
      process.exitCode = 1
    })
  }

  process.once('SIGINT', shutDown)
  process.once('SIGTERM', shutDown)
}

start().catch(async (error) => {
  console.error(error.message)
  process.exitCode = 1
  await mongoose.disconnect().catch(() => console.error('Could not close the MongoDB connection.'))
})
