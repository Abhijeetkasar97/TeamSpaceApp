import { Router } from 'express';
import {
  createOrGetConversation,
  createConversationSchema,
  getMessages,
  listConversations,
  markConversationRead,
  sendMessage,
  sendMessageSchema,
} from '../controllers/chatController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { validateBody } from '../middleware/validateMiddleware.js';

const router = Router();

router.use(authenticate);

router
  .route('/conversations')
  .get(listConversations)
  .post(validateBody(createConversationSchema), createOrGetConversation);

router.get('/conversations/:id/messages', getMessages);
router.post('/conversations/:id/messages', validateBody(sendMessageSchema), sendMessage);
router.post('/conversations/:id/read', markConversationRead);

export default router;
