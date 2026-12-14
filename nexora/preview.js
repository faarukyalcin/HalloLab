"use strict";window.NexoraPreview=function(id){
const make=(tag,text)=>{const n=document.createElement(tag);if(text)n.textContent=text;return n};
const panel=make("section");panel.className="preview";panel.append(make("h3","Tarayıcı aracı · bağımsız önizleme"));
const input=make("textarea");input.rows=6;input.maxLength=12000;
const out=make("pre");out.setAttribute("aria-live","polite");
function btn(label,action){const b=make("button",label);b.type="button";b.className="action";b.addEventListener("click",action);return b}
function exportText(name,text){const u=URL.createObjectURL(new Blob([text],{type:"text/plain;charset=utf-8"}));const a=make("a");a.href=u;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),1000)}
const config={notes:["Notlarını yaz veya yapıştır","Notları dışa aktar"],business:["Müşteri sorusu veya ürün bilgisi","Yanıt taslağı oluştur"],agent:["Görevleri satır satır yaz","Kontrol listesi oluştur"],studio:["Sahneleri satır satır yaz","Sahne planı oluştur"],workspace:["Proje görevlerini satır satır yaz","Görev panosu oluştur"],voice:["Seslendirilecek metni yaz","Seslendir"]}[id];if(!config)return panel;
input.placeholder=config[0];input.setAttribute("aria-label",config[0]);panel.append(input);
if(id==="voice"){const lang=make("select");for(const [v,l] of [["tr-TR","Türkçe"],["en-US","English"],["de-DE","Deutsch"]]){const o=make("option",l);o.value=v;lang.append(o)}lang.setAttribute("aria-label","Ses dili");panel.append(lang,btn("Seslendir",()=>{if(!("speechSynthesis" in window)){out.textContent="Tarayıcı seslendirmeyi desteklemiyor.";return}if(!input.value.trim())return;const u=new SpeechSynthesisUtterance(input.value);u.lang=lang.value;window.speechSynthesis.cancel();window.speechSynthesis.speak(u)}),btn("Durdur",()=>{if("speechSynthesis" in window)window.speechSynthesis.cancel()}));}
else if(id==="notes"){panel.append(btn(config[1],()=>exportText("nexora-notlar.txt",input.value)));}
else if(id==="business"){panel.append(btn(config[1],()=>{out.textContent="Merhaba, ilginiz için teşekkür ederiz. Sorunuz hakkında size yardımcı olmak isteriz. "+input.value.trim()+"\nDetayları birlikte netleştirebiliriz. İyi günler!";}));}
else {panel.append(btn(config[1],()=>{const lines=input.value.split(/\r?\n/).map(s=>s.trim()).filter(Boolean);out.replaceChildren();lines.forEach((s,i)=>{const line=make("div");if(id!=="studio"){const check=make("input");check.type="checkbox";check.setAttribute("aria-label",s);line.append(check)}line.append(document.createTextNode((id==="studio"?"Sahne "+(i+1)+": ":" ")+s));out.append(line)})}));}
panel.append(out);panel.append(make("p","Veriler sunucuya gönderilmez veya kalıcı olarak kaydedilmez. Bu araç kaynak uygulamanın tam sürümü değildir."));return panel;
};