// Synthetic browser test. No requests reach DRUG or any provider.
const {chromium}=require('playwright')
const fs=require('node:fs'),assert=require('node:assert/strict')
;(async()=>{
 const browser=await chromium.launch({executablePath:'/usr/bin/google-chrome'})
 try{
  const ctx=await browser.newContext({locale:'ru-RU',serviceWorkers:'block',viewport:{width:390,height:844}})
  const p=await ctx.newPage()
  p.setDefaultTimeout(5000)
  let sends=0
  let mode='done'
  const history=[]
  p.on('pageerror',e=>console.log('pageerror',e.message))
  await p.route('**/*',route=>{
   const url=new URL(route.request().url())
   if(url.origin!=='https://adam.invalid')return route.abort()
   const path=url.pathname
   if(path==='/chat')return route.fulfill({path:'dist/index.html'})
   if(path.startsWith('/assets/')&&fs.existsSync('dist'+path))return route.fulfill({path:'dist'+path})
   if(path==='/adam/active')return route.fulfill({json:{conversation_id:'demo',messages:history}})
   if(path==='/adam/rooms')return route.fulfill({json:{rooms:[]}})
   if(path==='/adam/chat/stream'){
    sends++
    if(mode==='accepted'){
     history.push({id:'second',role:'user',content:'Принято без ответа'})
     return route.fulfill({status:200,body:''})
    }
    if(mode==='lost')return route.abort('connectionreset')
    if(mode==='partial')return route.fulfill({contentType:'text/event-stream',body:'data: {"type":"delta","text":"Частичный ответ"}\r\n\r\n'})
    if(mode==='stop')return new Promise(resolve=>setTimeout(()=>resolve(route.fulfill({body:''})),900))
    return route.fulfill({contentType:'text/event-stream',body:'data: {"type":"delta","text":"Ответ стенда"}\n\ndata: {"type":"done","message_id":"demo"}\n\n'})
   }
   return route.fulfill({status:503,json:{detail:'offline'}})
  })
  await p.goto('https://adam.invalid/chat')
  const area=p.locator('.comp textarea')
  await area.fill('Проверка стенда')
  await ctx.setOffline(true)
  await p.getByText(/Нет сети/).first().waitFor()
  await area.press('Control+Enter')
  assert.equal(await area.inputValue(),'Проверка стенда')
  assert.equal(sends,0)
  await ctx.setOffline(false)
  await p.getByText(/Нет сети/).first().waitFor({state:'hidden'})
  assert.equal(sends,0)
  await area.press('Control+Enter')
  await p.getByText('Ответ стенда',{exact:true}).first().waitFor()
  assert.equal(sends,1)
  console.log('offline draft OK; manual retry: 1; synthetic answer rendered')
  const submit=async text=>{
    await area.fill(text)
    await area.press('Control+Enter')
  }
  const broken=p.getByText('Связь оборвалась на полуслове',{exact:true})
  const refresh=async()=>{
    await broken.waitFor()
    await p.locator('.warn button').last().click()
    await broken.waitFor({state:'hidden'})
    await p.waitForFunction(()=>document.querySelector('.comp textarea')?.disabled===false)
  }
  mode='accepted'
  await submit('Принято без ответа')
  await refresh()
  assert.equal(await area.inputValue(),'')
  assert.equal(sends,2)
  mode='lost'
  await submit('Восстановить черновик')
  await refresh()
  assert.equal(await area.inputValue(),'Восстановить черновик')
  assert.equal(sends,3)
  mode='partial'
  await submit('Потеря конца')
  await broken.waitFor()
  await p.getByText('Частичный ответ',{exact:true}).first().waitFor()
  assert.equal(sends,4)
  mode='stop'
  await submit('Остановить')
  await p.locator('.comp button.btn--quiet').click()
  await p.waitForTimeout(1300)
  assert.equal(sends,5)
  assert.equal(await broken.count(),0)
  console.log('accepted, lost, truncated CRLF and abort OK; 5 manual submits, 5 POSTs')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
