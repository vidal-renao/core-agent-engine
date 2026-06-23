# Requisitos: Middleware de Autenticación JWT

Crear un middleware de autenticación para Express en TypeScript que:

1. Extraiga el token JWT del header `Authorization` usando el esquema Bearer
2. Verifique el token con `jsonwebtoken` usando una clave secreta desde variables de entorno (`process.env.JWT_SECRET`)
3. Esté completamente tipado — cero uso de `any`
4. Extienda el tipo `Request` de Express para adjuntar el payload decodificado en `req.user`
5. Maneje todos los errores posibles de forma segura: token ausente, expirado, inválido o malformado
6. Sea compatible con el patrón de middleware de Express `(req, res, next) => void`
