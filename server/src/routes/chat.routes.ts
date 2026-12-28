import { Router } from 'express';
import { chatController } from '../controllers/chat.controller';
import { authMiddleware } from '../middleware/auth';

const router = Router();
router.use(authMiddleware);

router.get('/messages', chatController.listMessages);
router.post('/messages', chatController.sendMessage);
router.post('/messages/read', chatController.markAsRead);

export default router;

