const fs=require('fs');
(async()=>{
const tabs=await (await fetch('http://127.0.0.1:9532/json')).json()
const ws=new WebSocket((await (await fetch('http://127.0.0.1:9532/json/new',{method:'PUT'})).json()).webSocketDebuggerUrl)
await new Promise(r=>ws.onopen=r)
let n=0,p={},turns=[]
function call(method,params={}){return new Promise(r=>{p[++n]=r;ws.send(JSON.stringify({method,params,id:n}))})}
const dishes=require('../data/dishes.json').filter(d=>require('./dish-image-map.json')[d.name.toLowerCase()]).slice(0,5).map(d=>({...d,price_paise:d.price*100,eta_minutes:25}))
const restaurants=require('../data/restaurants.json').map(r=>({...r,is_open:true}))
const data={session:{has_session:true,chat_scope:'test'},profile:{city:'Bangalore',diet:'any',allergens:[],budget_paise:null},cart:{items:[],total_paise:0,subtotal_paise:0},orders:[]}
ws.onmessage=e=>{
const {id,method,params}=JSON.parse(e.data)
if(id)p[id](JSON.parse(e.data).result)
if(method==='Fetch.requestPaused')call('Fetch.fulfillRequest',{requestId:params.requestId,responseCode:200,responseHeaders:[{name:'Content-Type',value:'application/json'}],body:Buffer.from(JSON.stringify(data[params.request.url.split('/').pop()]||[])).toString('base64')})
}
await call('Page.enable')
await call('Fetch.enable',{patterns:[{urlPattern:'*/api/genie/*'}]})
const ev=async expression=>(await call('Runtime.evaluate',{expression,returnByValue:true}))?.result?.value
const pause=ms=>new Promise(r=>setTimeout(r,ms))
for(const width of [320,360,390,430,1440]){
await call('Emulation.setDeviceMetricsOverride',{width,height:800,deviceScaleFactor:1,mobile:true})
for(const state of ['home','chat','cards','comparison','cart','profile']){
if(['home','chat','comparison'].includes(state)){
turns=state==='home'?[]:[{message:'Find me a dosa',reply:{dishes,restaurants:restaurants.slice(0,5),assistant_response:'Here are my picks for you.',comparison:state==='comparison'?dishes.slice(0,2):[]}}]
await call('Page.addScriptToEvaluateOnNewDocument',{source:'{const get=Storage.prototype.getItem;Storage.prototype.getItem=function(k){return k==="twiggy-chat"?'+JSON.stringify(JSON.stringify({scope:'test',turns,threads:[]}))+':get.call(this,k)}}'})
await call('Page.navigate',{url:'http://localhost:3145/preview9532'})
await pause(650);console.log(await ev('sessionStorage.getItem("twiggy-chat")?.slice(0,80)'));await ev("window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}))")
for(let i=0;i<15&&!await ev('!!document.querySelector(".bottom-nav")');i++)await pause(200)
await ev('document.querySelector("dialog[open]")?.close()')
}
if(state==='cards')await ev('document.querySelector(".dish-card")?.scrollIntoView()')
if(state==='comparison')await ev('document.querySelector(".comparison")?.scrollIntoView()')
if(state==='cart'||state==='profile')await ev('document.querySelector(".bottom-nav").children['+(state==='cart'?1:3)+'].click()')
await pause(350)
console.log(width,state,await ev('document.body.innerText.slice(0,45)'),await ev('document.querySelector(".chat-scroll")?.scrollWidth'))
fs.writeFileSync(process.argv[2]+width+state+'.png',Buffer.from((await call('Page.captureScreenshot')).data,'base64'))
}
}
ws.close()
})()
