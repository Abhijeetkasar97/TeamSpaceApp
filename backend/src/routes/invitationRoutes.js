import { Router } from 'express';
import { listMyInvitations, respondToInvitation } from '../controllers/teamController.js';
import { authenticate } from '../middleware/authMiddleware.js';

const router = Router();

router.use(authenticate);

router.get('/', listMyInvitations);
router.post('/:id/accept', respondToInvitation);
router.post('/:id/reject', respondToInvitation);

export default router;
