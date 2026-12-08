import { createFileRoute } from '@tanstack/react-router';

import { authenticateBearer, unauthorizedResponse } from '#/lib/api-auth';
import { errorJson, json } from '#/lib/api-response';
import { toApiEmail } from '#/lib/serializers';
import { oauthErrorResponse, refreshTokens } from '#/server/oauth';

/** POST /api/v1/emails/:emailId/refresh -> refresh tokens and persist them; returns the updated email. */
export const Route = createFileRoute('/api/v1/emails/$emailId/refresh')({
    server: {
        handlers: {
            POST: async ({ request, params }) => {
                if (!(await authenticateBearer(request))) return unauthorizedResponse();

                const emailId = Number(params.emailId);
                if (!Number.isInteger(emailId) || emailId <= 0) return errorJson(400, 'Bad Request', 'Invalid email id.');

                try {
                    return json({ data: toApiEmail(await refreshTokens(emailId)) });
                } catch (err) {
                    return oauthErrorResponse(err);
                }
            }
        }
    }
});
