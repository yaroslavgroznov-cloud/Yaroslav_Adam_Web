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
  p.on('pageerror',e=>console.log('pageerror',e.message))
  await p.route('**/*',route=>{
   const url=new URL(route.request().url())
   if(url.origin!=='https://adam.invalid')return route.abort()
   const path=url.pathname
   if(path==='/chat')return route.fulfill({path:'dist/index.html'})
   if(path.startsWith('/assets/')&&fs.existsSync('dist'+path))return route.fulfill({path:'dist'+path})
   if(path==='/adam/active')return route.fulfill({json:{conversation_id:'demo',messages:[]}})
   if(path==='/adam/rooms')return route.fulfill({json:{rooms:[]}})
   if(path==='/adam/chat/stream'){
    sends++
    return route.fulfill({contentType:'text/event-stream',body:'data: {"type":"delta","text":"Ответ стенда"}\n\ndata: {"type":"done","message_id":"demo"}\n\n'})
   }
   return route.fulfill({status:503,json:{detail:'offline'}})
  })
  await p.goto('https://adam.invalid/chat')
  const area=p.locator('textarea').first()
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
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
