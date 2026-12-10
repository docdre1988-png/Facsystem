/* global document, innerWidth, getComputedStyle */
import {chromium} from '@playwright/test';
const browser=await chromium.launch({channel:'chrome',headless:true});
try{
 const page=await browser.newPage({viewport:{width:1440,height:1000}});
 await page.goto('http://127.0.0.1:5173/');await page.locator('.restaurant-logo').waitFor();await page.waitForTimeout(1200);
 await page.screenshot({path:'docs/screenshots/login-desktop.png',fullPage:true});
 console.log('Desktop logo loaded:',await page.locator('.restaurant-logo').evaluate(img=>img.complete&&img.naturalWidth>0));
 await page.setViewportSize({width:390,height:844});await page.screenshot({path:'docs/screenshots/login-mobile.png',fullPage:true});
 console.log('Mobile fits:',await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await page.emulateMedia({reducedMotion:'reduce'});
 console.log('Reduced motion:',await page.locator('.restaurant-logo').evaluate(el=>getComputedStyle(el).animationName));
}finally{await browser.close();}
