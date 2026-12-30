import { Router } from 'express';
import { patientsController } from '../controllers/patients.controller';
import { prescriptionsController } from '../controllers/prescriptions.controller';
import { authMiddleware, requireRoles } from '../middleware/auth';

const router = Router();
router.use(authMiddleware);

router.post('/', patientsController.createPatient);
router.get('/', patientsController.searchPatients);
router.get('/:id', patientsController.getPatientById);
router.put('/:id', patientsController.updatePatient);
router.delete('/:id', patientsController.deletePatient);
router.post('/:id/archive', patientsController.archivePatient);
router.post('/:id/attachments', patientsController.addAttachments);
router.delete('/:id/attachments/:attachmentId', patientsController.removeAttachment);
router.get('/:id/history', requireRoles('ADMIN', 'DOCTOR'), patientsController.getPatientHistory);
router.get('/:id/summary', requireRoles('ADMIN', 'DOCTOR'), patientsController.getPatientSummary);
router.get(
  '/:id/booking-summary',
  requireRoles('ADMIN', 'DOCTOR', 'RECEPTION'),
  patientsController.getPatientBookingSummary,
);
router.get(
  '/:id/prescriptions',
  requireRoles('ADMIN', 'DOCTOR'),
  prescriptionsController.getByPatient,
);

export default router;
