import type { NextFunction, Request, Response } from 'express'

/**
 * 包装 async 路由：Express 4 不会捕获 async 抛出的异常，
 * 不处理会导致请求永久挂起。这里把 rejection 转给 next()，
 * 由全局错误中间件统一返回 500。
 */
export function asyncHandler<Req extends Request = Request>(
  fn: (req: Req, res: Response, next: NextFunction) => Promise<unknown>,
): (req: Req, res: Response, next: NextFunction) => void {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next)
  }
}
