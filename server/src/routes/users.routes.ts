import { Router } from 'express';
import { usersController } from '../controllers/users.controller';
import { authMiddleware, requireRoles } from '../middleware/auth';

const router = Router();
router.use(authMiddleware);

// Middleware to allow admin or users updating their own account
const canUpdateUser = (req: any, res: any, next: any) => {
  const currentUserId = req.user?.id;
  const targetId = req.params.id;
  if (req.user?.role === 'ADMIN' || (currentUserId && String(currentUserId) === String(targetId))) {
    if (req.user?.role !== 'ADMIN' && req.body) {
      delete req.body.role;
      delete req.body.isActive;
    }
    return next();
  }
  return res.status(403).json({ status: false, code: 403, message: 'Forbidden' });
};

// Middleware to allow admin or users resetting their own password
const canResetPassword = (req: any, res: any, next: any) => {
  const currentUserId = req.user?.id;
  const targetId = req.params.id;
  if (req.user?.role === 'ADMIN' || (currentUserId && String(currentUserId) === String(targetId))) {
    return next();
  }
  return res.status(403).json({ status: false, code: 403, message: 'Forbidden' });
};

router.get('/doctors', usersController.getDoctors);
router.get('/', requireRoles('ADMIN'), usersController.listUsers);
router.post('/', requireRoles('ADMIN'), usersController.createUser);
router.put('/:id', canUpdateUser, usersController.updateUser);
router.delete('/:id', requireRoles('ADMIN'), usersController.deleteUser);
router.post('/:id/reset-password', canResetPassword, usersController.resetPassword);

export default router;
