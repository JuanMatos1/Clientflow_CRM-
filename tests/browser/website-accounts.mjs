// Disposable app only: PGLITE_DATA_DIR=memory://, CLIENTFLOW_DEV_INSTANCE=website-access, port 3100.
import assert from 'node:assert/strict';
const base=process.env.API_BASE_URL??'http://localhost:3100';
const selectorOnly=process.argv.includes('--login-selector-only');
if(!selectorOnly&&(process.env.INQUIRY_TEST_DISPOSABLE!=='true'||new URL(base).port!=='3100'))throw Error('Use the disposable app on port 3100.');
const browser='http://localhost:9391';
const target=await(await fetch(browser+'/json/new?about:blank',{method:'PUT'})).json();
const socket=new WebSocket(target.webSocketDebuggerUrl);
await new Promise((resolve,reject)=>{socket.onopen=resolve;socket.onerror=reject;});
let sequence=0;const pending=new Map();
socket.onmessage=event=>{const message=JSON.parse(event.data),op=pending.get(message.id);if(op){pending.delete(message.id);message.error?op.reject(Error(message.error.message)):op.resolve(message.result);}};
function send(method,params={}){return new Promise((resolve,reject)=>{const id=++sequence;const timer=setTimeout(()=>{pending.delete(id);reject(Error('CDP timeout: '+method));},60000);pending.set(id,{resolve:value=>{clearTimeout(timer);resolve(value);},reject:error=>{clearTimeout(timer);reject(error);}});socket.send(JSON.stringify({id,method,params}));});}
async function evaluate(expression){const result=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});assert.ok(!result.exceptionDetails,JSON.stringify(result.exceptionDetails));return result.result.value;}
async function until(expression){const end=Date.now()+60000;while(Date.now()<end){if(await evaluate(expression))return;await new Promise(r=>setTimeout(r,150));}throw Error('Timed out: '+expression+'\n'+await evaluate('document.body.innerText.slice(0,1800)'));}
async function navigate(path){await send('Page.navigate',{url:base+path});await until(`document.readyState==='complete'&&!!document.querySelector('main')&&location.pathname===${JSON.stringify(path.split('?')[0])}`);}
async function button(text){await until(`Array.from(document.querySelectorAll('button')).some(b=>b.textContent.trim().startsWith(${JSON.stringify(text)})&&!b.disabled&&Object.keys(b).some(k=>k.startsWith('__reactProps')))`);await evaluate(`Array.from(document.querySelectorAll('button')).find(b=>b.textContent.trim().startsWith(${JSON.stringify(text)})).click()`);}
async function ownerLogin(email){
 console.log('Checking '+email);
 await send('Network.clearBrowserCookies');await navigate('/login');await button('Business owner');
 await until(`!!document.querySelector('select[aria-label="Example website"]')`);
 assert.deepEqual(await evaluate(`Array.from(document.querySelector('select[aria-label="Example website"]').options).map(option=>option.textContent)`),['Golden Crumb Bakery','The Corner Chair','Bloom & Co. Salon','Northside Studio']);
 assert.equal(await evaluate(`document.querySelector('select[aria-label="Example website"]').value`),'bakery@clientflow.test');
 await evaluate(`(()=>{const select=document.querySelector('select[aria-label="Example website"]');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(select,${JSON.stringify(email)});select.dispatchEvent(new Event('change',{bubbles:true}));})()`);
 await button('Use test business owner');await button('Sign in as business owner');
 await until(`location.pathname==='/owner'&&!!document.querySelector('.owner-workspace-business')`);
}
try{
 await send('Page.enable');await send('Runtime.enable');await send('Network.enable');
 if(selectorOnly){
  await send('Network.clearBrowserCookies');await navigate('/login');await button('Business owner');
  await until(`!!document.querySelector('select[aria-label="Example website"]')`);
  assert.deepEqual(await evaluate(`Array.from(document.querySelector('select[aria-label="Example website"]').options).map(option=>option.textContent)`),['Golden Crumb Bakery','The Corner Chair','Bloom & Co. Salon','Northside Studio']);
  assert.equal(await evaluate(`document.querySelector('select[aria-label="Example website"]').value`),'bakery@clientflow.test');
  await button('Use test business owner');
  assert.equal(await evaluate(`document.querySelector('#email').value`),'bakery@clientflow.test');
  console.log('PASS example selector contains only four businesses and fills the selected website credentials');
 }else{
 let originalBusiness;
 for(const [kind,name] of [['bakery','Golden Crumb Bakery'],['barbershop','The Corner Chair'],['salon','Bloom & Co. Salon'],['contact','Northside Studio']]){
  await ownerLogin(kind+'@clientflow.test');
  assert.equal(await evaluate(`document.querySelector('.owner-workspace-business').textContent.trim()`),name);
  const edit=await evaluate(`Array.from(document.querySelectorAll('a')).find(a=>a.textContent.includes('Edit website')).getAttribute('href')`);
  originalBusiness=edit.split('/')[2];
  await navigate('/website?businessId='+originalBusiness);await until(`!!document.querySelector('.business-site')`);
  await navigate('/owner?businessId='+originalBusiness);
  console.log('PASS template login and website preview: '+kind);
 }
 assert.equal(await evaluate(`Array.from(document.querySelectorAll('a')).some(a=>a.textContent==='Create website')`),false);
 await navigate('/signup?option=standard');
 assert.equal(await evaluate(`document.querySelectorAll('input[type="password"],select[name="website_template"]').length`),0);
 console.log('PASS owners have request-only onboarding and no website creation control');
 await send('Network.clearBrowserCookies');await navigate('/login');await button('Use test developer');await button('Sign in as developer');await until(`location.pathname==='/'&&!!document.querySelector('#overview')`);
 await evaluate(`Array.from(document.querySelectorAll('a')).find(a=>a.textContent==='Create website').click()`);
 await until(`location.pathname==='/businesses/new'&&!!document.querySelector('form')`);
 console.log('PASS developer Create website opens client provisioning');
 }
}finally{socket.close();}
