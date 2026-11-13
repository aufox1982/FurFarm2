import type { NextFunction, Request, Response } from 'express';

/** Обёртка для async-обработчиков: ошибки уходят в общий обработчик */
export const h = (fn: (req: Request, res: Response) => Promise<unknown>) =>
  (req: Request, res: Response, next: NextFunction) => { fn(req, res).catch(next); };
