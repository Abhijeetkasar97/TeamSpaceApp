import { z } from 'zod';
import { PROJECT_MEMBER_ROLES, PROJECT_PRIORITIES, PROJECT_STATUSES } from '../models/index.js';

export const createProjectSchema = z.object({
  name: z.string().trim().min(2, 'Project name must be at least 2 characters').max(120),
  key: z.string().trim().max(10).optional(),
  description: z.string().trim().max(2000).optional(),
  team: z.string().min(1, 'Team is required'),
  manager: z.string().optional(),
  status: z.enum(PROJECT_STATUSES).optional(),
  priority: z.enum(PROJECT_PRIORITIES).optional(),
  startDate: z.string().optional().nullable(),
  endDate: z.string().optional().nullable(),
  progress: z.number().min(0).max(100).optional(),
  tags: z.array(z.string().trim().max(30)).optional(),
  members: z.array(z.string()).optional(),
});

export const updateProjectSchema = createProjectSchema.omit({ team: true }).partial();

export const addProjectMemberSchema = z.object({
  userId: z.string().min(1, 'User ID is required'),
  role: z.enum(PROJECT_MEMBER_ROLES).default('Contributor'),
});

export const milestoneSchema = z.object({
  title: z.string().trim().min(2, 'Milestone title is required').max(140),
  description: z.string().trim().max(500).optional(),
  dueDate: z.string().optional().nullable(),
  completed: z.boolean().optional(),
});
