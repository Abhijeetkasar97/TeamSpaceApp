import { z } from 'zod';
import { TEAM_ROLES } from '../models/index.js';

export const createTeamSchema = z.object({
  name: z.string().trim().min(2, 'Team name must be at least 2 characters').max(80),
  description: z.string().trim().max(600).optional(),
  tags: z.array(z.string().trim().max(30)).optional(),
  settings: z
    .object({
      isPrivate: z.boolean().optional(),
      allowMemberInvites: z.boolean().optional(),
    })
    .optional(),
});

export const updateTeamSchema = createTeamSchema.partial();

export const inviteMemberSchema = z.object({
  email: z.string().trim().email('Valid email is required').toLowerCase(),
  role: z.enum(TEAM_ROLES).default('Team Member'),
  projectId: z.string().optional(),
});

export const updateTeamMemberRoleSchema = z.object({
  role: z.enum(TEAM_ROLES),
});
