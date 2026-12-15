import { Router } from 'express';
import {
  breakdownTaskSubtasks,
  generateProjectPlan,
  generateTaskDescription,
  getProductivityInsights,
  identifyDeadlineRisks,
  meetingSummarySchema,
  projectPlanSchema,
  projectSummarySchema,
  summarizeMeeting,
  summarizeProjectStatus,
  taskBreakdownSchema,
  taskDescriptionSchema,
} from '../controllers/aiController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { validateBody } from '../middleware/validateMiddleware.js';

const router = Router();

router.use(authenticate);

router.post('/task-description', validateBody(taskDescriptionSchema), generateTaskDescription);
router.post('/project-plan', validateBody(projectPlanSchema), generateProjectPlan);
router.post('/task-breakdown', validateBody(taskBreakdownSchema), breakdownTaskSubtasks);
router.post('/meeting-summary', validateBody(meetingSummarySchema), summarizeMeeting);
router.post('/project-summary', validateBody(projectSummarySchema), summarizeProjectStatus);
router.get('/productivity-insights', getProductivityInsights);
router.get('/deadline-risks', identifyDeadlineRisks);

export default router;
