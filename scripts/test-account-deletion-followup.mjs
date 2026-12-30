#!/usr/bin/env node

import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { accountHasPasswordIdentity } from '../src/lib/accountAuthIdentities.js'
import {
  DELETED_ACCOUNT_DISPLAY_NAME,
  getPublicUserName,
} from '../src/lib/publicUserName.js'
import { formatAdminConversationParticipantName } from '../src/lib/adminConversationsFormat.js'
import {
  isOpenStripeDispute,
  mergeDeletionEvaluation,
  STRIPE_DISPUTE_BLOCK_MESSAGE,
  STRIPE_DISPUTE_UNAVAILABLE_MESSAGE,
} from '../supabase/functions/_shared/accountDeletionStripeDisputes.js'

assert.equal(accountHasPasswordIdentity({ identities: [{ provider: 'email' }] }), true)
assert.equal(accountHasPasswordIdentity({ identities: [{ provider: 'google' }] }), false)
assert.equal(accountHasPasswordIdentity({ identities: [{ provider: 'apple' }] }), false)
assert.equal(accountHasPasswordIdentity({ app_metadata: { providers: ['google'] } }), false)
assert.equal(accountHasPasswordIdentity({}), true)

assert.equal(isOpenStripeDispute({ status: 'needs_response' }), true)
assert.equal(isOpenStripeDispute({ status: 'under_review' }), true)
assert.equal(isOpenStripeDispute({ status: 'won' }), false)
assert.equal(isOpenStripeDispute({ status: 'lost' }), false)

for (const status of ['appeal_needs_response', 'appeal_under_review', 'warning_needs_response', 'warning_under_review']) {
  assert.equal(isOpenStripeDispute({ status }), true)
}
for (const status of ['warning_closed', 'prevented']) {
  assert.equal(isOpenStripeDispute({ status }), false)
}
for (const status of [undefined, '', 'future_status']) {
  assert.throws(() => isOpenStripeDispute({ status }), /Unrecognised/)
}

const blocked = mergeDeletionEvaluation(
  { allowed: true, blockers: [], counts: { activeOrders: 0 } },
  { ok: true, openCount: 1 },
)
assert.equal(blocked.allowed, false)
assert.equal(blocked.blockers[0].code, 'open_stripe_disputes')
assert.equal(blocked.blockers[0].message, STRIPE_DISPUTE_BLOCK_MESSAGE)

const unavailable = mergeDeletionEvaluation(
  { allowed: true, blockers: [] },
  { ok: false, openCount: 0, error: 'stripe down' },
)
assert.equal(unavailable.allowed, false)
assert.equal(unavailable.blockers[0].code, 'stripe_disputes_unavailable')
assert.equal(unavailable.blockers[0].message, STRIPE_DISPUTE_UNAVAILABLE_MESSAGE)

const allowed = mergeDeletionEvaluation(
  { allowed: true, blockers: [], counts: {} },
  { ok: true, openCount: 0 },
)
assert.equal(allowed.allowed, true)

assert.equal(
  getPublicUserName({ username: 'gone_abcdef12', display_name: 'Deleted account' }),
  DELETED_ACCOUNT_DISPLAY_NAME,
)
assert.equal(
  formatAdminConversationParticipantName({ username: 'gone_abcdef12' }),
  DELETED_ACCOUNT_DISPLAY_NAME,
)

const [deletionFn, stripeHelper, settingsPage, clientLib, deletionUi] = await Promise.all([
  readFile(new URL('../supabase/functions/request-account-deletion/index.ts', import.meta.url), 'utf8'),
  readFile(new URL('../supabase/functions/_shared/checkAccountStripeDisputes.ts', import.meta.url), 'utf8'),
  readFile(new URL('../src/pages/SettingsPage.jsx', import.meta.url), 'utf8'),
  readFile(new URL('../src/lib/accountDeletion.js', import.meta.url), 'utf8'),
  readFile(new URL('../src/components/settings/DeleteAccountSection.jsx', import.meta.url), 'utf8'),
])
assert.match(deletionFn, /evaluateOnly/)
assert.match(deletionFn, /evaluateDeletionWithStripe/)
assert.match(deletionFn, /checkAccountStripeDisputes/)
assert.match(deletionFn, /Deno.env.get\('ACCOUNT_DELETION_ENABLED'\) === 'true'/)
assert.match(deletionFn, /signOut\(jwt, 'global'\)/)
assert.match(deletionFn, /data.user\?\.id !== user.id/)
assert.match(deletionFn, /claims.app_metadata\?\.impersonated_by/)
assert.match(deletionFn, /close_marketplace_account/)
assert.match(deletionFn, /path.startsWith\(userId/)
assert.equal(mergeDeletionEvaluation(null, { ok: true, openCount: 0 }).allowed, false)
assert.equal(mergeDeletionEvaluation({ allowed: false }, { ok: true, openCount: 0 }).allowed, false)
assert.equal(mergeDeletionEvaluation({ allowed: true }, { ok: true }).allowed, false)
assert.match(deletionFn, /Account deletion is not available/)
assert.match(stripeHelper, /stripe\.disputes\.list/)
assert.doesNotMatch(deletionFn, /auth\.admin\.deleteUser/)
assert.match(settingsPage, /isAccountDeletionUiEnabled\(\) && \(\s*<DeleteAccountSection/)
assert.match(clientLib, /VITE_ACCOUNT_DELETION_ENABLED === 'true'/)
assert.doesNotMatch(clientLib, /supabase\.rpc/)
assert.match(deletionUi, /evaluation\?\.allowed === true/)
assert.match(clientLib, /if \(!isAccountDeletionUiEnabled\(\)\) \{\r?\n    return \{ data: null, error: new Error\(ACCOUNT_DELETION_UNAVAILABLE\) \}/)
assert.match(deletionUi, /Delete account/)
assert.match(
  deletionFn,
  /if \(!enabled\)[\s\S]*errorResponse\('Account deletion is not available\.', 410\)[\s\S]*getAuthenticatedUser/,
)

console.log('PASS: Stripe dispute blockers fail closed')
console.log('PASS: Google/Apple-only users are not treated as password accounts')
console.log('PASS: historic identity fallback is Deleted account')
console.log('PASS: Delete Account UI requires an explicit client flag and eligibility check')
console.log('PASS: Edge Function defaults to 410 before authentication')
console.log('\nAll account-deletion follow-up checks passed.')

const adminSql = await readFile(new URL('../supabase/migrations/20261230114537_admin_account_closure.sql', import.meta.url), 'utf8')
assert.match(adminSql, /revoke all on function public\.admin_close_marketplace_account.*from public,anon,authenticated/)
assert.match(adminSql, /p_user_id = p_admin_id/)
assert.match(adminSql, /where id=p_admin_id and is_admin and not is_suspended/)
assert.match(adminSql, /auth\.sessions where id=p_session_id and user_id=p_admin_id/)
assert.match(adminSql, /public\.close_marketplace_account\(p_user_id\)/)
assert.match(adminSql, /closed_by_admin=p_admin_id, admin_reason=p_reason/)
assert.match(deletionFn, /ADMIN_ACCOUNT_DELETION_ENABLED'\) !== 'true'/)
assert.match(deletionFn, /targetId === user.id/)
assert.match(deletionFn, /p_user_id: target.id, p_admin_id: user.id, p_session_id: sessionId/)
assert.match(deletionFn, /evaluateDeletionWithStripe\(target.id\)/)
assert.match(deletionFn, /lockAuthAccount\(target, actingOnUser \? null : data.session.access_token\)/)
assert.match(deletionFn, /cleanupAccountMedia\(target.id, result.enquiryPaths, googleLinked\)/)
assert.match(deletionFn, /const googleLinked = actingOnUser && target\.identities/)
assert.match(deletionFn, /target\.phone \|\| unsupported \|\| \(!hasPasswordIdentity\(target\) && !googleLinked\)/)
console.log('PASS: Admin closure checks the actor and session, audits the reason and isolates target cleanup')
