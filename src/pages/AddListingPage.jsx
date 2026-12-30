import ListingSaleMode from '../components/listing/ListingSaleMode'
import { publicationState } from '../lib/publishSellingMode'
import GuidedListing from "../components/lens/GuidedListing"
import ListingReview from "../components/lens/ListingReview"
import SellerPayoutSummary from "../components/SellerPayoutSummary"
import { useRef, useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import LeaveListingDraftModal from '../components/listing/LeaveListingDraftModal'
import ListingForm from '../components/ListingForm'
import '../components/ListingForm.css'
import { useUnsavedChangesGuard } from '../hooks/useUnsavedChangesGuard'
import { usePageMeta } from '../hooks/usePageMeta'
import {
  createListingFormSnapshot,
  emptyListingForm,
  isCreateListingFormChangedSinceSave,
  isCreateListingFormDirty,
} from '../lib/createListingForm'
import {
  buildListingFormPrefillFromEquipmentProduct,
  buildListingFormPrefillFromValuation,
  mergeListingFormPrefill,
  parseValuationListingSearchParams,
} from '../lib/createListingFromEquipment'
import { fetchEquipmentProductByKey } from '../lib/equipmentProducts'
import {
  getImageErrorMessage,
  uploadListingImages,
} from '../lib/listingImages'
import {
  getListingFulfilmentPrivateErrorMessage,
  persistListingFulfilmentPrivate,
} from '../lib/listingFulfilmentPrivate'
import {
  createListing,
  fetchCategories,
  getListingErrorMessage,
  parseListingQuantity,
  prepareListingPayload,
  updateListingQuantity,
  updateListing,
  validateListingForPublish,
} from '../lib/listings'
import { useAuth } from '../hooks/useAuth'

function AddListingPage() {
  usePageMeta({
    title: 'Sell Used Gym Equipment',
    description:
      'List used gym equipment for sale on Equipd. Create a listing to reach buyers across the UK marketplace.',
    canonicalPath: '/sell',
  })
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const valuationParams = useMemo(
    () => parseValuationListingSearchParams(searchParams),
    [searchParams],
  )
  const equipmentKeyParam = valuationParams?.equipmentKey
    || searchParams.get('equipment')?.trim()
    || ''
  const isValuationPrefill = Boolean(valuationParams)
  const { user } = useAuth()
  const guided = import.meta.env.VITE_LENS_ENABLED === 'true'
  const [flow,setFlow] = useState({})
  const review = useRef(null)
  const [incomplete,setIncomplete] = useState(null)
  const [form, setForm] = useState(emptyListingForm)
  const [buyNowSeller, setBuyNowSeller] = useState(null)
  const buyNow = !!user?.id && buyNowSeller === user.id && Number(form.quantity) === 1
  const [categories, setCategories] = useState([])
  const [loadingCategories, setLoadingCategories] = useState(true)
  const [categoriesError, setCategoriesError] = useState('')
  const [equipmentPrefillLoading, setEquipmentPrefillLoading] = useState(
    Boolean(equipmentKeyParam || isValuationPrefill),
  )
  const [equipmentPrefillError, setEquipmentPrefillError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState('')
  const [formSuccess, setFormSuccess] = useState('')
  const [pendingFiles, setPendingFiles] = useState([])
  const [uploadingImages, setUploadingImages] = useState(false)
  const [imageError, setImageError] = useState('')
  const [draftListingId, setDraftListingId] = useState(null)
  const [uploadedImageCount, setUploadedImageCount] = useState(0)
  const [savedSnapshot, setSavedSnapshot] = useState(null)
  const [leaveModalOpen, setLeaveModalOpen] = useState(false)
  const [leaveModalError, setLeaveModalError] = useState('')
  const [leaveModalSaving, setLeaveModalSaving] = useState(false)
  const [bypassGuard, setBypassGuard] = useState(false)

  const hasMeaningfulInput = useMemo(
    () => isCreateListingFormDirty(form, pendingFiles),
    [form, pendingFiles],
  )

  const hasUnsavedChanges = useMemo(() => {
    if (!hasMeaningfulInput) return false
    if (!savedSnapshot) return true
    return isCreateListingFormChangedSinceSave(
      form,
      pendingFiles,
      uploadedImageCount,
      savedSnapshot,
    )
  }, [form, pendingFiles, uploadedImageCount, savedSnapshot, hasMeaningfulInput])

  const guardEnabled = hasUnsavedChanges && !bypassGuard

  const handleNavigationBlocked = useCallback(() => {
    setLeaveModalError('')
    setLeaveModalOpen(true)
  }, [])

  const { proceedPendingNavigation, cancelPendingNavigation } = useUnsavedChangesGuard({
    enabled: guardEnabled,
    onBlock: handleNavigationBlocked,
  })

  const latestFiles = useRef([])
  useEffect(() => { latestFiles.current = pendingFiles }, [pendingFiles])
  useEffect(() => () => {
    latestFiles.current.forEach(p => URL.revokeObjectURL(p.previewUrl))
  }, [])

  useEffect(() => {
    let active = true

    async function loadCategories() {
      setLoadingCategories(true)
      setCategoriesError('')

      const { data, error } = await fetchCategories()

      if (!active) return

      if (error) {
        setCategoriesError(getListingErrorMessage(error))
        setLoadingCategories(false)
        return
      }

      setCategories(data ?? [])
      setLoadingCategories(false)
    }

    loadCategories()

    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    if (loadingCategories) return undefined

    if (!equipmentKeyParam && !isValuationPrefill) return undefined

    let active = true

    async function prefillFromEquipment() {
      setEquipmentPrefillLoading(true)
      setEquipmentPrefillError('')

      function applyPrefill(prefill) {
        setForm(current => mergeListingFormPrefill(current, prefill))
        setFlow({ standalone: true, needsBrand: !prefill.brand?.trim() || /^other$/i.test(prefill.brand.trim()) })
        setEquipmentPrefillLoading(false)
      }

      if (!equipmentKeyParam) {
        if (!active) return
        applyPrefill(buildListingFormPrefillFromValuation({ valuationParams, categories }))
        return
      }

      const result = await fetchEquipmentProductByKey(equipmentKeyParam)
      if (!active) return

      if (result.error) {
        setEquipmentPrefillError(result.error.message || 'Unable to load equipment product.')
        setEquipmentPrefillLoading(false)
        return
      }

      if (result.notFound || !result.product) {
        setEquipmentPrefillError('We could not find that equipment product.')
        setEquipmentPrefillLoading(false)
        return
      }

      const prefill = isValuationPrefill
        ? buildListingFormPrefillFromValuation({
          product: result.product,
          categories,
          valuationParams,
        })
        : buildListingFormPrefillFromEquipmentProduct(result.product, categories)

      applyPrefill(prefill)
    }

    prefillFromEquipment()

    return () => {
      active = false
    }
  }, [equipmentKeyParam, isValuationPrefill, loadingCategories, categories, valuationParams])

  function updateField(field, value) {
    if (field === 'quantity' || (typeof field === 'object' && field?.quantity != null)) setBuyNowSeller(null)
    if (field && typeof field === 'object' && !Array.isArray(field)) {
      setForm((current) => ({ ...current, ...field }))
    } else {
      setForm((current) => ({ ...current, [field]: value }))
    }
    setFormError('')
    setFormSuccess('')
  }

  function handleAddPendingFiles(files, validationError) {
    if (validationError) {
      setImageError(validationError)
      return
    }

    setImageError('')
    setPendingFiles((current) => [
      ...current,
      ...files.map((file) => ({
        id: crypto.randomUUID(),
        file,
        previewUrl: URL.createObjectURL(file),
      })),
    ])
  }

  function handleRemovePendingFile(pendingId) {
    setPendingFiles((current) => {
      const next = current.filter((pending) => pending.id !== pendingId)
      const removed = current.find((pending) => pending.id === pendingId)
      if (removed) {
        URL.revokeObjectURL(removed.previewUrl)
      }
      return next
    })
    setImageError('')
  }

  function handleReorderPendingFiles(next) {
    setPendingFiles(next)
    setImageError('')
  }

  function clearPendingFiles(files) {
    files.forEach((pending) => URL.revokeObjectURL(pending.previewUrl))
    setPendingFiles([])
  }

  async function persistListing(status) {
    if (!user?.id) {
      return { ok: false, error: 'You must be signed in to save a listing.' }
    }

    if (!form.categoryId) {
      return { ok: false, error: 'Select a category to save your listing.' }
    }

    if (guided && (!form.brand.trim() || /^other$/i.test(form.brand.trim()))) {
      return { ok: false, error: 'Enter a brand before saving.' }
    }
    const payload = prepareListingPayload(form, status)
    const hasPhotos = pendingFiles.length > 0 || uploadedImageCount > 0
    const quantity = parseListingQuantity(form.quantity)

    if (quantity == null) {
      return { ok: false, error: 'Quantity must be a whole number between 1 and 999.' }
    }

    if (status === 'active') {
      const validationErrors = validateListingForPublish({
        title: form.title,
        categoryId: form.categoryId,
        pricePence: payload.price_pence,
        condition: payload.condition,
        form,
        description: form.description,
        hasPhotos,
        deliveryOptions: form.deliveryOptions,
      })

      if (validationErrors.length > 0) {
        return { ok: false, error: validationErrors.join(' ') }
      }
    }

    if (!payload.price_pence || !payload.condition) {
      return {
        ok: false,
        error: 'Enter a valid price and condition, or save as draft with defaults applied.',
      }
    }

    const listingFields = {
      category_id: payload.category_id,
      title: payload.title,
      brand: payload.brand,
      model: payload.model,
      rating: payload.rating,
      description: payload.description,
      price_pence: payload.price_pence,
      condition: payload.condition,
      location: payload.location,
      location_name: payload.location_name,
      city: payload.city,
      county: payload.county,
      postcode: payload.postcode,
      latitude: payload.latitude,
      longitude: payload.longitude,
      collection_available: payload.collection_available,
      courier_available: payload.courier_available,
      delivery_notes: payload.delivery_notes,
      seller_delivery_radius_miles: payload.seller_delivery_radius_miles,
      quantity_total: quantity,
      status: guided ? 'draft' : status,
      equipment_product_id: payload.equipment_product_id,
      canonical_product_key: payload.canonical_product_key,
    }

    let listing
    let nextUploadedImageCount = uploadedImageCount

    if ((guided || status === 'draft') && draftListingId) {
      const { data, error } = await updateListing(draftListingId, listingFields)

      if (error) {
        return { ok: false, error: getListingErrorMessage(error) }
      }

      listing = data

      if (quantity !== data.quantity_total) {
        const quantityResult = await updateListingQuantity(
          data.id,
          quantity,
          data.inventory_version,
        )

        if (quantityResult.error) {
          return {
            ok: false,
            error: getListingErrorMessage(quantityResult.error),
            listing: data,
          }
        }

        listing = quantityResult.data
      }
    } else {
      const { data, error } = await createListing(user.id, listingFields)

      if (error) {
        return { ok: false, error: getListingErrorMessage(error) }
      }

      listing = data

      if (guided || status === 'draft') {
        setDraftListingId(data.id)
      }
    }

    const { error: fulfilmentError } = await persistListingFulfilmentPrivate(listing.id, form)

    if (fulfilmentError) {
      if (status === 'draft') {
        setDraftListingId(listing.id)
      }

      return {
        ok: false,
        error: `Listing saved, but private fulfilment details could not be saved: ${getListingFulfilmentPrivateErrorMessage(fulfilmentError)}`,
        listing,
      }
    }

    if (pendingFiles.length > 0) {
      setUploadingImages(true)

      const { error: uploadError } = await uploadListingImages({
        userId: user.id,
        listingId: listing.id,
        files: pendingFiles.map((pending) => pending.file),
        startSortOrder: uploadedImageCount,
      })

      setUploadingImages(false)

      if (uploadError) {
        if (status === 'draft') {
          setDraftListingId(listing.id)
        }

        return {
          ok: false,
          error: `Listing saved, but image upload failed: ${getImageErrorMessage(uploadError)}`,
          listing,
        }
      }

      const uploadedCount = pendingFiles.length
      clearPendingFiles(pendingFiles)
      nextUploadedImageCount = uploadedImageCount + uploadedCount
      setUploadedImageCount(nextUploadedImageCount)
    }

    if (status === 'draft') {
      setSavedSnapshot(createListingFormSnapshot(form, [], nextUploadedImageCount))
    }

    if (guided && status === 'active') {
      const {data,error} = await updateListing(listing.id, {status:'active'})
      if (error) return {ok:false,error:getListingErrorMessage(error),listing}
      listing = data
    }
    return { ok: true, listing }
  }

  async function handleSave(status) {
    setSubmitting(true)
    setFormError('')
    setFormSuccess('')

    let result
    try {
      result = await persistListing(status)
      if (result.ok && status === 'active') {
        result.publication = await publicationState(result.listing, buyNow)
      }
    } catch {
      setFormError('Connection interrupted. Check My listings before trying again.')
      return
    } finally {
      setSubmitting(false)
      setUploadingImages(false)
    }

    if (!result.ok) {
      if (guided && result.listing) setIncomplete(result.listing)
      setFormError(result.error)
      return
    }

    setBypassGuard(true)
    setLeaveModalOpen(false)
    setLeaveModalError('')

    const statusLabel = status === 'active' ? 'published' : 'saved as draft'
    setFormSuccess(`Listing ${statusLabel}. Redirecting…`)
    navigate(`/listings/${result.listing.slug}`, {
      replace: true, state: result.publication ?? null,
    })
  }

  async function handleSaveDraftAndLeave() {
    setLeaveModalSaving(true)
    setLeaveModalError('')

    const result = await persistListing('draft')

    setLeaveModalSaving(false)

    if (!result.ok) {
      setLeaveModalError(result.error)
      return
    }

    setBypassGuard(true)
    setLeaveModalOpen(false)
    proceedPendingNavigation()
  }

  function handleLeaveWithoutSaving() {
    setBypassGuard(true)
    setLeaveModalOpen(false)
    setLeaveModalError('')
    proceedPendingNavigation()
  }

  function handleStayOnPage() {
    cancelPendingNavigation()
    setLeaveModalOpen(false)
    setLeaveModalError('')
  }

  if (loadingCategories || equipmentPrefillLoading) {
    return (
      <div className="listing-form-page">
        <h1 className="listing-form-page__title">Sell equipment</h1>
        <p className="listing-form__footnote">
          {loadingCategories ? 'Loading categories…' : 'Loading equipment details…'}
        </p>
      </div>
    )
  }

  if (categoriesError) {
    return (
      <div className="listing-form-page">
        <h1 className="listing-form-page__title">Sell equipment</h1>
        <p className="listing-form__message listing-form__message--error" role="alert">
          {categoriesError}
        </p>
      </div>
    )
  }

  if (guided && incomplete) return <div className="listing-form-page">
    <h1>Check your saved draft</h1>
    <p role="alert">{formError}</p>
    <a href={'/listings/'+incomplete.slug+'/edit'} onClick={()=>setBypassGuard(true)}>Review photos and finish your draft</a>
  </div>

  const sellingOptions = <ListingSaleMode sellerId={user?.id} quantity={form.quantity}
    disabled={submitting || leaveModalSaving} selected={buyNow}
    onChange={enabled => setBuyNowSeller(enabled ? user.id : null)} />
  const entering = guided && !flow.standalone && flow.lensStep !== 4
  return (
    <div className="listing-form-page">
      {entering ? <GuidedListing key={user?.id} flow={flow} setFlow={setFlow} form={form} setForm={setForm}
        categories={categories} files={pendingFiles} setFiles={setPendingFiles} close={()=>navigate('/')} /> : <>
      {!guided && <h1 className="listing-form-page__title">Sell equipment</h1>}

      {equipmentPrefillError ? (
        <p className="listing-form__message listing-form__message--error" role="status">
          {equipmentPrefillError}
        </p>
      ) : null}

      <ListingForm
        form={form}
        categories={categories}
        sellingOptions={sellingOptions}
        renderGuided={guided ? sections => (
          <ListingReview sections={sections} sellingOptions={sellingOptions} form={form} update={updateField}
            files={pendingFiles} setFiles={setPendingFiles} busy={submitting || leaveModalSaving}
            error={formError} close={()=>navigate('/')} saveDraft={()=>handleSave('draft')}
            needsBrand={flow.needsBrand}
            previous={flow.standalone ? undefined : lensStep=>setFlow(f=>({...f,lensStep,brand:form.brand,lensModel:form.model,customBrand:false}))}
            onSubmit={event=>{
              event.preventDefault()
              if (!buyNow || event.currentTarget.elements.saleConsent?.reportValidity()) review.current.showModal()
            }} />
        ) : undefined}
        showDraftHints
        pendingFiles={pendingFiles}
        uploadingImages={uploadingImages}
        imageError={imageError}
        imageUploadDisabled={submitting || leaveModalSaving}
        onFieldChange={updateField}
        onAddPendingFiles={handleAddPendingFiles}
        onRemovePendingFile={handleRemovePendingFile}
        onReorderPendingFiles={handleReorderPendingFiles}
        formError={formError}
        formSuccess={formSuccess}
        onSubmit={(event) => {
          event.preventDefault()
          if (!buyNow || event.currentTarget.elements.saleConsent?.reportValidity()) handleSave('active')
        }}
      >
        <div className="listing-form__actions">
          <button
            type="button"
            className="listing-form__button listing-form__button--secondary"
            disabled={submitting || uploadingImages || leaveModalSaving}
            onClick={() => handleSave('draft')}
          >
            {submitting || uploadingImages ? 'Saving…' : 'Save draft'}
          </button>
          <button
            type="submit"
            className="listing-form__button listing-form__button--primary"
            disabled={submitting || uploadingImages || leaveModalSaving}
          >
            {submitting || uploadingImages ? 'Uploading…' : 'Upload'}
          </button>
        </div>
      </ListingForm>
      {guided && <dialog className="lens-modal" ref={review} aria-label="Review listing">
        <h2>{form.title}</h2>
        <p>Selling options · {buyNow ? 'Buy Now + offers' : 'Offers only'}</p>
        {pendingFiles.map(x=><img key={x.id} src={x.previewUrl} alt="Listing"/>)}
        <p>{[form.brand,form.model,form.condition,form.rating].filter(Boolean).join(' · ')}</p>
        <p>{form.description}</p>
        <SellerPayoutSummary amountInput={form.price} compact offerAmountLabel="Price per item" receiveLabel="You’ll receive per item" showNote/>
        <p>Published photos are public. Equipd may use them with the equipment type, brand and model to improve Lens.</p>
        <button disabled={submitting} onClick={()=>{review.current.close();handleSave('active')}}>Publish listing</button>
        <button onClick={()=>review.current.close()}>Back to editing</button>
      </dialog>}
      </>}

      <LeaveListingDraftModal
        open={leaveModalOpen}
        saving={leaveModalSaving}
        error={leaveModalError}
        onSaveDraftAndLeave={handleSaveDraftAndLeave}
        onLeaveWithoutSaving={handleLeaveWithoutSaving}
        onStay={handleStayOnPage}
      />
    </div>
  )
}

export default AddListingPage
