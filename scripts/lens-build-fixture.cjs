const {createServer}=require('node:http'),{spawn}=require('node:child_process')
const server=createServer((req,res)=>{
if(req.method!=='GET'){res.writeHead(405);res.end();return}
const products=[{brand:'Technogym',canonical_product_key:'technogym-test',canonical_product_name:'Test treadmill',equipment_type:'Treadmill',status:'approved',id:'00000000-0000-4000-8000-000000000003'}]
res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify(req.url.startsWith('/rest/v1/equipment_products?')?products:[]))
})
server.listen(0,'127.0.0.1',()=>{
const child=spawn('npm run build',{shell:true,stdio:'inherit',env:{...process.env,VITE_SUPABASE_URL:'http://127.0.0.1:'+server.address().port,VITE_SUPABASE_ANON_KEY:'local-test-only'}})
child.on('exit',code=>{server.close();process.exitCode=code})
})
