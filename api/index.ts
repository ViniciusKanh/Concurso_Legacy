/**
 * Vercel Function única da API (assinatura Web padrão).
 * vercel.json reescreve /api/* para esta função; o roteamento interno usa o caminho original.
 */
import { handleApiRequest } from '../server/http/router.js';

export default {
  fetch(request: Request): Promise<Response> {
    return handleApiRequest(request);
  },
};
