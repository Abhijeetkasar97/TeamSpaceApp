import { Router } from 'express';
import {
  addMilestone,
  addProjectMember,
  createProject,
  deleteMilestone,
  deleteProject,
  getProjectDetails,
  listProjects,
  removeProjectMember,
  toggleMilestone,
  updateProject,
} from '../controllers/projectController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { validateBody } from '../middleware/validateMiddleware.js';
import {
  addProjectMemberSchema,
  createProjectSchema,
  milestoneSchema,
  updateProjectSchema,
} from '../validators/projectValidator.js';

const router = Router();

router.use(authenticate);

router.route('/').get(listProjects).post(validateBody(createProjectSchema), createProject);

router
  .route('/:id')
  .get(getProjectDetails)
  .patch(validateBody(updateProjectSchema), updateProject)
  .delete(deleteProject);

router.post('/:id/members', validateBody(addProjectMemberSchema), addProjectMember);
router.delete('/:id/members/:userId', removeProjectMember);

router.post('/:id/milestones', validateBody(milestoneSchema), addMilestone);
router.patch('/:id/milestones/:milestoneId', toggleMilestone);
router.delete('/:id/milestones/:milestoneId', deleteMilestone);

export default router;
