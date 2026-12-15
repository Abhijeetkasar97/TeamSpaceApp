import { z } from 'zod';
import { TASK_PRIORITIES, TASK_STATUSES } from '../models/index.js';

export const createTaskSchema = z.object({
  title: z.string().trim().min(2, 'Task title must be at least 2 characters').max(180),
  description: z.string().trim().max(4000).optional(),
  project: z.string().min(1, 'Project is required'),
  assignees: z.array(z.string()).optional(),
  status: z.enum(TASK_STATUSES).optional(),
  priority: z.enum(TASK_PRIORITIES).optional(),
  startDate: z.string().optional().nullable(),
  deadline: z.string().optional().nullable(),
  labels: z.array(z.string().trim().max(30)).optional(),
  category: z.string().trim().max(60).optional(),
  dependencies: z.array(z.string()).optional(),
  estimatedHours: z.number().min(0).optional(),
});

export const updateTaskSchema = createTaskSchema.omit({ project: true }).partial().extend({
  order: z.number().optional(),
  actualHours: z.number().min(0).optional(),
});

export const moveTaskSchema = z.object({
  status: z.enum(TASK_STATUSES),
  order: z.number().optional(),
});

export const subtaskSchema = z.object({
  title: z.string().trim().min(1, 'Subtask title is required').max(200),
  completed: z.boolean().optional(),
  assignee: z.string().optional().nullable(),
});

export const commentSchema = z.object({
  content: z.string().trim().min(1, 'Comment cannot be empty').max(2000),
  mentions: z.array(z.string()).optional(),
});
