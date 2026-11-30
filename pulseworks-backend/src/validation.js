import { z } from 'zod'
import { ApiError } from './errors.js'

export const taskPriorities = ['Low', 'Medium', 'High']
export const taskStatuses = ['To Do', 'In Progress', 'Done']
export const taskTitleMax = 120
export const taskDescriptionMax = 1000
export const userNameMax = 100
export const emailMax = 254

const singleLineText = /^[^\u0000-\u001f\u007f]*$/
const multilineText = /^[^\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]*$/
export const dueDateSchema = z.iso.date()
export const emailSchema = z.string().trim().toLowerCase().max(emailMax).pipe(z.email())

export const taskBody = z.strictObject({
  title: z.string().trim().min(1).max(taskTitleMax).regex(singleLineText, 'Use a single line of text.'),
  description: z.string().trim().max(taskDescriptionMax).regex(multilineText, 'Contains unsupported control characters.').optional(),
  priority: z.enum(taskPriorities),
  status: z.enum(taskStatuses).optional(),
  dueDate: dueDateSchema.nullable().optional(),
})

export const userBody = z.strictObject({
  name: z.string().trim().min(1).max(userNameMax).regex(singleLineText, 'Use a single line of text.'),
  email: emailSchema,
})

const pageNumber = (max) => z.string().regex(/^[1-9][0-9]*$/).transform(Number).pipe(z.number().int().max(max))
const pagination = { page: pageNumber(10_000).default(1), limit: pageNumber(100).default(20) }
export const userQuery = z.strictObject(pagination)
export const taskQuery = z.strictObject({
  ...pagination,
  status: z.enum(taskStatuses).optional(),
  priority: z.enum(taskPriorities).optional(),
})

export function validateObject(schema, input, location) {
  if (input && Object.keys(input).some((key) => !Object.hasOwn(schema.shape, key))) {
    throw new ApiError(400, 'VALIDATION_ERROR', `The ${location} contains unsupported fields.`)
  }

  const result = schema.safeParse(input)
  if (result.success) return result.data

  throw new ApiError(400, 'VALIDATION_ERROR', `Invalid ${location}.`, result.error.issues.map((issue) => ({
    field: issue.path.join('.') || location,
    message: issue.message,
  })))
}

export function validateId(id) {
  if (id.length !== 24 || !/^[a-f0-9]{24}$/i.test(id)) {
    throw new ApiError(400, 'INVALID_ID', 'Provide a valid record ID.')
  }
  return id
}
