import { createFileRoute } from '@tanstack/react-router';

import { authenticateBearer, unauthorizedResponse } from '#/lib/api-auth';
import { errorJson, json } from '#/lib/api-response';
import { getInbox, oauthErrorResponse } from '#/server/oauth';

/** GET /api/v1/emails/:emailId/mails -> latest 50 inbox messages (newest first), via the OAuth service. */
export const Route = createFileRoute('/api/v1/emails/$emailId/mails')({
    server: {
        handlers: {
            GET: async ({ request, params }) => {
                if (!(await authenticateBearer(request))) return unauthorizedResponse();

                const emailId = Number(params.emailId);
                if (!Number.isInteger(emailId) || emailId <= 0) return errorJson(400, 'Bad Request', 'Invalid email id.');

                try {
                    return json({ data: await getInbox(emailId) });
                } catch (err) {
                    return oauthErrorResponse(err);
                }
            }
        }
    }
});
