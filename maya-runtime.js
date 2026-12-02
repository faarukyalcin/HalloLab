'use strict';
if('serviceWorker' in navigator && window.isSecureContext){
  window.addEventListener('load',()=>navigator.serviceWorker.register('./maya-sw.js').catch(e=>console.warn('Maya cache:',e.name)),{once:true});
}
