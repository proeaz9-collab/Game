// Export the browser game's own briefing canvases, without changing any game files.
const { chromium } = require("playwright");
const fs = require("node:fs"), path = require("node:path");
(async () => {
 const opts = process.env.CHROME ? {executablePath:process.env.CHROME} : {};
 if(process.env.CHROMIUM_MODULE){
  const bin=(await import(process.env.CHROMIUM_MODULE)).default;
  opts.executablePath=await bin.executablePath(); opts.args=bin.args;
 }
 const browser=await chromium.launch(opts);
 try{
  const p=await browser.newPage({viewport:{width:1280,height:720}});
  await p.route("http://game.local/**",route=>{
   const url=new URL(route.request().url());
   const file=path.resolve(__dirname,"..","."+url.pathname);
   return route.fulfill({path:url.pathname==='/'?path.resolve(__dirname,'../index.html'):file});
  });
  await p.goto("http://game.local/");
  await p.waitForSelector("#m-list button",{timeout:120000});
  const maps=await p.evaluate(()=>[...document.querySelectorAll('#m-list button')].map(btn=>{
   btn.click();return document.querySelector('#b-map').toDataURL().split(',')[1]
  }));
  fs.mkdirSync("capture",{recursive:true});
  maps.forEach((data,i)=>fs.writeFileSync("capture/"+(i+1)+".png",Buffer.from(data,"base64")));
  await p.evaluate(()=>{document.querySelector('#m-list button').click();document.querySelector('#menu').style.visibility='hidden'});
  await p.screenshot({path:'capture/sky.png',timeout:120000});
 }finally{await browser.close()}
})()
