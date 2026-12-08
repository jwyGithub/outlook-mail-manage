import { createFileRoute } from '@tanstack/react-router';

import { authenticateBearer, unauthorizedResponse } from '#/lib/api-auth';
import { errorJson, json } from '#/lib/api-response';
import { checkAccessToken, oauthErrorResponse } from '#/server/oauth';

/** POST /api/v1/emails/:emailId/check -> is the stored access_token valid? (read-only) */
export const Route = createFileRoute('/api/v1/emails/$emailId/check')({
    server: {
        handlers: {
            POST: async ({ request, params }) => {
                if (!(await authenticateBearer(request))) return unauthorizedResponse();

                const emailId = Number(params.emailId);
                if (!Number.isInteger(emailId) || emailId <= 0) return errorJson(400, 'Bad Request', 'Invalid email id.');

                try {
                    return json({ data: await checkAccessToken(emailId) });
                } catch (err) {
                    return oauthErrorResponse(err);
                }
            }
        }
    }
});
