import { getDb } from '../../db'
import { InstagramError, instagramAccountFilter } from './account-filter'

/**
 * Instagram Login: `graph.instagram.com` media insights plus core media fields.
 * Feed/reels: `period=lifetime`. Stories: `period=day` for batch metrics.
 * Story replies: best of `replies` insight (`lifetime`), `/comments` tree (nested `replies`), and media `comments_count`.
 */

const IG_API = "https://graph.instagram.com/v24.0";

type InsightRow = {
    name?: string;
    values?: { value?: unknown }[];
    total_value?: { value?: unknown };
};

function coerceNumber(v: unknown): number | null {
    if (typeof v === "number" && Number.isFinite(v)) return v;
    if (typeof v === "string" && v.trim() !== "") {
        const n = Number(v);
        return Number.isFinite(n) ? n : null;
    }
    return null;
}

function extractInsightRowValue(row: InsightRow): number | null {
    const r = row as Record<string, unknown>;
    const tv = r.total_value;
    if (tv && typeof tv === "object") {
        const tvo = tv as Record<string, unknown>;
        const direct = coerceNumber(tvo.value);
        if (direct != null) return direct;
    }
    const vals = r.values;
    if (Array.isArray(vals)) {
        let slotSum = 0;
        let anySlot = false;
        for (const slot of vals) {
            if (slot && typeof slot === "object") {
                const n = coerceNumber((slot as { value?: unknown }).value);
                if (n != null) {
                    slotSum += n;
                    anySlot = true;
                }
            }
        }
        if (anySlot) return slotSum;
    }
    return coerceNumber(r.value);
}

function pickMetric(rows: InsightRow[] | undefined, name: string): number | null {
    const needle = name.toLowerCase();
    for (const row of rows ?? []) {
        if ((row.name ?? "").toLowerCase() !== needle) continue;
        const v = extractInsightRowValue(row);
        if (v != null) return v;
    }
    return null;
}

type InsightResponse = { data?: InsightRow[]; error?: { message?: string; type?: string } };

type CommentWithNestedReplies = {
    id?: string;
    replies?: { data?: CommentWithNestedReplies[]; paging?: { next?: string } };
};

type CommentsPageResponse = {
    data?: CommentWithNestedReplies[];
    paging?: { next?: string };
    error?: { message?: string };
};

async function fetchInsightRowsFromUrl(url: string): Promise<InsightRow[]> {
    const res = await fetch(url);
    const j = (await res.json()) as InsightResponse;
    if (!res.ok || j.error || !Array.isArray(j.data)) return [];
    return j.data;
}

function fetchInsightRows(
    insightsUrl: (m: string) => string,
    metric: string
): Promise<InsightRow[]> {
    return fetchInsightRowsFromUrl(insightsUrl(metric));
}

/**
 * Story replies are IG Comments on the media. Graph returns only top-level comments unless
 * `replies` is expanded — nested replies must be counted or the total stays 0 when Meta nests them.
 * Requires `instagram_business_manage_comments` (Instagram OAuth scope).
 */
async function fetchStoryRepliesCountViaCommentsEdge(
    token: string,
    mediaId: string
): Promise<number | null> {
    let total = 0;
    let nextUrl: string | null =
        `${IG_API}/${encodeURIComponent(mediaId)}/comments?fields=id,replies{id}&limit=50&access_token=${encodeURIComponent(token)}`;
    let pages = 0;
    while (nextUrl != null && pages < 25) {
        pages++;
        const res = await fetch(nextUrl);
        const j = (await res.json()) as CommentsPageResponse;
        if (!res.ok || j.error) return null;
        if (!Array.isArray(j.data)) return null;
        for (const c of j.data) {
            total += 1;
            const nested = c.replies?.data ?? [];
            total += nested.length;
        }
        if (j.data.length < 50) break;
        nextUrl = j.paging?.next ?? null;
    }
    return total;
}

function isStoryProductType(productType: string): boolean {
    const t = productType.toUpperCase();
    return t === "STORY" || t === "STORIES";
}

function isReelProductType(productType: string): boolean {
    const t = productType.toUpperCase();
    return t === "REEL" || t === "REELS";
}

function reachMetricsList(): string[] {
    return ["views", "reach", "impressions"];
}

function engagementMetricsList(productType: string): string[] {
    if (isStoryProductType(productType)) {
        // `replies` insight is requested separately (`lifetime`); see GET handler.
        return ["shares", "total_interactions"];
    }
    const base = ["likes", "comments", "saved", "shares"];
    return base;
}

function resolveProductType(
    fromApi: string | undefined,
    postTypeHint: string | null
): string {
    const apiType = (fromApi || "").trim().toUpperCase();
    if (isStoryProductType(apiType)) return "STORY";
    if (isReelProductType(apiType)) return "REELS";
    if (apiType === "FEED") return "FEED";
    if (apiType !== "") {
        return apiType;
    }
    const h = (postTypeHint || "").toLowerCase();
    if (h === "story") return "STORY";
    if (h === "reel") return "REELS";
    return "FEED";
}

type MediaMerged = {
    error?: { message?: string };
    like_count?: number;
    comments_count?: number;
    media_product_type?: string;
    media_type?: string;
    permalink?: string;
    media_url?: string;
    thumbnail_url?: string;
    caption?: string;
    timestamp?: string;
};

async function fetchMediaCore(token: string, mediaId: string): Promise<MediaMerged> {
    const enc = encodeURIComponent(mediaId);
    const tok = encodeURIComponent(token);
    const coreUrl = `${IG_API}/${enc}?fields=like_count,comments_count,media_product_type,media_type,permalink,media_url,thumbnail_url,caption,timestamp&access_token=${tok}`;
    const res = await fetch(coreUrl);
    const j = (await res.json()) as MediaMerged;
    if (!res.ok) {
        return { error: { message: (j as { error?: { message?: string } }).error?.message || "Media fetch failed" } };
    }
    return j;
}

export async function fetchInstagramMediaInsights(opts: {
  siteId: string
  profileId: string
  mediaId: string
  postTypeHint?: string | null
}) {
  const { siteId, profileId, mediaId, postTypeHint = null } = opts

  const socialAccount = await getDb()
    .collection('connected-accounts')
    .findOne(instagramAccountFilter(siteId, profileId))

  if (!socialAccount?.data?.longLivedToken?.access_token) {
    throw new InstagramError('Social account not found', 404)
  }

  const token = socialAccount.data.longLivedToken.access_token as string
  const mediaJson = await fetchMediaCore(token, mediaId)

  if (mediaJson.error) {
    throw new InstagramError(mediaJson.error.message || 'Media fetch failed', 502)
  }

  if (mediaJson.media_type === 'CAROUSEL_ALBUM') {
    return {
      views: null,
      reach: null,
      impressions: null,
      likes: coerceNumber(mediaJson.like_count),
      comments: coerceNumber(mediaJson.comments_count),
      saves: null,
      shares: null,
      totalInteractions: null,
      permalink: mediaJson.permalink ?? null,
      mediaUrl: mediaJson.media_url ?? null,
      thumbnailUrl: mediaJson.thumbnail_url ?? null,
      caption: mediaJson.caption ?? null,
      timestamp: mediaJson.timestamp ?? null,
      mediaType: mediaJson.media_type ?? null,
      note: 'album_insights_unavailable',
    }
  }

  const productType = resolveProductType(mediaJson.media_product_type, postTypeHint)
  const isStory = isStoryProductType(productType)
  const insightPeriod = isStory ? 'day' : 'lifetime'
  const insightsUrl = (m: string) =>
    `${IG_API}/${encodeURIComponent(mediaId)}/insights?metric=${encodeURIComponent(m)}&period=${insightPeriod}&access_token=${encodeURIComponent(token)}`
  const metricList = [...reachMetricsList(), ...engagementMetricsList(productType)]
  const storyReplyInsightUrl = `${IG_API}/${encodeURIComponent(mediaId)}/insights?metric=replies&period=lifetime&access_token=${encodeURIComponent(token)}`

  const [insightResults, storyReplyRows, storyRepliesViaComments] = await Promise.all([
    Promise.all(metricList.map((metric) => fetchInsightRows(insightsUrl, metric))),
    isStory ? fetchInsightRowsFromUrl(storyReplyInsightUrl) : Promise.resolve([] as InsightRow[]),
    isStory ? fetchStoryRepliesCountViaCommentsEdge(token, mediaId) : Promise.resolve(null),
  ])

  const rows: InsightRow[] = insightResults.flat()
  const views = pickMetric(rows, 'views')
  let reach = pickMetric(rows, 'reach')
  let impressions = pickMetric(rows, 'impressions')
  let likes = pickMetric(rows, 'likes')
  let comments: number | null = isStory ? null : pickMetric(rows, 'comments')
  let shares: number | null = null
  let totalInteractions: number | null = null

  if (isStory) {
    const repliesInsight = pickMetric(storyReplyRows, 'replies')
    const repliesFromMedia = coerceNumber(mediaJson.comments_count)
    const candidates = [storyRepliesViaComments, repliesInsight, repliesFromMedia].filter(
      (n): n is number => n != null && !Number.isNaN(n),
    )
    comments = candidates.length > 0 ? Math.max(...candidates) : null
    shares = pickMetric(rows, 'shares')
    totalInteractions = pickMetric(rows, 'total_interactions')
    if (views != null && (reach == null || reach === 0)) reach = views
  } else {
    shares = pickMetric(rows, 'shares')
  }

  let saves = pickMetric(rows, 'saved')
  if (
    impressions === 0 &&
    typeof reach === 'number' &&
    reach > 0 &&
    typeof views === 'number' &&
    views > 0
  ) {
    impressions = null
  }
  if (likes == null && !isStory) {
    const lc = coerceNumber(mediaJson.like_count)
    if (lc != null) likes = lc
  }
  if (comments == null && !isStory) {
    const cc = coerceNumber(mediaJson.comments_count)
    if (cc != null) comments = cc
  }

  return {
    views,
    reach,
    impressions,
    likes,
    comments,
    saves,
    shares,
    totalInteractions,
    permalink: mediaJson.permalink ?? null,
    mediaUrl: mediaJson.media_url ?? null,
    thumbnailUrl: mediaJson.thumbnail_url ?? null,
    caption: mediaJson.caption ?? null,
    timestamp: mediaJson.timestamp ?? null,
    mediaType: mediaJson.media_type ?? null,
  }
}
