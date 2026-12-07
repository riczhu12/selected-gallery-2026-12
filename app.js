(() => {
  'use strict';
  const config = window.GALLERY_CONFIG;
  const $ = id => document.getElementById(id);
  const photoMap = new Map(config.photos.map(photo => [photo.id, photo]));
  const byDate = config.photos.map(photo => photo.id);
  const urls = new Map();
  let key = null;
  let order = [...byDate];
  let current = 0;
  let touchX = null;
  const base64 = value => Uint8Array.from(atob(value), c => c.charCodeAt(0));
  const file = (id, kind) => `${config.assetBase}/${id}-${kind}.bin`;
  const validOrder = value => Array.isArray(value) && value.length === byDate.length && new Set(value).size === byDate.length && value.every(id => photoMap.has(id));
  async function derive(password) {
    const material = await crypto.subtle.importKey('raw',new TextEncoder().encode(password),'PBKDF2',false,['deriveKey']);
    return crypto.subtle.deriveKey({name:'PBKDF2',salt:base64(config.salt),iterations:config.iterations,hash:'SHA-256'},material,{name:'AES-GCM',length:256},false,['decrypt']);
  }
  async function decrypt(path) {
    const response = await fetch(path,{cache:'no-cache'});
    if (!response.ok) throw new Error('照片下载失败');
    const bytes = new Uint8Array(await response.arrayBuffer());
    return crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.slice(0,12)},key,bytes.slice(12));
  }
  async function imageUrl(id,kind) {
    const cacheKey = `${id}-${kind}`;
    if (urls.has(cacheKey)) return urls.get(cacheKey);
    const data = await decrypt(file(id,kind));
    const url = URL.createObjectURL(new Blob([data],{type:'image/jpeg'}));
    urls.set(cacheKey,url);
    return url;
  }
  async function loadOrder() {
    try {
      const response = await fetch(`order.json?t=${Date.now()}`,{cache:'no-store'});
      if (!response.ok) return;
      const saved = await response.json();
      if (validOrder(saved)) order = saved;
    } catch { /* Keep modified-date order if GitHub is briefly unavailable. */ }
  }
  function draw() {
    const grid = $('grid');
    grid.replaceChildren();
    order.forEach((id,index) => {
      const tile = document.createElement('button');
      tile.type = 'button'; tile.className = 'tile'; tile.setAttribute('aria-label',`查看第 ${index+1} 张照片`);
      const image = document.createElement('img'); image.alt = `第 ${index+1} 张照片`; image.loading = 'lazy'; image.draggable = false;
      const label = document.createElement('span'); label.textContent = `${index+1} · ${new Date(photoMap.get(id).modifiedTime).toLocaleDateString('zh-CN',{timeZone:'Asia/Tokyo'})}`;
      tile.append(image,label); tile.addEventListener('click',()=>open(id)); grid.append(tile);
      imageUrl(id,'thumb').then(url=>image.src=url).catch(()=>{image.alt=`第 ${index+1} 张照片加载失败`});
    });
    $('count').textContent = `${order.length} 张照片`;
  }
  async function show() {
    const id = order[current];
    $('caption').textContent = `${current+1} / ${order.length}`;
    $('full').removeAttribute('src');
    try {
      const url = await imageUrl(id,'full');
      if (!$('viewer').hidden && order[current]===id) { $('full').src=url; $('full').alt=`第 ${current+1} 张照片`; }
    } catch { $('caption').textContent = '照片加载失败，请重试'; }
  }
  function open(id) { current=order.indexOf(id); $('viewer').hidden=false; document.body.style.overflow='hidden'; show(); $('close').focus(); }
  function close() { $('viewer').hidden=true; document.body.style.overflow=''; $('full').removeAttribute('src'); }
  function step(amount) { current=(current+amount+order.length)%order.length; show(); }
  $('unlock-form').addEventListener('submit',async event=>{
    event.preventDefault(); $('status').textContent='正在验证口令…'; $('unlock').disabled=true;
    try {
      key=await derive($('password').value);
      const check=await decrypt(`${config.assetBase}/check.bin`);
      if (new TextDecoder().decode(check)!=='selected-photo-gallery-v1') throw new Error('口令不正确');
      await loadOrder();
      $('password').value=''; $('lock').hidden=true; $('album').hidden=false; draw();
    } catch { key=null; $('status').textContent='口令不正确，或网络暂时无法读取相册。'; $('unlock').disabled=false; }
  });
  $('close').addEventListener('click',close); $('prev').addEventListener('click',()=>step(-1)); $('next').addEventListener('click',()=>step(1));
  $('viewer').addEventListener('click',event=>{if(event.target===$('viewer'))close()});
  $('viewer').addEventListener('touchstart',event=>{touchX=event.touches[0]?.clientX??null},{passive:true});
  $('viewer').addEventListener('touchend',event=>{if(touchX===null)return;const delta=(event.changedTouches[0]?.clientX??touchX)-touchX;if(Math.abs(delta)>55)step(delta<0?1:-1);touchX=null},{passive:true});
  document.addEventListener('keydown',event=>{if($('viewer').hidden)return;if(event.key==='Escape')close();if(event.key==='ArrowLeft')step(-1);if(event.key==='ArrowRight')step(1)});
  window.addEventListener('pagehide',()=>{for(const url of urls.values())URL.revokeObjectURL(url)});
})();
