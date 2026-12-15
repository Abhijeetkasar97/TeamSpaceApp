import { Router } from 'express';
import {
  deleteFile,
  downloadFile,
  listFiles,
  shareFile,
  uploadFile,
} from '../controllers/fileController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { uploadAttachment } from '../middleware/uploadMiddleware.js';

const router = Router();

router.use(authenticate);

router.get('/', listFiles);
router.post('/upload', uploadAttachment.single('file'), uploadFile);
router.patch('/:id/share', shareFile);
router.get('/:id/download', downloadFile);
router.delete('/:id', deleteFile);

export default router;
