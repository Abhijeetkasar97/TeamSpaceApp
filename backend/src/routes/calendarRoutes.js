import { Router } from 'express';
import {
  calendarEventSchema,
  createCalendarEvent,
  deleteCalendarEvent,
  listCalendarItems,
  updateCalendarEvent,
  updateCalendarEventSchema,
} from '../controllers/calendarController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { validateBody } from '../middleware/validateMiddleware.js';

const router = Router();

router.use(authenticate);

router
  .route('/')
  .get(listCalendarItems)
  .post(validateBody(calendarEventSchema), createCalendarEvent);

router
  .route('/:id')
  .patch(validateBody(updateCalendarEventSchema), updateCalendarEvent)
  .delete(deleteCalendarEvent);

export default router;
