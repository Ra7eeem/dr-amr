import { Request, Response } from 'express';
import { DrugsService } from '../services/drugs.service';
import { asyncHandler } from '../middleware/asyncHandler';
import { sendSuccess } from '../utils/response';

export class DrugsController {
  searchDrugs = asyncHandler(async (req: Request, res: Response) => {
    const q = (req.query.q as string) || '';
    const parsedLimit = req.query.limit ? parseInt(req.query.limit as string, 10) : 5000;
    const limit = Number.isFinite(parsedLimit) && parsedLimit > 0 ? parsedLimit : 5000;
    const drugs = await DrugsService.searchDrugs(q, limit);
    sendSuccess(res, drugs);
  });

  deleteDrug = asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.params;
    await DrugsService.deleteDrug(id);
    sendSuccess(res, { success: true, message: 'تم حذف الدواء من القائمة بنجاح' });
  });

  saveDrug = asyncHandler(async (req: Request, res: Response) => {
    const result = await DrugsService.saveDrug(req.body);
    sendSuccess(res, result, { message: 'تم حفظ الدواء في القائمة بنجاح' });
  });

  updateDrug = asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.params;
    const result = await DrugsService.updateDrug(id, req.body);
    sendSuccess(res, result, { message: 'تم تحديث بيانات الدواء بنجاح' });
  });

  getAnalytics = asyncHandler(async (req: Request, res: Response) => {
    const period = req.query.period as any;
    const startDate = req.query.startDate as string;
    const endDate = req.query.endDate as string;
    const stats = await DrugsService.getDrugAnalytics({ period, startDate, endDate });
    sendSuccess(res, stats);
  });

  getForms = asyncHandler(async (req: Request, res: Response) => {
    const forms = await DrugsService.getForms();
    sendSuccess(res, forms);
  });

  saveForm = asyncHandler(async (req: Request, res: Response) => {
    const form = await DrugsService.saveForm(req.body);
    sendSuccess(res, form, { message: 'تم حفظ الشكل الدوائي بنجاح' });
  });

  updateForm = asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.params;
    const form = await DrugsService.updateForm(id, req.body);
    sendSuccess(res, form, { message: 'تم تحديث الشكل الدوائي بنجاح' });
  });

  deleteForm = asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.params;
    await DrugsService.deleteForm(id);
    sendSuccess(res, { success: true, message: 'تم حذف الشكل الدوائي بنجاح' });
  });

  getNotes = asyncHandler(async (req: Request, res: Response) => {
    const q = (req.query.q as string) || '';
    const parsedLimit = req.query.limit ? parseInt(req.query.limit as string, 10) : 500;
    const limit = Number.isFinite(parsedLimit) && parsedLimit > 0 ? parsedLimit : 500;
    const notes = await DrugsService.searchNotes(q, limit);
    sendSuccess(res, notes);
  });

  saveNote = asyncHandler(async (req: Request, res: Response) => {
    const note = await DrugsService.saveNote(req.body);
    sendSuccess(res, note, { message: 'تم حفظ الملاحظة في القائمة بنجاح' });
  });

  updateNote = asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.params;
    const note = await DrugsService.updateNote(id, req.body);
    sendSuccess(res, note, { message: 'تم تحديث الملاحظة بنجاح' });
  });

  deleteNote = asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.params;
    await DrugsService.deleteNote(id);
    sendSuccess(res, { success: true, message: 'تم حذف الملاحظة من القائمة بنجاح' });
  });
}

export const drugsController = new DrugsController();
