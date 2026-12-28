import { Link } from 'react-router-dom'
import ListingCard from '../ListingCard'
import BuyerProtectionInfo from '../BuyerProtectionInfo'
import '../icons/NavIcons.css'
import { HubOfferList } from './HubOfferCard'
import { HubListingList } from './HubListingRow'
import {
  HubItemList,
  HubItemMetadata,
  HubItemPrice,
  HubItemRow,
  HubItemStatusBadge,
  HubItemThumbnail,
  HubItemTitle,
} from './HubItemRow'
import { HubItemReviewButton } from './HubItemActions'
import './HubItemRow.css'
import { HubSectionTabs } from './HubLayout'
import HubSummarySection from './HubOverview'
import { HubEmptyState } from './HubEmptyState'
import { HUB_EMPTY_STATES } from '../../lib/hubEmptyStates'
import {
  HUB_BUYING_TABS,
  HUB_LISTINGS_TABS,
  HUB_ORDERS_TABS,
  HUB_ORDERS_SUB_TABS,
  HUB_REVIEWS_TABS,
  HUB_SELLING_TABS,
} from '../../lib/hubNavigation'
import { formatReviewTimestamp, formatReviewDateShort, getReviewText, renderStarRating } from '../../lib/reviews'
import { getProfileDisplayName } from '../../lib/profiles'
import { formatPricePence } from '../../lib/listings'
import { isPaymentComplete } from '../../lib/payments'
import {
  canBuyerConfirmCourierDelivery,
  canBuyerConfirmOrder,
  canSellerSubmitCourierEvidence,
  canShowHandoverQr,
  getOfferOrder,
  hasOfferLinkedOrder,
  isHubCompletedOffer,
  isHubPurchasesInProgressOffer,
  isOrderAwaitingFulfilment,
  isOrderCompleted,
  isOrderHubHistory,
  isOrderRefundedForHub,
} from '../../lib/orders'
import { isOrderDisputed } from '../../lib/orderDisputes'
import { buildHubNeedsAttention } from '../../lib/hubNeedsAttention'

export { buildHubNeedsAttention }

function HubPanel({ title, lead, action, className = '', children }) {
  return (
    <div className={`hub-panel${className ? ` ${className}` : ''}`}>
      <header className="hub-panel__header">
        <div>
          {title ? <h3 className="hub-panel__title">{title}</h3> : null}
          {lead ? <p className="hub-panel__lead">{lead}</p> : null}
        </div>
        {action}
      </header>
      {children}
    </div>
  )
}

function HubBuyingSection({
  tab,
  onTabChange,
  tabBadges = {},
  pendingOffersMade,
  acceptedUnpaidOffers,
  buyerAwaitingFulfilmentOrders,
  buyerAwaitingConfirmOrders,
  buyerInProgressOrders,
  completedBuyerOrders,
  cancelledOffersMade,
  buyerOffersLoadError,
  highlightOfferId,
  userId,
  userReviews = [],
  handlers,
  payState,
  disputesByOrderId = {},
}) {
  return (
    <HubPanel title="Buying" lead="Offers you have made and purchases in progress.">
      <HubSectionTabs
        tabs={HUB_BUYING_TABS}
        activeTab={tab}
        onChange={onTabChange}
        tabBadges={tabBadges}
      />

      {tab === HUB_BUYING_TABS.offers.id ? (
        <HubOfferList
          highlightOfferId={highlightOfferId}
          disputesByOrderId={disputesByOrderId}
          offers={pendingOffersMade}
          userId={userId}
          orderStatusRole="buyer"
          partyRole="seller"
          showWithdraw
          showBuyerCounterActions
          onOfferUpdated={handlers.onOfferUpdated}
          loadError={buyerOffersLoadError}
          emptyState={HUB_EMPTY_STATES.buyingOffers}
        />
      ) : null}

      {tab === HUB_BUYING_TABS.awaiting_payment.id ? (
        <>
          {acceptedUnpaidOffers.length > 0 ? (
            <BuyerProtectionInfo variant="payment" compact />
          ) : null}
          <HubOfferList
            highlightOfferId={highlightOfferId}
            disputesByOrderId={disputesByOrderId}
            offers={acceptedUnpaidOffers}
            orderStatusRole="buyer"
            showPaymentStatus
            onPayStart={handlers.onPayStart}
            onPayComplete={handlers.onPayComplete}
            payingPaymentId={payState.payingPaymentId}
            payError={payState.payError}
            loadError={buyerOffersLoadError}
            emptyState={HUB_EMPTY_STATES.buyingAwaitingPayment}
          />
        </>
      ) : null}

      {tab === HUB_BUYING_TABS.in_progress.id ? (
        <>
          {buyerAwaitingFulfilmentOrders.length > 0 ? (
            <BuyerProtectionInfo variant="order" role="buyer" compact />
          ) : null}
          <HubOfferList
            highlightOfferId={highlightOfferId}
            disputesByOrderId={disputesByOrderId}
            offers={[
              ...buyerAwaitingFulfilmentOrders,
              ...buyerAwaitingConfirmOrders,
              ...buyerInProgressOrders,
            ]}
            orderStatusRole="buyer"
            showBuyerConfirm
            onConfirmOrder={handlers.onConfirmOrder}
            onOfferUpdated={handlers.onOfferUpdated}
            loadError={buyerOffersLoadError}
            emptyState={HUB_EMPTY_STATES.buyingInProgress}
          />
        </>
      ) : null}

      {tab === HUB_BUYING_TABS.completed.id ? (
        <HubOfferList
          highlightOfferId={highlightOfferId}
          disputesByOrderId={disputesByOrderId}
          offers={completedBuyerOrders}
          orderStatusRole="buyer"
          userId={userId}
          userReviews={userReviews}
          onOpenLeaveReview={handlers.onOpenLeaveReview}
          loadError={buyerOffersLoadError}
          emptyState={HUB_EMPTY_STATES.buyingCompleted}
        />
      ) : null}

      {tab === HUB_BUYING_TABS.cancelled.id ? (
        <HubOfferList
          highlightOfferId={highlightOfferId}
          disputesByOrderId={disputesByOrderId}
          offers={cancelledOffersMade}
          orderStatusRole="buyer"
          loadError={buyerOffersLoadError}
          emptyState={HUB_EMPTY_STATES.buyingCancelled}
        />
      ) : null}
    </HubPanel>
  )
}

function HubSellingSection({
  tab,
  onTabChange,
  tabBadges = {},
  pendingOffersReceived,
  sellerAcceptedUnpaidOffers,
  activeSellerSales,
  completedSellerOrders = [],
  soldListings,
  cancelledOffersReceived,
  sellerOffersLoadError,
  listingsLoadError,
  highlightOfferId,
  userId,
  userReviews = [],
  handlers,
  disputesByOrderId = {},
}) {
  return (
    <HubPanel title="Selling" lead="Offers on your listings and sales in progress.">
      <HubSectionTabs
        tabs={HUB_SELLING_TABS}
        activeTab={tab}
        onChange={onTabChange}
        tabBadges={tabBadges}
      />

      {tab === HUB_SELLING_TABS.offers.id ? (
        <HubOfferList
          highlightOfferId={highlightOfferId}
          disputesByOrderId={disputesByOrderId}
          offers={pendingOffersReceived}
          userId={userId}
          partyRole="buyer"
          showSellerRespondActions
          onOfferUpdated={handlers.onOfferUpdated}
          loadError={sellerOffersLoadError}
          emptyState={HUB_EMPTY_STATES.sellingOffers}
        />
      ) : null}

      {tab === HUB_SELLING_TABS.awaiting_payment.id ? (
        <HubOfferList
          highlightOfferId={highlightOfferId}
          disputesByOrderId={disputesByOrderId}
          offers={sellerAcceptedUnpaidOffers}
          orderStatusRole="seller"
          showSellerCancel
          onCancelOffer={handlers.onCancelOffer}
          loadError={sellerOffersLoadError}
          emptyState={HUB_EMPTY_STATES.sellingAwaitingPayment}
        />
      ) : null}

      {tab === HUB_SELLING_TABS.active.id ? (
        <>
          {activeSellerSales.length > 0 ? (
            <BuyerProtectionInfo variant="seller" compact />
          ) : null}
          <HubOfferList
            highlightOfferId={highlightOfferId}
            disputesByOrderId={disputesByOrderId}
            offers={activeSellerSales}
            orderStatusRole="seller"
            onOfferUpdated={handlers.onOfferUpdated}
            loadError={sellerOffersLoadError}
            emptyState={HUB_EMPTY_STATES.sellingActive}
          />
        </>
      ) : null}

      {tab === HUB_SELLING_TABS.sold.id ? (
        <>
          {completedSellerOrders.length > 0 ? (
            <HubOfferList
              highlightOfferId={highlightOfferId}
              disputesByOrderId={disputesByOrderId}
              offers={completedSellerOrders}
              orderStatusRole="seller"
              userId={userId}
              userReviews={userReviews}
              onOpenLeaveReview={handlers.onOpenLeaveReview}
              onOfferUpdated={handlers.onOfferUpdated}
              loadError={sellerOffersLoadError}
              emptyMessage=""
            />
          ) : null}
          {listingsLoadError ? (
            <p className="hub-page__message hub-page__message--error">{listingsLoadError}</p>
          ) : soldListings.length === 0 && completedSellerOrders.length === 0 ? (
            <HubEmptyState {...HUB_EMPTY_STATES.sellingSold} />
          ) : soldListings.length > 0 ? (
            <>
              {completedSellerOrders.length > 0 ? (
                <h3 className="hub-section__subtitle">Listing archive</h3>
              ) : null}
              <HubListingList
                listings={soldListings}
                emptyMessage=""
              />
            </>
          ) : null}
        </>
      ) : null}

      {tab === HUB_SELLING_TABS.cancelled.id ? (
        <HubOfferList
          highlightOfferId={highlightOfferId}
          disputesByOrderId={disputesByOrderId}
          offers={cancelledOffersReceived}
          loadError={sellerOffersLoadError}
          emptyState={HUB_EMPTY_STATES.sellingCancelled}
        />
      ) : null}
    </HubPanel>
  )
}

function HubListingsSection({ tab, onTabChange, tabBadges = {}, listingsByTab, listingsLoadError }) {
  const current = listingsByTab[tab] ?? []

  return (
    <HubPanel
      title="Listings"
      lead="Manage the equipment you are selling on Equipd."
      action={
        <div className="hub-panel__actions">
          <Link to="/listings/new" className="hub-panel__action hub-panel__action--primary">
            Create listing
          </Link>
          <Link to="/my-listings" className="hub-panel__action">
            Manage all
          </Link>
        </div>
      }
    >
      <HubSectionTabs
        tabs={HUB_LISTINGS_TABS}
        activeTab={tab}
        onChange={onTabChange}
        tabBadges={tabBadges}
      />

      {listingsLoadError ? (
        <p className="hub-page__message hub-page__message--error">{listingsLoadError}</p>
      ) : current.length === 0 ? (
        <HubEmptyState
          {...(tab === HUB_LISTINGS_TABS.draft.id
            ? HUB_EMPTY_STATES.listingsDraft
            : tab === HUB_LISTINGS_TABS.active.id
              ? HUB_EMPTY_STATES.listingsActive
              : tab === HUB_LISTINGS_TABS.reserved.id
                ? HUB_EMPTY_STATES.listingsReserved
                : HUB_EMPTY_STATES.listingsSold)}
        />
      ) : (
        <HubListingList listings={current} />
      )}
    </HubPanel>
  )
}

function HubOffersSection({
  pendingOffersMade,
  acceptedUnpaidOffers,
  buyerOffersLoadError,
  highlightOfferId,
  userId,
  handlers,
  payState,
  disputesByOrderId = {},
}) {
  const hasAwaitingPayment = acceptedUnpaidOffers.length > 0
  const hasPendingOffers = pendingOffersMade.length > 0
  const isEmpty = !hasAwaitingPayment && !hasPendingOffers

  return (
    <HubPanel
      title="My offers"
      lead="Offers you have made as a buyer. Respond to incoming offers in Selling."
    >
      {isEmpty ? (
        <HubEmptyState {...HUB_EMPTY_STATES.myOffers} />
      ) : (
        <>
          {hasAwaitingPayment ? (
            <div className="hub-offers-group">
              <h4 className="hub-offers-group__title">Awaiting payment</h4>
              <BuyerProtectionInfo variant="payment" compact />
              <HubOfferList
                highlightOfferId={highlightOfferId}
                disputesByOrderId={disputesByOrderId}
                offers={acceptedUnpaidOffers}
                orderStatusRole="buyer"
                showPaymentStatus
                onPayStart={handlers.onPayStart}
                onPayComplete={handlers.onPayComplete}
                payingPaymentId={payState.payingPaymentId}
                payError={payState.payError}
                loadError={buyerOffersLoadError}
                emptyState={HUB_EMPTY_STATES.buyingAwaitingPayment}
              />
            </div>
          ) : null}

          {hasPendingOffers ? (
            <div className="hub-offers-group">
              <h4 className="hub-offers-group__title">Pending</h4>
              <HubOfferList
                highlightOfferId={highlightOfferId}
                disputesByOrderId={disputesByOrderId}
                offers={pendingOffersMade}
                userId={userId}
                orderStatusRole="buyer"
                partyRole="seller"
                showWithdraw
                showBuyerCounterActions
                onOfferUpdated={handlers.onOfferUpdated}
                loadError={buyerOffersLoadError}
                emptyState={HUB_EMPTY_STATES.buyingOffers}
              />
            </div>
          ) : null}
        </>
      )}
    </HubPanel>
  )
}

function HubOrdersSection({
  tab,
  ordersSubTab = HUB_ORDERS_SUB_TABS.in_progress.id,
  onTabChange,
  onOrdersSubTabChange,
  tabBadges = {},
  purchaseSubTabBadges = {},
  salesSubTabBadges = {},
  purchasesInProgressOrders,
  completedPurchasesOrders = [],
  salesOrders,
  completedSalesOrders = [],
  buyerOffersLoadError,
  sellerOffersLoadError,
  highlightOfferId,
  handlers,
  userId,
  userReviews = [],
  payState,
  disputesByOrderId = {},
}) {
  const purchasesShowPaymentInfo = purchasesInProgressOrders.some(
    (offer) => !isPaymentComplete(offer.payment),
  )
  const purchasesShowOrderInfo = purchasesInProgressOrders.some((offer) =>
    isOrderAwaitingFulfilment(getOfferOrder(offer), offer.payment),
  )

  return (
    <HubPanel
      title="Orders"
      lead="Purchases and sales — track in progress and completed orders."
      className="hub-panel--orders"
    >
      <HubSectionTabs
        tabs={HUB_ORDERS_TABS}
        activeTab={tab}
        onChange={onTabChange}
        tabBadges={tabBadges}
        ariaLabel="Orders: Purchases or Sales"
      />

      {tab === HUB_ORDERS_TABS.purchases.id ? (
        <>
          <HubSectionTabs
            tabs={HUB_ORDERS_SUB_TABS}
            activeTab={ordersSubTab}
            onChange={onOrdersSubTabChange}
            tabBadges={purchaseSubTabBadges}
          />

          {ordersSubTab === HUB_ORDERS_SUB_TABS.in_progress.id ? (
            <>
              {purchasesShowPaymentInfo ? (
                <BuyerProtectionInfo variant="payment" compact />
              ) : null}
              {purchasesShowOrderInfo ? (
                <BuyerProtectionInfo variant="order" role="buyer" compact />
              ) : null}
              <HubOfferList
                highlightOfferId={highlightOfferId}
                disputesByOrderId={disputesByOrderId}
                offers={purchasesInProgressOrders}
                orderStatusRole="buyer"
                showBuyerConfirm
                showPaymentStatus
                onPayStart={handlers.onPayStart}
                onPayComplete={handlers.onPayComplete}
                payingPaymentId={payState?.payingPaymentId}
                payError={payState?.payError}
                onConfirmOrder={handlers.onConfirmOrder}
                onOfferUpdated={handlers.onOfferUpdated}
                loadError={buyerOffersLoadError}
                emptyState={HUB_EMPTY_STATES.ordersPurchasesInProgress}
              />
            </>
          ) : (
            <HubOfferList
              highlightOfferId={highlightOfferId}
              disputesByOrderId={disputesByOrderId}
              offers={completedPurchasesOrders}
              orderStatusRole="buyer"
              userId={userId}
              userReviews={userReviews}
              onOpenLeaveReview={handlers.onOpenLeaveReview}
              onOfferUpdated={handlers.onOfferUpdated}
              loadError={buyerOffersLoadError}
              emptyState={HUB_EMPTY_STATES.ordersPurchasesCompleted}
            />
          )}
        </>
      ) : (
        <>
          <HubSectionTabs
            tabs={HUB_ORDERS_SUB_TABS}
            activeTab={ordersSubTab}
            onChange={onOrdersSubTabChange}
            tabBadges={salesSubTabBadges}
          />

          {ordersSubTab === HUB_ORDERS_SUB_TABS.in_progress.id ? (
            <HubOfferList
              highlightOfferId={highlightOfferId}
              disputesByOrderId={disputesByOrderId}
              offers={salesOrders}
              orderStatusRole="seller"
              onOfferUpdated={handlers.onOfferUpdated}
              loadError={sellerOffersLoadError}
              emptyState={HUB_EMPTY_STATES.ordersSalesInProgress}
            />
          ) : (
            <HubOfferList
              highlightOfferId={highlightOfferId}
              disputesByOrderId={disputesByOrderId}
              offers={completedSalesOrders}
              orderStatusRole="seller"
              userId={userId}
              userReviews={userReviews}
              onOpenLeaveReview={handlers.onOpenLeaveReview}
              onOfferUpdated={handlers.onOfferUpdated}
              loadError={sellerOffersLoadError}
              emptyState={HUB_EMPTY_STATES.ordersSalesCompleted}
            />
          )}
        </>
      )}
    </HubPanel>
  )
}

function HubSavedSection({ savedListings, savedLoading, savedError }) {
  if (savedLoading) {
    return <HubPanel title="Saved listings" lead="Loading saved listings…" />
  }

  return (
    <HubPanel
      title="Saved listings"
      lead="Equipment you have saved for later."
      action={
        <Link to="/saved-listings" className="hub-panel__action">
          Open full page
        </Link>
      }
    >
      {savedError ? (
        <p className="hub-page__message hub-page__message--error">{savedError}</p>
      ) : savedListings.length === 0 ? (
        <HubEmptyState {...HUB_EMPTY_STATES.saved} />
      ) : (
        <div className="hub-listings-grid">
          {savedListings.map((listing) => (
            <ListingCard key={listing.id} listing={listing} variant="home" />
          ))}
        </div>
      )}
    </HubPanel>
  )
}

function HubPendingReviewRow({ entry, onOpenLeaveReview }) {
  const listingUrl = entry.listingSlug ? `/listings/${entry.listingSlug}` : null

  return (
    <HubItemRow
      centerActions
      statusAccent="completed"
      media={<HubItemThumbnail src={entry.thumbnailUrl} href={listingUrl} alt="" />}
      title={<HubItemTitle href={listingUrl}>{entry.title}</HubItemTitle>}
      status={<HubItemStatusBadge variant="completed" label={entry.roleLabel} />}
      metadata={
        entry.completedLabel ? (
          <HubItemMetadata items={[{ type: 'date', text: entry.completedLabel }]} />
        ) : null
      }
      finance={<HubItemPrice amount={formatPricePence(entry.amountPence)} label="Offer price" />}
      primaryActions={
        <HubItemReviewButton
          onClick={() =>
            onOpenLeaveReview?.(entry.order, {
              listing: entry.listing ?? null,
              revieweeProfile: entry.revieweeProfile ?? null,
            })
          }
        />
      }
    />
  )
}

function HubReviewsSection({
  tab,
  onTabChange,
  tabBadges = {},
  reviewsReceived,
  reviewsLeft,
  pendingReviewOrders,
  reviewsLoading,
  reviewsError,
  onOpenLeaveReview,
}) {
  return (
    <HubPanel title="Reviews" lead="Feedback from completed transactions.">
      <HubSectionTabs
        tabs={HUB_REVIEWS_TABS}
        activeTab={tab}
        onChange={onTabChange}
        tabBadges={tabBadges}
      />

      {reviewsLoading ? (
        <p className="hub-section__empty">Loading reviews…</p>
      ) : reviewsError ? (
        <p className="hub-page__message hub-page__message--error">{reviewsError}</p>
      ) : null}

      {!reviewsLoading && !reviewsError && tab === HUB_REVIEWS_TABS.received.id ? (
        reviewsReceived.length === 0 ? (
          <HubEmptyState {...HUB_EMPTY_STATES.reviewsReceived} />
        ) : (
          <ul className="hub-review-list">
            {reviewsReceived.map((review) => (
              <li key={review.id} className="hub-review-card">
                <p className="hub-review-card__rating">{renderStarRating(review.rating)}</p>
                <p className="hub-review-card__meta">
                  {getProfileDisplayName(review.reviewer)} ·{' '}
                  {formatReviewTimestamp(review.created_at)}
                </p>
                {getReviewText(review) ? (
                  <p className="hub-review-card__comment">{getReviewText(review)}</p>
                ) : null}
              </li>
            ))}
          </ul>
        )
      ) : null}

      {!reviewsLoading && !reviewsError && tab === HUB_REVIEWS_TABS.left.id ? (
        reviewsLeft.length === 0 ? (
          <HubEmptyState {...HUB_EMPTY_STATES.reviewsLeft} />
        ) : (
          <ul className="hub-review-list">
            {reviewsLeft.map((review) => (
              <li key={review.id} className="hub-review-card">
                <p className="hub-review-card__rating">{renderStarRating(review.rating)}</p>
                <p className="hub-review-card__meta">
                  {formatReviewTimestamp(review.created_at)}
                </p>
                {getReviewText(review) ? (
                  <p className="hub-review-card__comment">{getReviewText(review)}</p>
                ) : null}
              </li>
            ))}
          </ul>
        )
      ) : null}

      {!reviewsLoading && !reviewsError && tab === HUB_REVIEWS_TABS.pending.id ? (
        pendingReviewOrders.length === 0 ? (
          <HubEmptyState {...HUB_EMPTY_STATES.reviewsPending} />
        ) : (
          <HubItemList>
            {pendingReviewOrders.map((entry) => (
              <HubPendingReviewRow
                key={entry.orderId}
                entry={entry}
                onOpenLeaveReview={onOpenLeaveReview}
              />
            ))}
          </HubItemList>
        )
      ) : null}
    </HubPanel>
  )
}

export function buildHubRecentActivity({
  completedBuyerOffers = [],
  completedSellerOffers = [],
  limit = 5,
}) {
  const entries = []

  function pushEntry(offer, role) {
    const order = getOfferOrder(offer)
    if (!order?.id) return

    const listing = offer.listing ?? {}
    const refunded = isOrderRefundedForHub(order)
    const completedAt = order.updated_at ?? order.created_at ?? offer.updated_at ?? offer.created_at
    const dateStr = completedAt ? formatReviewDateShort(completedAt) : null

    entries.push({
      id: `${role}-${order.id}`,
      activityType:
        role === 'buyer'
          ? refunded
            ? 'refund_completed'
            : 'purchase_completed'
          : refunded
            ? 'refund_completed'
            : 'sale_completed',
      title: listing.title ?? (role === 'buyer' ? 'Purchase' : 'Sale'),
      secondaryText:
        role === 'buyer'
          ? dateStr
            ? `Delivered ${dateStr}`
            : 'Completed recently'
          : dateStr
            ? `Sold ${dateStr}`
            : 'Completed recently',
      amountLabel: offer.amount_pence != null ? formatPricePence(offer.amount_pence) : null,
      statusLabel: refunded ? 'Refunded' : 'Completed',
      statusVariant: refunded ? 'refunded' : 'completed',
      thumbnailUrl: listing.listing_images?.[0]?.url ?? null,
      orderId: order.id,
      completedAt: completedAt ? new Date(completedAt).getTime() : 0,
    })
  }

  completedBuyerOffers.forEach((offer) => pushEntry(offer, 'buyer'))
  completedSellerOffers.forEach((offer) => pushEntry(offer, 'seller'))

  return entries.sort((a, b) => b.completedAt - a.completedAt).slice(0, limit)
}

export function filterHubPurchasesInProgressOffers(offers = []) {
  return offers.filter(isHubPurchasesInProgressOffer)
}

export function filterHubPurchasesCompletedOffers(offers = []) {
  return offers.filter(isHubCompletedOffer)
}

function isBuyerPurchaseActionRequired(offer) {
  if (!hasOfferLinkedOrder(offer)) return false

  const order = getOfferOrder(offer)
  const payment = offer.payment

  if (isOrderHubHistory(order)) return false

  return (
    canBuyerConfirmOrder(order, payment) ||
    canBuyerConfirmCourierDelivery(order, payment) ||
    canShowHandoverQr(order, payment)
  )
}

function isSellerSaleActionRequired(offer) {
  if (!hasOfferLinkedOrder(offer)) return false

  const order = getOfferOrder(offer)
  const payment = offer.payment

  if (isOrderHubHistory(order)) return false

  return (
    canShowHandoverQr(order, payment) ||
    canSellerSubmitCourierEvidence(order, payment) ||
    isOrderDisputed(order)
  )
}

export function countActionableBuyerPurchaseOffers(offers = []) {
  return offers.filter(isBuyerPurchaseActionRequired).length
}

export function countActionableSellerSaleOffers(offers = []) {
  return offers.filter(isSellerSaleActionRequired).length
}

function sumTabBadgeValues(tabs) {
  return Object.values(tabs).reduce((total, count) => total + count, 0)
}

export function buildHubAttentionBadges({
  acceptedUnpaidOffers,
  pendingOffersFromBuyers,
  pendingBuyerCounterOffers = [],
  sellerAcceptedUnpaidOffers = [],
  purchaseOrders,
  salesInProgressOrders,
  showPayoutSetupBanner,
  pendingReviewOrders,
}) {
  const pendingBuyerReviewCount = (pendingReviewOrders ?? []).filter(
    (entry) => entry.roleLabel === 'Purchase completed',
  ).length
  const pendingSellerReviewCount = (pendingReviewOrders ?? []).filter(
    (entry) => entry.roleLabel === 'Sale completed',
  ).length
  const pendingReviewCount = pendingBuyerReviewCount + pendingSellerReviewCount

  const buyerPurchaseAttentionCount = countActionableBuyerPurchaseOffers(purchaseOrders)
  const sellerSaleAttentionCount = countActionableSellerSaleOffers(salesInProgressOrders)
  const payoutAttention = showPayoutSetupBanner ? 1 : 0
  const myOffersAttentionCount =
    acceptedUnpaidOffers.length + pendingBuyerCounterOffers.length

  const buyingTabs = {
    offers: pendingBuyerCounterOffers.length,
    awaiting_payment: acceptedUnpaidOffers.length,
    in_progress: buyerPurchaseAttentionCount,
    completed: pendingBuyerReviewCount,
    cancelled: 0,
  }

  const sellingTabs = {
    offers: pendingOffersFromBuyers.length,
    awaiting_payment: sellerAcceptedUnpaidOffers?.length ?? 0,
    active: sellerSaleAttentionCount + payoutAttention,
    sold: pendingSellerReviewCount,
    cancelled: 0,
  }

  const listingsTabs = {
    active: 0,
    draft: 0,
    reserved: 0,
    sold: 0,
  }

  const ordersTabs = {
    purchases: buyerPurchaseAttentionCount,
    sales: sellerSaleAttentionCount,
  }

  const ordersSubTabs = {
    purchases: {
      in_progress: buyerPurchaseAttentionCount,
      completed: pendingBuyerReviewCount,
    },
    sales: {
      in_progress: sellerSaleAttentionCount,
      completed: pendingSellerReviewCount,
    },
  }

  const reviewsTabs = {
    received: 0,
    left: 0,
    pending: pendingReviewCount,
  }

  return {
    sections: {
      buying: sumTabBadgeValues(buyingTabs),
      selling: sumTabBadgeValues(sellingTabs),
      listings: sumTabBadgeValues(listingsTabs),
      offers: myOffersAttentionCount,
      orders: sumTabBadgeValues(ordersTabs),
      reviews: sumTabBadgeValues(reviewsTabs),
      saved: 0,
    },
    tabs: {
      buying: buyingTabs,
      selling: sellingTabs,
      listings: listingsTabs,
      orders: ordersTabs,
      reviews: reviewsTabs,
    },
    ordersSubTabs,
  }
}

export function buildHubCounts({
  myListings,
  pendingOffersMade,
  pendingOffersFromBuyers,
  purchaseOrders,
  salesOrders,
  savedListingsCount,
}) {
  return {
    activeListings: myListings.filter((listing) => listing.status === 'active').length,
    offersReceived: pendingOffersFromBuyers.length,
    offersMade: pendingOffersMade.length,
    ordersInProgress: purchaseOrders.length,
    salesInProgress: salesOrders.length,
    savedListings: savedListingsCount,
  }
}

export function groupListingsByTab(myListings) {
  return {
    active: myListings.filter((listing) => listing.status === 'active'),
    draft: myListings.filter((listing) => listing.status === 'draft'),
    reserved: myListings.filter(
      (listing) => listing.status === 'reserved' || listing.status === 'in_progress',
    ),
    sold: myListings.filter((listing) => listing.status === 'sold'),
  }
}

export {
  HubSummarySection,
  HubBuyingSection,
  HubSellingSection,
  HubListingsSection,
  HubOffersSection,
  HubOrdersSection,
  HubSavedSection,
  HubReviewsSection,
}
