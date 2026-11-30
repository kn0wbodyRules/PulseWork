import { Router } from 'express'
import { ApiError } from './errors.js'
import { Task, User, taskResponse, userResponse } from './models.js'
import { taskBody, taskQuery, userBody, userQuery, validateId, validateObject } from './validation.js'

function resourceRouter({ Model, bodySchema, querySchema, serialize, name }) {
  const router = Router()
  const patchSchema = bodySchema.partial()
  const notFound = () => new ApiError(404, 'RECORD_NOT_FOUND', `${name} not found.`)

  router.get('/', async (req, res) => {
    const { page, limit, ...filter } = validateObject(querySchema, req.query, 'query')
    const [records, total] = await Promise.all([
      Model.find(filter).sort({ _id: -1 }).skip((page - 1) * limit).limit(limit).lean(),
      Model.countDocuments(filter),
    ])
    res.json({ data: records.map(serialize), pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } })
  })

  router.post('/', async (req, res) => {
    requireJson(req)
    const fields = validateObject(bodySchema, req.body, 'body')
    const record = serialize(await Model.create(fields))
    res.location(`${req.baseUrl}/${record.id}`).status(201).json({ data: record })
  })

  router.get('/:id', async (req, res) => {
    const record = await Model.findById(validateId(req.params.id)).lean()
    if (!record) throw notFound()
    res.json({ data: serialize(record) })
  })

  router.patch('/:id', async (req, res) => {
    const id = validateId(req.params.id)
    requireJson(req)
    const fields = validateObject(patchSchema, req.body, 'body')
    if (Object.keys(fields).length === 0) {
      throw new ApiError(400, 'VALIDATION_ERROR', 'Provide at least one field to update.')
    }

    const record = await Model.findByIdAndUpdate(id, { $set: fields }, { runValidators: true, returnDocument: 'after' }).lean()
    if (!record) throw notFound()
    res.json({ data: serialize(record) })
  })

  router.delete('/:id', async (req, res) => {
    const result = await Model.deleteOne({ _id: validateId(req.params.id) })
    if (!result.deletedCount) throw notFound()
    res.status(204).end()
  })

  return router
}

function requireJson(req) {
  if (!req.is('application/json')) {
    throw new ApiError(415, 'UNSUPPORTED_MEDIA_TYPE', 'Use Content-Type: application/json.')
  }
}

export const taskRoutes = resourceRouter({ Model: Task, bodySchema: taskBody, querySchema: taskQuery, serialize: taskResponse, name: 'Task' })
export const userRoutes = resourceRouter({ Model: User, bodySchema: userBody, querySchema: userQuery, serialize: userResponse, name: 'User' })
