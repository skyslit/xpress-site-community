import { createHash, randomBytes } from 'crypto'
import moment from 'moment'
import { ObjectId } from 'mongodb'
import { xpressSecurity } from '@skyslit/xpress-defense'
import { getDb } from '../../db'
import getBaseDomain from '../../lib/get-base-domain'
import {
  buildSiteRoles,
  capabilityRolesFrom,
  primaryJobRole,
  type SiteCapabilityRole,
} from '../../lib/site-capability-roles'
import { sendTemplatedEmail } from '../../lib/send-templated-email'
import {
  TEAM_INVITE_PLAN_IDS,
  canUpgradeTeamUserLimit,
  teamUserLimitForPlan,
  teamUserLimitMessage,
} from '../../config/plan-team'
import { getLitePlusMonthlyLabel } from '../payments/billing-currency'
import { resolveSitePlanId } from '../site-media-quota'
import { serviceError } from '../store-coupons/schemas'
import { SiteTeamError, type SiteRole } from './schemas'

const SITE_INVITATIONS_COLLECTION = 'site_invitations'
const INVITE_EXPIRY_DAYS = 7

type InviteStatus = 'pending' | 'accepted' | 'canceled' | 'expired'

type SiteInvitationDoc = {
  _id: ObjectId
  siteId: string
  email: string
  role: SiteRole
  capabilities: SiteCapabilityRole[]
  status: InviteStatus
  tokenHash: string
  invitedByUserId: string
  createdAt: Date
  updatedAt: Date
  expiresAt: Date
  acceptedAt?: Date
  acceptedByUserId?: string
}

type SiteMember = {
  userId: string
  email: string | null
  roles: string[]
}

export type TeamRow = {
  id: string
  kind: 'member' | 'invitation'
  email: string | null
  name: string | null
  role: SiteRole
  capabilities: SiteCapabilityRole[]
  status: 'active' | 'invited' | 'expired'
  userId: string | null
  invitationId: string | null
  createdAt: string | null
  expiresAt: string | null
}

export type InvitePreview = {
  invitationId: string
  siteId: string
  siteName: string
  siteSlug: string | null
  email: string
  role: SiteRole
  capabilities: SiteCapabilityRole[]
  expiresAt: string
}

function normalizeEmail(email: string): string {
  return xpressSecurity.utils.normalizeEmail(email.trim()).email
}

function hashInviteToken(rawToken: string): string {
  return createHash('sha256').update(rawToken).digest('hex')
}

function createInviteToken(): { rawToken: string; tokenHash: string } {
  const rawToken = randomBytes(32).toString('base64url')
  return { rawToken, tokenHash: hashInviteToken(rawToken) }
}

function getWebAppOrigin(): string {
  if (process.env.NODE_ENV !== 'production') return 'http://localhost:5173'
  return `https://web.${getBaseDomain()}`
}

function roleLabel(role: SiteRole): string {
  if (role === 'owner') return 'Owner'
  if (role === 'manager') return 'Manager'
  return 'Custom'
}

function displayName(user: {
  firstName?: string | null
  lastName?: string | null
} | null): string | null {
  if (!user) return null
  const name = `${user.firstName ?? ''} ${user.lastName ?? ''}`.trim()
  return name || null
}

async function replaceSiteRoles(siteId: string, userId: string, nextRoles: string[]) {
  const members = await xpressSecurity.acl.getSiteUsers(siteId)
  const existing = members.find((member) => member.userId === userId)
  if (existing?.roles?.length) {
    await xpressSecurity.acl.dettachSiteRoles(siteId, userId, existing.roles)
  }
  await xpressSecurity.acl.attachSiteRoles(siteId, userId, nextRoles)
}

async function getSiteSummary(siteId: string) {
  const site = await getDb()
    .collection('sites')
    .findOne(
      { _id: ObjectId.createFromHexString(siteId) },
      { projection: { title: 1, companyName: 1, slug: 1 } },
    )

  if (!site) {
    throw new SiteTeamError('Site not found', 404)
  }

  return {
    siteId,
    siteName:
      (typeof site.companyName === 'string' && site.companyName.trim()) ||
      (typeof site.title === 'string' && site.title.trim()) ||
      'Your store',
    siteSlug: typeof site.slug === 'string' ? site.slug : null,
  }
}

/** Members for the site. Owner-only is enforced by route middleware. */
async function loadMembers(siteId: string): Promise<SiteMember[]> {
  return (await xpressSecurity.acl.getSiteUsers(siteId)) as SiteMember[]
}

function ensureNotLastOwner(
  members: SiteMember[],
  currentRoles: string[],
  nextRole: SiteRole | null,
) {
  if (!currentRoles.includes('owner') || nextRole === 'owner') return
  const owners = members.filter((member) => member.roles.includes('owner')).length
  if (owners <= 1) {
    throw new SiteTeamError(
      'You cannot remove or demote the last owner of this site',
      400,
    )
  }
}

async function markExpiredIfNeeded(invite: SiteInvitationDoc): Promise<SiteInvitationDoc> {
  if (invite.status !== 'pending' || invite.expiresAt.getTime() > Date.now()) {
    return invite
  }

  await getDb()
    .collection(SITE_INVITATIONS_COLLECTION)
    .updateOne(
      { _id: invite._id, status: 'pending' },
      { $set: { status: 'expired', updatedAt: new Date() } },
    )

  return { ...invite, status: 'expired', updatedAt: new Date() }
}

async function sendInviteEmail(params: {
  toEmail: string
  siteId: string
  siteName: string
  role: SiteRole
  rawToken: string
  expiresAt: Date
}) {
  const acceptUrl = `${getWebAppOrigin()}/invite/${params.rawToken}`
  if (process.env.NODE_ENV !== 'production') {
    console.log('[site-team] invite link', {
      email: params.toEmail,
      siteId: params.siteId,
      role: params.role,
      acceptUrl,
      expiresAt: params.expiresAt.toISOString(),
    })
  }

  const userName = params.toEmail.split('@')[0] || 'there'
  await sendTemplatedEmail(
    'site-invite',
    {
      userName: userName.charAt(0).toUpperCase() + userName.slice(1).toLowerCase(),
      companyName: params.siteName,
      roleLabel: roleLabel(params.role),
      acceptUrl,
      expiresLabel: moment(params.expiresAt).format('D MMM YYYY'),
    },
    params.toEmail,
    `You're invited to join ${params.siteName} on Xpress`,
    undefined,
    undefined,
    false,
    params.siteId,
  )
}

async function issueInviteTokenAndEmail(invite: SiteInvitationDoc) {
  const { rawToken, tokenHash } = createInviteToken()
  const now = new Date()
  const expiresAt = moment(now).add(INVITE_EXPIRY_DAYS, 'days').toDate()

  await getDb()
    .collection(SITE_INVITATIONS_COLLECTION)
    .updateOne(
      { _id: invite._id },
      {
        $set: {
          tokenHash,
          role: invite.role,
          capabilities: invite.capabilities,
          invitedByUserId: invite.invitedByUserId,
          status: 'pending',
          expiresAt,
          updatedAt: now,
        },
      },
    )

  const site = await getSiteSummary(invite.siteId)
  await sendInviteEmail({
    toEmail: invite.email,
    siteId: invite.siteId,
    siteName: site.siteName,
    role: invite.role,
    rawToken,
    expiresAt,
  })

  return {
    ...invite,
    tokenHash,
    status: 'pending' as const,
    expiresAt,
    updatedAt: now,
  }
}

function invitationToRow(invite: SiteInvitationDoc): TeamRow {
  return {
    id: `invitation:${String(invite._id)}`,
    kind: 'invitation',
    email: invite.email,
    name: null,
    role: invite.role,
    capabilities: invite.capabilities,
    status: invite.status === 'expired' ? 'expired' : 'invited',
    userId: null,
    invitationId: String(invite._id),
    createdAt: invite.createdAt.toISOString(),
    expiresAt: invite.expiresAt.toISOString(),
  }
}

function memberToRow(member: SiteMember & { name?: string | null }): TeamRow {
  return {
    id: `member:${member.userId}`,
    kind: 'member',
    email: member.email,
    name: member.name ?? null,
    role: primaryJobRole(member.roles),
    capabilities: capabilityRolesFrom(member.roles),
    status: 'active',
    userId: member.userId,
    invitationId: null,
    createdAt: null,
    expiresAt: null,
  }
}

async function getInvitationForSite(invitationId: string, siteId: string) {
  if (!ObjectId.isValid(invitationId)) {
    throw new SiteTeamError('Invitation not found', 404)
  }

  const invite = (await getDb()
    .collection(SITE_INVITATIONS_COLLECTION)
    .findOne({
      _id: ObjectId.createFromHexString(invitationId),
      siteId,
    })) as SiteInvitationDoc | null

  if (!invite) {
    throw new SiteTeamError('Invitation not found', 404)
  }

  return markExpiredIfNeeded(invite)
}

function assertInviteOpen(invite: SiteInvitationDoc) {
  if (invite.status === 'canceled') {
    throw new SiteTeamError('This invitation has been canceled', 410)
  }
  if (invite.status === 'accepted') {
    throw new SiteTeamError('This invitation has already been accepted', 410)
  }
  if (invite.status === 'expired') {
    throw new SiteTeamError(
      'This invitation has expired. Ask the owner to resend it',
      410,
    )
  }
}

function assertInviteAcceptable(invite: SiteInvitationDoc, actorEmail: string) {
  assertInviteOpen(invite)
  if (invite.email !== actorEmail) {
    throw new SiteTeamError(
      'Sign in with the invited email address to accept this invitation',
      403,
    )
  }
}

function resolvedCapabilities(
  role: SiteRole,
  capabilities: SiteCapabilityRole[] | undefined,
): SiteCapabilityRole[] {
  return role === 'custom' ? (capabilities ?? []) : []
}

export async function listTeam(siteId: string): Promise<TeamRow[]> {
  const members = await loadMembers(siteId)

  const memberIds = members
    .map((u) => u.userId)
    .filter((id) => ObjectId.isValid(id))
    .map((id) => ObjectId.createFromHexString(id))

  await getDb()
    .collection(SITE_INVITATIONS_COLLECTION)
    .updateMany(
      { siteId, status: 'pending', expiresAt: { $lte: new Date() } },
      { $set: { status: 'expired', updatedAt: new Date() } },
    )

  const [openInvites, userDocs] = await Promise.all([
    getDb()
      .collection(SITE_INVITATIONS_COLLECTION)
      .find({ siteId, status: { $in: ['pending', 'expired'] } })
      .sort({ createdAt: -1 })
      .toArray() as Promise<SiteInvitationDoc[]>,
    memberIds.length > 0
      ? getDb()
          .collection('users')
          .find({ _id: { $in: memberIds } })
          .project({ firstName: 1, lastName: 1, email: 1 })
          .toArray()
      : Promise.resolve([]),
  ])

  const usersById = new Map(userDocs.map((doc) => [String(doc._id), doc]))
  const memberEmails = new Set(
    members
      .map((m) => (m.email ? normalizeEmail(m.email) : null))
      .filter((email): email is string => Boolean(email)),
  )

  const memberRows = members.map((member) => {
    const userDoc = usersById.get(member.userId)
    return memberToRow({
      ...member,
      name: displayName(userDoc as { firstName?: string | null; lastName?: string | null }),
      email: member.email || (userDoc?.email ? String(userDoc.email) : null),
    })
  })

  const invitationRows = openInvites
    .filter((invite) => !memberEmails.has(invite.email))
    .map(invitationToRow)

  return [...invitationRows, ...memberRows]
}

/** Members plus live pending invites. Expired rows from listTeam do not count. */
function countSeats(rows: TeamRow[]): number {
  return rows.filter((row) => row.kind === 'member' || row.status === 'invited').length
}

function isLivePending(invite: SiteInvitationDoc): boolean {
  return invite.status === 'pending' && invite.expiresAt.getTime() > Date.now()
}

export type TeamOverview = {
  members: TeamRow[]
  seatsUsed: number
  userLimit?: number
  canUpgradeUserLimit?: boolean
  userLimitMessage?: string
}

/** Team rows plus the plan cap. userLimit is omitted for plans that cannot invite. */
export async function getTeam(siteId: string): Promise<TeamOverview> {
  const [members, plan] = await Promise.all([
    listTeam(siteId),
    resolveSitePlanId(siteId),
  ])
  const userLimit = teamUserLimitForPlan(plan)
  return {
    members,
    seatsUsed: countSeats(members),
    ...(userLimit != null
      ? {
          userLimit,
          canUpgradeUserLimit: canUpgradeTeamUserLimit(userLimit),
          userLimitMessage: teamUserLimitMessage(userLimit),
        }
      : {}),
  }
}

async function teamInvitePlanMessage(siteId: string): Promise<string> {
  const site = await getDb()
    .collection('sites')
    .findOne(
      { _id: new ObjectId(siteId) },
      { projection: { 'meta.countryCode': 1 } },
    )
  const label = getLitePlusMonthlyLabel(site?.meta?.countryCode)
  return `Adding users requires the ${label} plan or higher.`
}

/** Throws 403 unless the site plan is litePlus or higher. */
async function assertTeamInviteAllowed(siteId: string): Promise<void> {
  const plan = await resolveSitePlanId(siteId)
  if ((TEAM_INVITE_PLAN_IDS as readonly string[]).includes(plan)) return

  throw serviceError(await teamInvitePlanMessage(siteId), 403)
}

/** Throws 403 when a new seat would pass the plan cap. No limit means the plan gate already applies. */
async function assertTeamSeatAvailable(siteId: string): Promise<void> {
  const team = await getTeam(siteId)
  if (team.userLimit == null || team.seatsUsed < team.userLimit) return

  throw serviceError(teamUserLimitMessage(team.userLimit), 403)
}

export async function createInvitation(input: {
  siteId: string
  email: string
  role: SiteRole
  capabilities?: SiteCapabilityRole[]
  invitedByUserId: string
}): Promise<TeamRow> {
  await assertTeamInviteAllowed(input.siteId)

  const email = normalizeEmail(input.email)
  const members = await loadMembers(input.siteId)

  if (members.some((member) => member.email && normalizeEmail(member.email) === email)) {
    throw new SiteTeamError('This email already has access to the site', 409)
  }

  const capabilities = resolvedCapabilities(input.role, input.capabilities)

  const existing = (await getDb()
    .collection(SITE_INVITATIONS_COLLECTION)
    .findOne({
      siteId: input.siteId,
      email,
      status: { $in: ['pending', 'expired'] },
    })) as SiteInvitationDoc | null

  if (existing && isLivePending(existing)) {
    return invitationToRow(
      await issueInviteTokenAndEmail({
        ...existing,
        role: input.role,
        capabilities,
        invitedByUserId: input.invitedByUserId,
      }),
    )
  }

  await assertTeamSeatAvailable(input.siteId)

  if (existing) {
    return invitationToRow(
      await issueInviteTokenAndEmail({
        ...existing,
        role: input.role,
        capabilities,
        invitedByUserId: input.invitedByUserId,
      }),
    )
  }

  const now = new Date()
  const { rawToken, tokenHash } = createInviteToken()
  const expiresAt = moment(now).add(INVITE_EXPIRY_DAYS, 'days').toDate()
  const result = await getDb().collection(SITE_INVITATIONS_COLLECTION).insertOne({
    siteId: input.siteId,
    email,
    role: input.role,
    capabilities,
    status: 'pending',
    tokenHash,
    invitedByUserId: input.invitedByUserId,
    createdAt: now,
    updatedAt: now,
    expiresAt,
  })

  const site = await getSiteSummary(input.siteId)
  await sendInviteEmail({
    toEmail: email,
    siteId: input.siteId,
    siteName: site.siteName,
    role: input.role,
    rawToken,
    expiresAt,
  })

  return invitationToRow({
    _id: result.insertedId,
    siteId: input.siteId,
    email,
    role: input.role,
    capabilities,
    status: 'pending',
    tokenHash,
    invitedByUserId: input.invitedByUserId,
    createdAt: now,
    updatedAt: now,
    expiresAt,
  })
}

export async function updateInvitationRole(input: {
  invitationId: string
  siteId: string
  role: SiteRole
  capabilities?: SiteCapabilityRole[]
}): Promise<TeamRow> {
  const invite = await getInvitationForSite(input.invitationId, input.siteId)
  const capabilities = resolvedCapabilities(input.role, input.capabilities)

  const updated = (await getDb()
    .collection(SITE_INVITATIONS_COLLECTION)
    .findOneAndUpdate(
      { _id: invite._id, status: 'pending' },
      {
        $set: {
          role: input.role,
          capabilities,
          updatedAt: new Date(),
        },
      },
      { returnDocument: 'after' },
    )) as SiteInvitationDoc | null

  if (!updated) {
    throw new SiteTeamError('Only pending invitations can be updated', 400)
  }

  return invitationToRow(updated)
}

export async function resendInvitation(input: {
  invitationId: string
  siteId: string
}): Promise<TeamRow> {
  const invite = await getInvitationForSite(input.invitationId, input.siteId)
  if (invite.status !== 'pending' && invite.status !== 'expired') {
    throw new SiteTeamError('Only pending or expired invitations can be resent', 400)
  }

  if (!isLivePending(invite)) {
    await assertTeamInviteAllowed(input.siteId)
    await assertTeamSeatAvailable(input.siteId)
  }

  return invitationToRow(await issueInviteTokenAndEmail(invite))
}

export async function cancelInvitation(input: {
  invitationId: string
  siteId: string
}): Promise<void> {
  const invite = await getInvitationForSite(input.invitationId, input.siteId)
  if (invite.status !== 'pending' && invite.status !== 'expired') {
    throw new SiteTeamError('Only pending or expired invitations can be canceled', 400)
  }

  await getDb()
    .collection(SITE_INVITATIONS_COLLECTION)
    .updateOne(
      { _id: invite._id },
      { $set: { status: 'canceled', updatedAt: new Date() } },
    )
}

export async function updateMemberRole(input: {
  siteId: string
  userId: string
  role: SiteRole
  capabilities?: SiteCapabilityRole[]
}): Promise<TeamRow> {
  const members = await loadMembers(input.siteId)
  const member = members.find((entry) => entry.userId === input.userId)
  if (!member) {
    throw new SiteTeamError('Member not found', 404)
  }

  ensureNotLastOwner(members, member.roles, input.role)

  const nextRoles = buildSiteRoles(
    input.role,
    resolvedCapabilities(input.role, input.capabilities),
  )
  await replaceSiteRoles(input.siteId, input.userId, nextRoles)

  const userDoc = await getDb()
    .collection('users')
    .findOne(
      { _id: ObjectId.createFromHexString(input.userId) },
      { projection: { firstName: 1, lastName: 1, email: 1 } },
    )

  return memberToRow({
    userId: input.userId,
    email: member.email || (userDoc?.email ? String(userDoc.email) : null),
    roles: nextRoles,
    name: displayName(
      userDoc as { firstName?: string | null; lastName?: string | null } | null,
    ),
  })
}

export async function removeMember(input: {
  siteId: string
  userId: string
}): Promise<void> {
  const members = await loadMembers(input.siteId)
  const member = members.find((entry) => entry.userId === input.userId)
  if (!member) {
    throw new SiteTeamError('Member not found', 404)
  }

  ensureNotLastOwner(members, member.roles, null)

  await xpressSecurity.acl.dettachSiteRoles(input.siteId, input.userId, member.roles)
}

async function loadInviteByRawToken(rawToken: string): Promise<SiteInvitationDoc> {
  const invite = (await getDb()
    .collection(SITE_INVITATIONS_COLLECTION)
    .findOne({ tokenHash: hashInviteToken(rawToken) })) as SiteInvitationDoc | null

  if (!invite) {
    throw new SiteTeamError(
      'This invitation link is invalid or no longer available',
      404,
    )
  }

  return markExpiredIfNeeded(invite)
}

export async function previewInvitationByToken(input: {
  token: string
}): Promise<InvitePreview> {
  const invite = await loadInviteByRawToken(input.token)
  const site = await getSiteSummary(invite.siteId)
  assertInviteOpen(invite)

  return {
    invitationId: String(invite._id),
    siteId: invite.siteId,
    siteName: site.siteName,
    siteSlug: site.siteSlug,
    email: invite.email,
    role: invite.role,
    capabilities: invite.capabilities,
    expiresAt: invite.expiresAt.toISOString(),
  }
}

export async function acceptInvitation(input: {
  token: string
  actorUserId: string
  actorEmail: string
}): Promise<{
  siteId: string
  siteSlug: string | null
  role: SiteRole
  capabilities: SiteCapabilityRole[]
}> {
  const invite = await loadInviteByRawToken(input.token)
  const site = await getSiteSummary(invite.siteId)
  assertInviteAcceptable(invite, normalizeEmail(input.actorEmail))

  const capabilities = invite.capabilities
  const nextRoles = buildSiteRoles(invite.role, capabilities)
  await replaceSiteRoles(invite.siteId, input.actorUserId, nextRoles)

  const now = new Date()
  await getDb()
    .collection(SITE_INVITATIONS_COLLECTION)
    .updateOne(
      { _id: invite._id, status: 'pending' },
      {
        $set: {
          status: 'accepted',
          acceptedAt: now,
          acceptedByUserId: input.actorUserId,
          updatedAt: now,
        },
      },
    )

  return {
    siteId: invite.siteId,
    siteSlug: site.siteSlug,
    role: invite.role,
    capabilities,
  }
}
