import type { NextFunction, Response } from 'express';
import type { AuthRequest } from './auth.ts';

interface BucketEntry {
  timestamps: number[];
}

const buckets = new Map<string, BucketEntry>();

export function createRateLimiter(options: {
  windowMs: number;
  maxRequests: number;
  keyPrefix: string;
}) {
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    const uid = req.user?.uid || req.ip || 'anonymous';
    const key = `${options.keyPrefix}:${uid}`;
    const now = Date.now();
    const cutoff = now - options.windowMs;

    const existing = buckets.get(key) || { timestamps: [] };
    const active = existing.timestamps.filter((t) => t > cutoff);

    if (active.length >= options.maxRequests) {
      const retryAfterSec = Math.ceil((active[0] + options.windowMs - now) / 1000);
      res.setHeader('Retry-After', String(Math.max(1, retryAfterSec)));
      res.status(429).json({
        error: 'Rate limit exceeded. Please wait briefly before running another request.',
        retryAfterSeconds: Math.max(1, retryAfterSec),
      });
      return;
    }

    active.push(now);
    buckets.set(key, { timestamps: active });
    next();
  };
}
