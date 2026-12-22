import { Request, Response } from 'express';
import { settingsService } from '../services/settings.service';
import { RealtimeService } from '../realtime/socket.server';
import { asyncHandler } from '../middleware/asyncHandler';
import { sendSuccess } from '../utils/response';

export class SettingsController {
  getAll = asyncHandler(async (_req: Request, res: Response) => {
    const settings = await settingsService.getAll();
    sendSuccess(res, settings);
  });

  update = asyncHandler(async (req: Request, res: Response) => {
    const settings = await settingsService.update(req.body);
    sendSuccess(res, settings, { message: 'Settings updated successfully' });
  });

  getServicePricing = asyncHandler(async (_req: Request, res: Response) => {
    const pricing = await settingsService.getServicePricing();
    sendSuccess(res, pricing);
  });

  updateServicePricing = asyncHandler(async (req: Request, res: Response) => {
    const items = Array.isArray(req.body) ? req.body : req.body?.items;
    const pricing = await settingsService.updateServicePricing(items);
    RealtimeService.emitPricingUpdated(pricing);
    sendSuccess(res, pricing, { message: 'Service pricing updated successfully' });
  });
}

export const settingsController = new SettingsController();
