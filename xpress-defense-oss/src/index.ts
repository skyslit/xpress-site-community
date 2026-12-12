import { initiateIdentityVerification, verifyIdentity, TEST_USER_IDS } from "./identity";
import { verifyTurnstileResponse } from "./bot-prevention";
import { sendEmail, renderTemplate, renderTemplateFile } from "./communication";
import { 
    createUserIfNotExists,
    createUserSession, 
    reissueTokens,
    validateAccessToken, 
    validateRefreshToken, 
    invalidateAccessToken, 
    invalidateRefreshToken,
    revokeSessionByToken,
    issueShortLivedToken,
    createMetadataToken,
    validateMetadataToken
} from './session';
import { normalizeEmail } from './utils';
import { getRedisClient } from './redis';
import { getSiteAccesses, getSiteUsers, attachSiteRoles, dettachSiteRoles, checkAccess, expressAuthMiddleware, verifyInternalSecretKey, getInternalSecretKey } from './access-control';
export { type AccessControlRule } from './access-control';
import { API_KEY_PREFIX, API_KEY_HEADER, API_KEY_COLLECTION, hashApiKey, validateApiKey, extractApiKey } from './api-keys';
export { type ApiKeyPayload } from './api-keys';
import { applyRateLimitHeaders, getApiRateLimits } from './rate-limit';
export { type RateLimitInfo } from './rate-limit';
import { processSubscription, TRIAL_DAYS, GRACE_PERIOD_DAYS, DEFAULT_PLAN, getNow, SIMUlATION_ACTIVE_TIME_IN_MINUTES, isSimulationEnabled, getSubscriptionStateBySiteId, listActiveSites } from './subscriptions';
import { sendNotification } from './notifications';
import { sendPushNotification } from './expo';
import { convertToInr, getGstRate, calculateTaxFromInclusivePrice } from './domain-pricing';
import { Queue, getQueueByName, getAllQueues, QueueItem, createJob, pushToQueue, closeRabbitMQConnection } from './queue';
import { xpressLogs } from './logs';
import { listActiveComboOffersForProduct } from './offers';

export const xpressSecurity = {
    identity: {
        initiateIdentityVerification,
        verifyIdentity,
        TEST_USER_IDS
    },
    botPrevention: {
        verifyTurnstileResponse
    },
    communication: {
        sendEmail,
        renderTemplate,
        renderTemplateFile
    },
    userSession: {
        createUserIfNotExists,
        createUserSession,
        reissueTokens,
        validateAccessToken,
        validateRefreshToken,
        invalidateAccessToken,
        invalidateRefreshToken,
        revokeSessionByToken,
        issueShortLivedToken,
        createMetadataToken,
        validateMetadataToken
    },
    utils: {
        normalizeEmail
    },
    acl: {
        getSiteAccesses,
        getSiteUsers,
        attachSiteRoles,
        dettachSiteRoles,
        checkAccess,
        expressAuthMiddleware,
        verifyInternalSecretKey,
        getInternalSecretKey
    },
    apiKeys: {
        API_KEY_PREFIX,
        API_KEY_HEADER,
        API_KEY_COLLECTION,
        hashApiKey,
        validateApiKey,
        extractApiKey,
        applyRateLimitHeaders,
        getApiRateLimits
    },
    getRedisClient,
    subscriptions: {
        getSubscriptionStateBySiteId,
        listActiveSites,
        processSubscription,
        TRIAL_DAYS,
        GRACE_PERIOD_DAYS,
        DEFAULT_PLAN
    },
    simulations: {
        getNow,
        SIMUlATION_ACTIVE_TIME_IN_MINUTES,
        isSimulationEnabled
    }
}

export const xpressQueue = {
    getQueueByName,
    getAllQueues,
    QueueItem,
    Queue,
    createJob,
    pushToQueue,
    closeRabbitMQConnection
}

export const xpressUtils = {
    sendNotification,
    sendPushNotification
}

export const xpressDomains = {
    convertToInr,
    getGstRate,
    calculateTaxFromInclusivePrice,
}

export const xpressOffers = {
    listActiveComboOffersForProduct,
}

export { xpressLogs };