import trend from './valuation-trend.svg'
import {useState,useRef} from 'react'
import {getValuationCatalogProducts} from '../../lib/valuationCatalogCache'
import {fetchEquipmentProductByKey} from '../../lib/equipmentProducts'
import {resolveValuationSearchMatches,calculateEquipmentProductValuation,formatValuationRange} from '../../lib/equipmentValuation'

export default function ValueButton({form,apply}){
  const modal=useRef(null), seq=useRef(0)
  const [products,setProducts]=useState([])
  const [query,setQuery]=useState('')
  const [message,setMessage]=useState('')
  const [price,setPrice]=useState(null)
  async function open(){
    const current=++seq.current
    setQuery([form.brand,form.model].join(' ').trim())
    setPrice(null)
    setMessage('Finding models…')
    modal.current.showModal()
    try {
      const {products}=await getValuationCatalogProducts()
      if(current!==seq.current)return
      setProducts(products)
      setMessage(products.length?'':'Catalogue unavailable. Please enter your own price.')
    }catch{setMessage('Catalogue unavailable. Please enter your own price.')}
  }
  async function select(item){
    const current=++seq.current
    setPrice(null)
    setMessage('Checking value…')
    setQuery(item.canonical_product_name)
    try{
      const {product}=await fetchEquipmentProductByKey(item.canonical_product_key)
      if(current!==seq.current)return
      const condition=({new:'Excellent',like_new:'Excellent',fair:'Fair',poor:'Poor'})[form.condition]||'Good'
      const result=calculateEquipmentProductValuation(product,{condition})
      if(!result.ok||!(result.estimated_mid>0))throw Error()
      setMessage(condition+' condition · '+formatValuationRange(result.estimated_low,result.estimated_high)+' estimated resale value')
      setPrice(result.estimated_mid)
    }catch{if(current===seq.current)setMessage('No estimate available. Try another model.')}
  }
  const matches=resolveValuationSearchMatches(products,query).matches.slice(0,5)
  return <>
    <button type="button" className="lens-value" onClick={open}><img src={trend} alt=""/><span>Value your equipment</span></button>
    <dialog className="lens-modal" ref={modal} aria-label="Equipment valuation" onClose={()=>{seq.current++}}>
      <h2>Find your model</h2>
      <input aria-label="Search models" value={query} onKeyDown={e=>{if(e.key==='Enter')e.preventDefault()}}
        onChange={e=>{seq.current++;setQuery(e.target.value);setPrice(null);setMessage('')}}/>
      {matches.map(item=><button type="button" key={item.canonical_product_key} onClick={()=>select(item)}>{item.canonical_product_name}</button>)}
      <p role="status">{message||(!matches.length?'Try a brand and model number.':'')}</p>
      {price && <button type="button" onClick={()=>{apply('price',String(price));modal.current.close()}}>Use £{price}</button>}
      <button type="button" onClick={()=>modal.current.close()}>Close</button>
    </dialog>
  </>
}
