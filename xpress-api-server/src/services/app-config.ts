import { getDb } from '../db';

export async function getAppConfig() {
    return getDb().collection('app-configs').findOne({});
}

export async function isSiteTrialModeEnabled(): Promise<boolean> {
    const config = await getAppConfig();
    return config?.enableSiteTrialMode === true;
}
