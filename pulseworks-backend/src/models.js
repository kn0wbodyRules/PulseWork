import mongoose from 'mongoose'
import {
  dueDateSchema, emailMax, emailSchema, taskDescriptionMax, taskPriorities, taskStatuses, taskTitleMax, userNameMax,
} from './validation.js'

const schemaOptions = { timestamps: true, strict: 'throw', bufferCommands: false }
const attachmentSchema = new mongoose.Schema({
  url: { type: String, required: true, match: /^https:\/\/res\.cloudinary\.com\// },
  publicId: { type: String, required: true },
}, { _id: false, strict: 'throw' })

const taskSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true, maxlength: taskTitleMax },
  description: { type: String, trim: true, default: '', maxlength: taskDescriptionMax },
  priority: { type: String, required: true, enum: taskPriorities },
  status: { type: String, enum: taskStatuses, default: 'To Do', required: true },
  attachments: { type: [attachmentSchema], default: [] },
  dueDate: {
    type: String,
    default: null,
    validate: (value) => value === null || dueDateSchema.safeParse(value).success,
  },
}, schemaOptions)

const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: userNameMax },
  email: {
    type: String,
    required: true,
    trim: true,
    lowercase: true,
    maxlength: emailMax,
    unique: true,
    validate: (value) => emailSchema.safeParse(value).success,
  },
}, schemaOptions)

export const Task = mongoose.model('Task', taskSchema)
export const User = mongoose.model('User', userSchema)

export function taskResponse(task) {
  const { _id, title, description, priority, status, dueDate, attachments = [], createdAt, updatedAt } = task
  return { id: _id.toString(), title, description, priority, status, dueDate, attachments: attachments.map(({ url }) => ({ url })), createdAt, updatedAt }
}

export function userResponse(user) {
  const { _id, name, email, createdAt, updatedAt } = user
  return { id: _id.toString(), name, email, createdAt, updatedAt }
}
