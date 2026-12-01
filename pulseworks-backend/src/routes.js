import { randomUUID } from 'node:crypto'
import { Router } from 'express'
import { maxAttachments, normalizeImage, readAttachment, removeAttachment } from './attachments.js'
import { ApiError } from './errors.js'
import { Task, User, taskResponse, userResponse } from './models.js'
import { taskBody, taskQuery, userBody, userQuery, validateId, validateObject } from './validation.js'

function resourceRouter({ Model, bodySchema, querySchema, serialize, name, onDelete }) {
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
    const record = await Model.findByIdAndDelete(validateId(req.params.id)).lean()
    if (!record) throw notFound()
    await onDelete?.(record)
    res.status(204).end()
  })

  return router
}

function requireJson(req) {
  if (!req.is('application/json')) {
    throw new ApiError(415, 'UNSUPPORTED_MEDIA_TYPE', 'Use Content-Type: application/json.')
  }
}

export function createTaskRoutes(storage) {
  const router = resourceRouter({
    Model: Task, bodySchema: taskBody, querySchema: taskQuery, serialize: taskResponse, name: 'Task',
    async onDelete(task) {
      await Promise.all((task.attachments ?? []).map(({ publicId }) => removeAttachment(storage, publicId)))
    },
  })

  router.post('/:id/attachments', readAttachment, async (req, res) => {
    const id = validateId(req.params.id)
    if (!storage) throw new ApiError(503, 'ATTACHMENTS_UNAVAILABLE', 'Attachment storage is not configured.')
    const task = await Task.findById(id).select('attachments').lean()
    if (!task) throw new ApiError(404, 'RECORD_NOT_FOUND', 'Task not found.')
    if ((task.attachments?.length ?? 0) >= maxAttachments) throw attachmentLimit()

    const buffer = await normalizeImage(req.file.buffer)
    const publicId = `pulseworks/tasks/${task._id}/${randomUUID()}`
    let url
    try {
      url = await storage.upload(buffer, publicId)
    } catch {
      await removeAttachment(storage, publicId)
      throw new ApiError(502, 'UPLOAD_FAILED', 'The image could not be uploaded.')
    }

    let updated
    try {
      updated = await Task.findOneAndUpdate(
        { _id: id, [`attachments.${maxAttachments - 1}`]: { $exists: false } },
        { $push: { attachments: { url, publicId } } },
        { runValidators: true, returnDocument: 'after' },
      ).lean()
    } catch (error) {
      // The update may have reached MongoDB before the connection failed.
      const recorded = await Task.exists({ _id: id, 'attachments.publicId': publicId }).catch(() => undefined)
      if (recorded === null) await removeAttachment(storage, publicId)
      if (recorded === undefined) console.error('Could not confirm attachment persistence:', publicId)
      throw error
    }

    if (!updated) {
      await removeAttachment(storage, publicId)
      if (!await Task.exists({ _id: id })) throw new ApiError(404, 'RECORD_NOT_FOUND', 'Task not found.')
      throw attachmentLimit()
    }
    res.status(201).json({ data: taskResponse(updated) })
  })

  return router
}

function attachmentLimit() {
  return new ApiError(409, 'ATTACHMENT_LIMIT', `A task can have at most ${maxAttachments} attachments.`)
}

export const userRoutes = resourceRouter({ Model: User, bodySchema: userBody, querySchema: userQuery, serialize: userResponse, name: 'User' })
