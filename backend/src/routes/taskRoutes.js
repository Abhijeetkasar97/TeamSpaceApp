import { Router } from 'express';
import {
  addComment,
  addSubtask,
  createTask,
  deleteComment,
  deleteSubtask,
  deleteTask,
  getTaskDetails,
  listTasks,
  moveTaskStatus,
  updateSubtask,
  updateTask,
} from '../controllers/taskController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { validateBody } from '../middleware/validateMiddleware.js';
import {
  commentSchema,
  createTaskSchema,
  moveTaskSchema,
  subtaskSchema,
  updateTaskSchema,
} from '../validators/taskValidator.js';

const router = Router();

router.use(authenticate);

router.route('/').get(listTasks).post(validateBody(createTaskSchema), createTask);
router
  .route('/:id')
  .get(getTaskDetails)
  .patch(validateBody(updateTaskSchema), updateTask)
  .delete(deleteTask);

router.patch('/:id/move', validateBody(moveTaskSchema), moveTaskStatus);

router.post('/:id/subtasks', validateBody(subtaskSchema), addSubtask);
router.patch('/:id/subtasks/:subtaskId', updateSubtask);
router.delete('/:id/subtasks/:subtaskId', deleteSubtask);

router.post('/:id/comments', validateBody(commentSchema), addComment);
router.delete('/:id/comments/:commentId', deleteComment);

export default router;
