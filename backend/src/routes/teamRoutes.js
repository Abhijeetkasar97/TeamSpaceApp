import { Router } from 'express';
import {
  createTeam,
  deleteTeam,
  getTeamDashboard,
  getTeamDetails,
  inviteToTeam,
  listTeams,
  removeTeamMember,
  updateTeam,
  updateTeamMemberRole,
} from '../controllers/teamController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { validateBody } from '../middleware/validateMiddleware.js';
import {
  createTeamSchema,
  inviteMemberSchema,
  updateTeamMemberRoleSchema,
  updateTeamSchema,
} from '../validators/teamValidator.js';

const router = Router();

router.use(authenticate);

router.route('/').get(listTeams).post(validateBody(createTeamSchema), createTeam);
router
  .route('/:id')
  .get(getTeamDetails)
  .patch(validateBody(updateTeamSchema), updateTeam)
  .delete(deleteTeam);

router.get('/:id/dashboard', getTeamDashboard);
router.post('/:id/invite', validateBody(inviteMemberSchema), inviteToTeam);
router.patch(
  '/:id/members/:userId',
  validateBody(updateTeamMemberRoleSchema),
  updateTeamMemberRole
);
router.delete('/:id/members/:userId', removeTeamMember);

export default router;
