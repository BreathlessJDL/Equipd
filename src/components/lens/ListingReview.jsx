import { useLayoutEffect, useRef, useState } from 'react'
import { Step } from './Lens'
import DraftPhotos from './DraftPhotos'
import useListingPosition from './useListingPosition'
import ValueButton from './ValueButton'
import { preparePhoto } from './preparePhoto'
import { LISTING_CONDITIONS, MAX_LISTING_IMAGES } from '../../lib/constants'
import { LISTING_RATING_OPTIONS } from '../../lib/listingOptions'
import { validateImageSelection } from '../../lib/listingImages'
import { parsePriceToPence } from '../../lib/listings'
import { SELLER_SERVICE_FEE_NOTE } from '../../lib/sellerServiceFee'
import SellerPayoutSummary from '../SellerPayoutSummary'
import './ListingReview.css'

const titles = {collection:'Buyer collection',seller_delivery:'Seller delivery',buyer_courier:'Buyer-arranged courier'}

export default function ListingReview({form, files, setFiles, update, busy, previous, close, saveDraft,
  onSubmit, error, sections, sellingOptions, needsBrand}) {
  const camera = useRef(null)
  const library = useRef(null)
  const picker = useRef(null)
  const [processing, setProcessing] = useState(false)
  const [photoError, warn] = useState('')
  const disabled = busy || processing
  const images = files.map(item => item.previewUrl)
  const positionEvents = useListingPosition(4, images)
  const price = parsePriceToPence(form.price)
  const {category, location, deliveryDetails, options, toggle, extras, quantity} = sections
  useLayoutEffect(() => { window.scrollTo({top:0,behavior:'instant'}) }, [])
  function field(key) {
    return {id:'listing-'+key, value:form[key] ?? '', onChange:e=>update(key,e.target.value)}
  }
  function rearrange(urls) {
    for (const url of images) if (!urls.includes(url)) URL.revokeObjectURL(url)
    setFiles(urls.map(url=>files[images.indexOf(url)]))
    warn('')
  }
  async function add(e) {
    const selected = Array.from(e.target.files)
    e.target.value = ''
    if (!selected.length) return
    if (selected.length + files.length > MAX_LISTING_IMAGES) return warn('Add up to 8 photos.')
    setProcessing(true)
    warn('')
    try {
      const prepared = []
      for (const file of selected) prepared.push(await preparePhoto(file))
      const problem = validateImageSelection(prepared, files.length)
      if (problem) return warn(problem)
      setFiles([...files, ...prepared.map(file=>({file, id:crypto.randomUUID(), previewUrl:URL.createObjectURL(file)}))])
    } catch { warn('Unable to read this photo. Try a JPEG, PNG or WebP image.') }
    finally { setProcessing(false) }
  }
  return <section className="market-scroll lens lens-review" {...positionEvents}>
    <Step n={previous ? 4 : undefined} pause={close} busy={disabled}/>
    <form noValidate onSubmit={e=>disabled?e.preventDefault():onSubmit(e)}>
      <h1>Your listing</h1>
      <div className="review-fields">
      <small className="required-note"><b>*</b> Required to publish</small>
      <div className="photo-heading"><strong className="required-label">Listing photos</strong><small>{files.length} of {MAX_LISTING_IMAGES} photos</small></div>
      <small className="reorder">Drag or tap a photo to move it. The first photo is your cover.</small>
      <DraftPhotos images={images} busy={disabled} change={rearrange}
        add={files.length<MAX_LISTING_IMAGES ? ()=>picker.current.showModal() : null}/>
      <dialog ref={picker} aria-label="Add listing photos">
        <h2>Add photos</h2>
        <button type="button" className="lens-camera" onClick={()=>{picker.current.close();camera.current.click()}}>Take photo</button>
        <button type="button" onClick={()=>{picker.current.close();library.current.click()}}>Upload photos</button>
        <button type="button" className="bare" onClick={()=>picker.current.close()}>Cancel</button>
      </dialog>
      <input hidden type="file" ref={camera} aria-label="Camera photo" capture="environment" accept="image/*" onChange={add}/>
      <input hidden type="file" ref={library} aria-label="Equipment photo" multiple accept="image/*" onChange={add}/>
      {photoError&&<p role="alert">{photoError}</p>}
      {previous && <button type="button" className="bare edit-details" disabled={disabled} onClick={()=>previous(2)}>Edit equipment details</button>}
      <label><span className="required-label">Title</span><input {...field('title')} required minLength={3} maxLength={120}/></label>
      {needsBrand && <label><span className="required-label">Brand</span><input {...field('brand')} required/></label>}
      {category}
      <div className="lens-pair">
        <label><span className="required-label">Condition</span><select {...field('condition')} required>
          <option value="">Select</option>
          {LISTING_CONDITIONS.map(c=><option key={c.value} value={c.value}>{c.label}</option>)}
        </select></label>
        <label>Equipment use<select {...field('rating')}>
          <option value="">Select use</option>
          {LISTING_RATING_OPTIONS.map(c=><option key={c.value} value={c.value}>{c.label}</option>)}
        </select></label>
      </div>
      <div className="lens-pair lens-value-row">
        <label><span className="required-label">Price</span>
          <span className="review-price">
            <span aria-hidden="true">£</span>
            <input {...field('price')} aria-label="Price in pounds" inputMode="decimal" required placeholder="0.00"/>
          </span>
        </label>
        <ValueButton form={form} apply={update}/>
      </div>
      <div className="review-quantity">{quantity}</div>
      </div>
      <div className="review-financials">
      {price>0&&<div className="lens-pay" aria-live="polite">
        <h2>Your payout</h2>
        <SellerPayoutSummary itemPricePence={price} receiveLabel={Number(form.quantity)>1?'You’ll receive per item':'You’ll receive'} offerAmountLabel={Number(form.quantity)>1?'Listing price per item':'Listing price'} compact/>
        <small>If you accept a different offer, your payout changes with the sale price.</small>
        <details><summary>What does the fee cover?</summary><small>{SELLER_SERVICE_FEE_NOTE}</small></details>
      </div>}
      <fieldset className="lens-methods"><legend>Collection and delivery</legend>
        {options.map(({value})=><label key={value}><input type="checkbox" value={value}
          checked={form.deliveryOptions?.includes(value)??false} onChange={e=>toggle(value,e.target.checked)}/>{titles[value]}</label>)}
      </fieldset>
      {deliveryDetails}
      {sellingOptions}
      </div>
      <div className="review-description">
      <label><span className="required-label">Description</span><textarea {...field('description')} required minLength={10} rows={3} placeholder="Mention wear, repairs and accessories"/></label>
      <label className="required-label" htmlFor="listing-location">City</label>
      {location}
      <details className="lens-more"><summary><span>Additional details<small>Colour and dimensions</small></span></summary>
        {extras}
      </details>
      <button className="bare" type="button" onClick={saveDraft} disabled={disabled}>Save draft</button>
      </div>
      <div className="lens-foot">
        {error&&<p role="alert">{error}</p>}
        <button type="submit" className="orange" disabled={disabled}>{disabled?'Preparing…':'Review listing'}</button>
        {previous && <button type="button" className="bare" disabled={disabled} onClick={()=>previous(3)}>Back</button>}
      </div>
    </form>
  </section>
}
