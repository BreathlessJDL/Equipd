import { supabase } from './supabase'

// The existing RPC can only check eligibility once the listing and photos are public.
export async function publicationState(listing, enable) {
  if (enable) {
    try {
      const { error } = await supabase.rpc('set_buy_now', {
        p_listing: listing.id, p_enable: true, p_price: listing.price_pence,
      })
      if (error) return { checkBuyNow: listing.slug }
    } catch {
      // Don't retry publication after a failed or indeterminate activation.
      return { checkBuyNow: listing.slug }
    }
  }
  return { publishedListing: listing.slug }
}
