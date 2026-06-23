import { Request, Response, NextFunction } from 'express';
import jwt, { JwtPayload, JsonWebTokenError, TokenExpiredError, NotBeforeError } from 'jsonwebtoken';

// ---------------------------------------------------------------------------
// 1. Extensión del tipo Request de Express para adjuntar el payload en req.user
// ---------------------------------------------------------------------------
declare global {
  namespace Express {
    interface Request {
      user?: JwtPayload;
    }
  }
}

// ---------------------------------------------------------------------------
// 2. Tipo de retorno explícito del middleware
// ---------------------------------------------------------------------------
type ExpressMiddleware = (req: Request, res: Response, next: NextFunction) => void;

// ---------------------------------------------------------------------------
// 3. Helper: extrae el Bearer token del header Authorization
// ---------------------------------------------------------------------------
function extractBearerToken(authorizationHeader: string | undefined): string | null {
  if (!authorizationHeader) return null;

  const parts = authorizationHeader.split(' ');

  if (parts.length !== 2 || parts[0].toLowerCase() !== 'bearer') return null;

  const token = parts[1].trim();
  return token.length > 0 ? token : null;
}

// ---------------------------------------------------------------------------
// 4. Middleware de autenticación JWT
// ---------------------------------------------------------------------------
const authenticate: ExpressMiddleware = (req: Request, res: Response, next: NextFunction): void => {
  // 4.1 Obtener la clave secreta desde variables de entorno
  const secret = process.env.JWT_SECRET;

  if (!secret || secret.trim().length === 0) {
    res.status(500).json({
      error: 'Internal Server Error',
      message: 'JWT secret is not configured on the server.',
    });
    return;
  }

  // 4.2 Extraer el token del header Authorization (esquema Bearer)
  const token = extractBearerToken(req.headers.authorization);

  if (!token) {
    res.status(401).json({
      error: 'Unauthorized',
      message: 'Authorization token is missing or malformed. Expected: Bearer <token>',
    });
    return;
  }

  // 4.3 Verificar y decodificar el token
  try {
    const decoded = jwt.verify(token, secret);

    // jwt.verify puede devolver string (tokens sin payload de objeto) o JwtPayload
    if (typeof decoded === 'string') {
      res.status(401).json({
        error: 'Unauthorized',
        message: 'Token payload is invalid.',
      });
      return;
    }

    // 4.4 Adjuntar el payload decodificado al objeto Request
    req.user = decoded;
    next();

  } catch (error: unknown) {
    // 4.5 Manejo granular de errores de jsonwebtoken
    if (error instanceof TokenExpiredError) {
      res.status(401).json({
        error: 'Unauthorized',
        message: 'Token has expired.',
        expiredAt: error.expiredAt,
      });
      return;
    }

    if (error instanceof NotBeforeError) {
      res.status(401).json({
        error: 'Unauthorized',
        message: 'Token is not yet valid.',
        notBefore: error.date,
      });
      return;
    }

    if (error instanceof JsonWebTokenError) {
      res.status(401).json({
        error: 'Unauthorized',
        message: 'Token is invalid or malformed.',
      });
      return;
    }

    // 4.6 Error inesperado — no exponer detalles internos al cliente
    res.status(500).json({
      error: 'Internal Server Error',
      message: 'An unexpected error occurred during authentication.',
    });
  }
};

export default authenticate;