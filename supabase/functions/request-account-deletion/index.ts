import { handleCors, errorResponse, jsonResponse } from '../_shared/cors.ts'
import { getAuthenticatedUser, getSupabaseAdmin } from '../_shared/supabase-admin.ts'
import { mergeDeletionEvaluation } from '../_shared/accountDeletionStripeDisputes.js'
import { checkAccountStripeDisputes } from '../_shared/checkAccountStripeDisputes.ts'
import { createClient, type User } from 'npm:@supabase/supabase-js@2'

const AUTH_BAN_DURATION = '876000h'
const CONFIRMATION_TEXT = 'DELETE'
const LISTING_IMAGES_BUCKET = 'listing-images'
const enabled = Deno.env.get('ACCOUNT_DELETION_ENABLED') === 'true'

type Body = {
  targetUserId?: string
  adminReason?: string
  password?: string
  confirmationText?: string
  evaluateOnly?: boolean
}

function hasPasswordIdentity(user: User): boolean {
  const identities = user.identities ?? []
  if (identities.some((identity) => identity.provider === 'email')) return true

  const providers = user.app_metadata?.providers
  if (Array.isArray(providers) && providers.includes('email')) return true

  return false
}

async function deleteStoragePaths(bucket: string, paths: string[]) {
  if (!paths.length) {
    return { attempted: 0, error: null as string | null }
  }

  const admin = getSupabaseAdmin()
  for (let i = 0; i < paths.length; i += 100) {
    const { error } = await admin.storage.from(bucket).remove(paths.slice(i, i + 100))
    if (error) return { attempted: i, error: error.message }
  }
  return { attempted: paths.length, error: null }
}

async function deleteProfileImages(userId: string) {
  const admin = getSupabaseAdmin()
  const paths: string[] = []
  for (let offset = 0; ; offset += 100) {
    const { data: files, error } = await admin.storage.from('profile-images').list(userId, {
      offset, limit: 100, sortBy: { column: 'name', order: 'asc' },
    })
    if (error || !files) return { attempted: 0, error: 'Avatar list unavailable' }
    for (const file of files) {
      if (!file.id || !file.name || file.name.includes('/')) return { attempted: 0, error: 'Unexpected avatar path' }
      paths.push(`${userId}/${file.name}`)
    }
    if (files.length < 100) break
  }
  return deleteStoragePaths('profile-images', paths)
}

async function cleanupAccountMedia(userId: string, enquiryPaths: string[], googleLinked: boolean) {
  const admin = getSupabaseAdmin()
  const { data, error } = await admin.rpc('list_account_media_cleanup_targets', {
    p_user_id: userId,
  })

  if (error) {
    console.error('list_account_media_cleanup_targets failed', error.message)
    return {
      enquiryImages: { attempted: 0, error: error.message },
      listingImagePaths: [],
      listingImages: { attempted: 0, error: error.message },
      profileImages: await deleteProfileImages(userId),
    }
  }

  if (!Array.isArray(data?.listingImagePaths)) throw new Error('Media targets unavailable')
  const listingImagePaths = data.listingImagePaths.filter((path: unknown) =>
    typeof path === 'string' && path.startsWith(userId + '/') &&
    path.split('/').length === 3 && !path.split('/').some(part => !part || part === '.' || part === '..') &&
    !/[\\%?#]/.test(path))
  const listingImages = await deleteStoragePaths(LISTING_IMAGES_BUCKET, listingImagePaths)
  if (listingImagePaths.length !== data.listingImagePaths.length) listingImages.error = 'Review unmatched storage paths'
  const profileImages = await deleteProfileImages(userId)

  if (!Array.isArray(enquiryPaths) || enquiryPaths.some(path =>
    typeof path !== 'string' || path.split('/')[1] !== userId ||
    !/^[\da-f-]{36}\/[\da-f-]{36}\/[\w-]+\.(jpg|jpeg|png|webp)$/.test(path))) {
    throw new Error('Check enquiry storage targets')
  }
  const enquiryImages = await deleteStoragePaths('message-attachments', enquiryPaths)
  const cleanup = {
    googleLinked,
    enquiryImages,
    enquiryPaths: enquiryImages.error ? enquiryPaths : [],
    pending: Boolean(enquiryImages.error || listingImages.error || profileImages.error),
    listingImagePaths,
    listingImages,
    profileImages,
    retainOrderAndReportedAttachments: true,
    retainOrderEvidence: true,
    retainSoldListingImages: true,
  }

  const { error: recordError } = await admin.rpc('record_account_media_cleanup', {
    p_user_id: userId,
    p_cleanup: cleanup,
  })
  if (recordError) {
    throw recordError
  }

  return cleanup
}

async function evaluateDeletionWithStripe(userId: string) {
  const admin = getSupabaseAdmin()
  const { data: sqlEvaluation, error: evaluationError } = await admin.rpc(
    'evaluate_account_closure',
    { p_user_id: userId },
  )

  if (evaluationError) {
    return {
      evaluation: null,
      error: evaluationError.message || 'Could not check whether this account can be deleted.',
    }
  }

  const stripeCheck = await checkAccountStripeDisputes(admin, userId)
  if (!stripeCheck.ok) {
    console.error('account deletion stripe dispute check failed', stripeCheck.error)
  }

  return {
    evaluation: mergeDeletionEvaluation(sqlEvaluation, stripeCheck),
    error: null,
  }
}

function blockedDeletionResponse(evaluation: Record<string, unknown> | null) {
  const blockers = Array.isArray(evaluation?.blockers) ? evaluation.blockers : []
  const firstMessage = blockers[0]?.message
  return jsonResponse(
    {
      error:
        firstMessage ||
        'This account cannot be deleted yet. Finish open orders, disputes, refunds or payouts first, or contact Equipd support.',
      evaluation,
    },
    409,
  )
}

// Only retry idempotent operations after the closure transaction committed.
// Never repeat credential verification or the closure transaction itself.
async function finishStep<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run()
  } catch {
    await new Promise(resolve => setTimeout(resolve, 250))
    return await run()
  }
}

async function lockAuthAccount(user: User, jwt: string | null) {
  const admin = getSupabaseAdmin()
  const deletedEmail = `deleted+${user.id.replace(/-/g, '')}@users.invalid`

  // Admin closures have no target bearer. GoTrue revokes the target sessions on ban.
  const revokeError = !jwt ? null : await finishStep(async () => {
    const { error } = await admin.auth.admin.signOut(jwt, 'global')
    if (error) throw error
  }).catch(() => new Error('Session revocation needs review'))

  // Always attempt the ban, even when logout was unavailable.
  await finishStep(async () => {
    const { error } = await admin.auth.admin.updateUserById(user.id, {
      email: deletedEmail,
      password: crypto.randomUUID() + 'aA1!',
      email_confirm: true,
      ban_duration: AUTH_BAN_DURATION,
      user_metadata: {
        ...Object.fromEntries(Object.keys(user.user_metadata ?? {}).map(key => [key, null])),
        display_name: 'Deleted account',
        username: null,
        account_deleted: true,
      },
    })
    if (error) throw error
  })
  if (revokeError) throw revokeError
}

Deno.serve(async (req) => {
  const cors = handleCors(req)
  if (cors) return cors

  if (!enabled) {
    return errorResponse('Account deletion is not available.', 410)
  }

  if (req.method !== 'POST') {
    return errorResponse('Method not allowed', 405)
  }

  const user = await getAuthenticatedUser(req)
  if (!user?.id || !user.email) {
    return errorResponse('Authentication required', 401)
  }

  if (typeof user.app_metadata?.impersonated_by === 'string' && user.app_metadata.impersonated_by) {
    return errorResponse('Unavailable while logged in as another user.', 403)
  }

  // getAuthenticatedUser validated this same bearer token. The impersonation
  // hook sets a session claim, not necessarily a persisted user attribute.
  const jwt = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '') ?? ''
  let sessionId: string | undefined
  try {
    const payload = jwt.split('.')[1].replaceAll('-', '+').replaceAll('_', '/')
    const claims = JSON.parse(atob(payload))
    sessionId = claims.session_id
    if (claims.sub !== user.id || claims.app_metadata?.impersonated_by) {
      return errorResponse('Account closure is unavailable for this session.', 403)
    }
  } catch {
    return errorResponse('Authentication required', 401)
  }

  let body: Body
  try {
    body = await req.json()
    if (!body || typeof body !== 'object' || Array.isArray(body)) return errorResponse('Invalid request', 400)
  } catch {
    return errorResponse('Invalid JSON body', 400)
  }

  const password = typeof body.password === 'string' ? body.password : ''
  const confirmationText =
    typeof body.confirmationText === 'string' ? body.confirmationText.trim() : ''
  const evaluateOnly = body.evaluateOnly === true

  const admin = getSupabaseAdmin()
  const actingOnUser = 'targetUserId' in body
  const targetId = actingOnUser ? body.targetUserId : user.id
  const adminReason = body.adminReason
  if (actingOnUser) {
    if (Deno.env.get('ADMIN_ACCOUNT_DELETION_ENABLED') !== 'true') {
      return errorResponse('Administrative closure is disabled.', 410)
    }
    if (!sessionId || typeof targetId !== 'string' ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(targetId) ||
        targetId === user.id) return errorResponse('Choose another user.', 403)
    const { data: actor, error: actorError } = await admin.from('profiles')
      .select('is_admin,is_suspended,deleted_at,deletion_requested_at').eq('id', user.id).single()
    if (actorError || !actor?.is_admin || actor.is_suspended || actor.deleted_at || actor.deletion_requested_at) {
      return errorResponse('Active administrator access required.', 403)
    }
    if (!evaluateOnly && !['user_request','duplicate','test_account','moderation'].includes(adminReason ?? '')) {
      return errorResponse('Choose a reason for closure.', 400)
    }
  }

  const target = actingOnUser ? (await admin.auth.admin.getUserById(targetId!)).data?.user : user
  if (!target || target.id !== targetId) return errorResponse('Unable to verify this account.', 409)

  const { data: profile, error: profileError } = await admin
    .from('profiles')
    .select('id, deleted_at, deletion_requested_at, is_admin, is_official_equipd, is_suspended')
    .eq('id', target.id)
    .maybeSingle()

  if (profileError) {
    console.error('account deletion profile load failed', profileError.message)
    return errorResponse('Could not load your account for deletion.', 500)
  }

  if (!profile || profile.deleted_at || profile.deletion_requested_at || profile.is_admin ||
      profile.is_official_equipd || profile.is_suspended) {
    return errorResponse(actingOnUser ? 'This account is protected or already closed.' : 'Contact Equipd support to close this account after identity checks.', 403)
  }

  // Only the administrator reauthenticates for a reviewed Google account.
  const googleLinked = actingOnUser && target.identities?.some(i => i.provider === 'google') === true
  const unsupported = target.identities?.some(identity => identity.provider !== 'email' &&
    !(actingOnUser && identity.provider === 'google'))
  if (target.phone || unsupported || (!hasPasswordIdentity(target) && !googleLinked)) {
    if (actingOnUser) return errorResponse('This sign-in method needs a manual identity review before closure.', 403)
    return errorResponse('Contact Equipd support to close this account after identity checks.', 403)
  }

  if (!evaluateOnly && (confirmationText !== CONFIRMATION_TEXT || !password)) {
    return errorResponse('Enter your password and type DELETE to confirm.', 400)
  }

  const { evaluation, error } = await evaluateDeletionWithStripe(target.id)
  if (error || !evaluation) return errorResponse('Unable to check account status.', 503)
  if (evaluateOnly) return jsonResponse({ ok: true, evaluation: { ...evaluation, googleLinked } })
  if (!evaluation.allowed) return blockedDeletionResponse(evaluation)

  const url = Deno.env.get('SUPABASE_URL')
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY')
  if (!url || !anonKey) return errorResponse('Authentication unavailable.', 503)
  const client = createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  })
  const { data, error: passwordError } = await client.auth.signInWithPassword({
    email: user.email, password,
  })
  if (passwordError || !data.session || data.user?.id !== user.id) {
    if (data.session) await client.auth.signOut({ scope: 'local' })
    return errorResponse('Current password is incorrect or sign-in is unavailable.', 400)
  }

  if (actingOnUser) {
    // Discard only the short-lived password verification session.
    const { error: logoutError } = await client.auth.signOut({ scope: 'local' })
    if (logoutError) return errorResponse('Could not finish verification.', 503)
  }
  const { data: result, error: closeError } = actingOnUser
    ? await admin.rpc('admin_close_marketplace_account', {
        p_user_id: target.id, p_admin_id: user.id, p_session_id: sessionId, p_reason: adminReason,
      })
    : await admin.rpc('close_marketplace_account', { p_user_id: user.id })
  if (closeError || result?.ok !== true) {
    if (!actingOnUser) await client.auth.signOut({ scope: 'local' })
    if (result?.evaluation) return blockedDeletionResponse(result.evaluation)
    return errorResponse('Unable to close this account. Contact Equipd support.', 409)
  }

  // A pending audit entry already exists. Never report success if either
  // the identity lock or media cleanup still requires operator intervention.
  try {
    await lockAuthAccount(target, actingOnUser ? null : data.session.access_token)
    await finishStep(async () => {
      const cleanup = await cleanupAccountMedia(target.id, result.enquiryPaths, googleLinked)
      if (cleanup.enquiryImages.error || cleanup.listingImages.error || cleanup.profileImages.error) throw new Error('Media cleanup pending')
    })
    return jsonResponse({ ok: true, googleLinked, message: actingOnUser ? 'User account closed.' : 'Your account has been deleted.' })
  } catch {
    console.error('Account closure requires follow-up', target.id)
    return jsonResponse({ closed: true, error: 'Profile closed. Contact support to confirm final cleanup.' }, 503)
  }
})
