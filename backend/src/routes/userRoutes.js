import { Router } from 'express';
import { listUsers, updateUserRole } from '../controllers/authController.js';
import { authenticate, authorizeRoles } from '../middleware/authMiddleware.js';
import { validateBody } from '../middleware/validateMiddleware.js';
import { updateUserRoleSchema } from '../validators/authValidator.js';

const router = Router();

router.use(authenticate);

router.get('/', listUsers);
router.patch(
  '/:id/role',
  authorizeRoles('Super Admin', 'Admin'),
  validateBody(updateUserRoleSchema),
  updateUserRole
);

export default router;
