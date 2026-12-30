import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { User } from '../models';
import { config } from '../config/env';
import { UnauthorizedError, ForbiddenError } from '../utils/errors';

export interface AuthUser {
  id: string;
  username: string;
  role: 'ADMIN' | 'DOCTOR' | 'RECEPTION';
  name: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export async function authMiddleware(req: Request, _res: Response, next: NextFunction) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new UnauthorizedError('Authentication token missing or invalid');
    }

    const token = authHeader.substring(7);
    const secret = config.jwt.accessSecret;
    if (!secret) {
      throw new Error('JWT_ACCESS_SECRET is not configured');
    }

    let payload: any;
    try {
      payload = jwt.verify(token, secret);
    } catch {
      throw new UnauthorizedError('Invalid or expired access token');
    }

    let user = await User.findById(payload.sub);
    // Fallback آمن للعيادة المحلية في حالة استعادة نسخة احتياطية أو إعادة تهيئة الحساب مع بقاء نفس اسم المستخدم والدور
    if (!user && payload.username && payload.role) {
      user = await User.findOne({
        username: String(payload.username).toLowerCase().trim(),
        role: payload.role,
        deletedAt: null,
        isActive: true,
      });
    }
    if (!user || user.deletedAt || !user.isActive) {
      throw new UnauthorizedError('User account not found or inactive');
    }

    req.user = {
      id: user.id,
      username: user.username,
      role: user.role,
      name: user.name,
    };

    next();
  } catch (error) {
    next(error);
  }
}

export function requireRoles(...roles: Array<'ADMIN' | 'DOCTOR' | 'RECEPTION'>) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) {
      return next(new UnauthorizedError('Authentication required'));
    }

    if (!roles.includes(req.user.role)) {
      return next(new ForbiddenError('You do not have permission to access this resource'));
    }

    next();
  };
}
