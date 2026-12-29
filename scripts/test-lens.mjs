import assert from 'node:assert/strict'
import {createLensHandler} from '../api/lens.js'
const env={LENS_SECRET:'z'.repeat(64),LENS_ORIGIN:'https://lens.invalid'}
const req={method:'POST',headers:{authorization:'Bearer seller-token'},body:{files:['AAAA'],seller:'spoof',notes:'sensitive'}}
const verify=async jwt=>{
  assert.equal(jwt,'seller-token')
  return {data:{user:{id:'correct-user'}}}
}
let sent=0
const send=async (url,options)=>{
  sent++
  assert.equal(url,env.LENS_ORIGIN+'/identify')
  assert.deepEqual(JSON.parse(options.body),{files:['AAAA']})
  assert(!/seller-token|correct-user|sensitive|spoof/.test(JSON.stringify(options)))
  assert.match(options.headers['X-Lens-User'],/^[0-9a-f]{36}$/)
  return Response.json({type:'rower',brand:'',groups:{},debug:'private'})
}
async function check(code,request={},deps={}){
  const res={setHeader(k,v){assert.equal(v,'private, no-store')},status(c){assert.equal(c,code);return this},json(v){return v}}
  return createLensHandler({env,verify,send,...deps})({...req,...request},res)
}
await check(503,{},{env:{}})
await check(405,{method:'GET'})
await check(401,{headers:{}})
await check(401,{},{verify:async()=>({error:true})})
await check(401,{},{verify:async()=>({data:{user:{id:'anon',is_anonymous:true}}})})
for(const files of [[],null,Array(9).fill('abc'),[1],['a'.repeat(750001)],Array(8).fill('a'.repeat(500000))]){
  await check(400,{body:{files}})
}
await check(503,{},{send:async()=>{throw Error('timeout')}})
await check(429,{},{send:async()=>new Response('',{status:429})})
assert.equal(sent,0)
assert.deepEqual(await check(200),{type:'rower',brand:'',groups:{}})
assert.equal(sent,1)
env.LENS_ORIGIN+=':10000'
await check(200)
env.LENS_ORIGIN='https://lens.invalid:8447'
await check(503)
console.log('PASS Lens proxy authentication, isolation, size limits, throttling and failure handling')
