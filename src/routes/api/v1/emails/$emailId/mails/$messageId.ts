import { createFileRoute } from '@tanstack/react-router';

import { authenticateBearer, unauthorizedResponse } from '#/lib/api-auth';
import { errorJson, json } from '#/lib/api-response';
import { getMailDetail, oauthErrorResponse } from '#/server/oauth';

/** GET /api/v1/emails/:emailId/mails/:messageId -> one message including its body, via the OAuth service. */
export const Route = createFileRoute('/api/v1/emails/$emailId/mails/$messageId')({
    server: {
        handlers: {
            GET: async ({ request, params }) => {
                if (!(await authenticateBearer(request))) return unauthorizedResponse();

                const emailId = Number(params.emailId);
                if (!Number.isInteger(emailId) || emailId <= 0) return errorJson(400, 'Bad Request', 'Invalid email id.');
                if (!params.messageId || params.messageId.length > 256) return errorJson(400, 'Bad Request', 'Invalid message id.');

                try {
                    return json({ data: await getMailDetail(emailId, params.messageId) });
                } catch (err) {
                    return oauthErrorResponse(err);
                }
            }
        }
    }
});
