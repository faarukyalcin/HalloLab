/* Original CEFR-oriented practice prompts; formative feedback, not a certified score. */
(function(root){'use strict';
const tasks={
 A1:[['a1-intro','Kendini tanıt','Stell dich kurz vor. Schreibe deinen Namen (oder einen erfundenen Namen), deinen Wohnort und eine Freizeitaktivität.',3],['a1-message','Kısa mesaj','Schreibe einer Freundin oder einem Freund: Du kommst heute später. Nenne eine Uhrzeit und entschuldige dich.',3],['a1-invite','Davet','Lade eine Person am Samstag zu einem Kaffee ein. Nenne Ort und Uhrzeit.',3]],
 A2:[['a2-invite','Davet ve yanıt','Schreibe eine E-Mail: Du kannst nicht zur Feier kommen. Erkläre warum, entschuldige dich und schlage einen anderen Termin vor.',5],['a2-travel','Seyahat deneyimi','Beschreibe eine Reise oder einen Ausflug: Wohin bist du gefahren, was hast du gemacht und wie war es?',5]],
 B1:[['b1-opinion','Görüş belirtme','Schreibe einen kurzen Forumsbeitrag zum Thema Lernen mit digitalen Medien. Nenne deine Meinung, einen Vorteil, einen Nachteil und ein Beispiel.',7],['b1-problem','Sorun çözme','Schreibe eine E-Mail an einen Sprachkursanbieter. Erkläre ein Problem, beschreibe die Folgen und bitte um eine Lösung.',7]],
 B2:[['b2-argument','Gerekçeli tartışma','Diskutiere Vor- und Nachteile flexibler Arbeitszeiten. Begründe deine Position, gehe auf ein Gegenargument ein und ziehe ein Fazit.',9]],
 C1:[['c1-analysis','Akademik değerlendirme','Verfasse eine strukturierte Stellungnahme zum Einsatz künstlicher Intelligenz im Bildungsbereich. Unterscheide Chancen, Risiken und Bedingungen eines verantwortungsvollen Einsatzes.',10]],
 C2:[['c2-register','Üslup ve hedef kitle','Verfasse eine differenzierte Stellungnahme zu einem Konflikt zwischen individueller Freiheit und gesellschaftlicher Verantwortung. Nutze präzise, adressatengerechte Sprache und berücksichtige Gegenpositionen.',12]]
};
const dimensions={task:'Görevin yerine getirilmesi',clarity:'Anlaşılırlık ve bağdaşıklık',grammar:'Dil bilgisi',vocabulary:'Kelime kullanımı'};
function choose(level,previous){const rows=tasks[level]||tasks.A1,i=rows.findIndex(r=>r[0]===previous),[id,title,prompt,sentences]=rows[(i+1)%rows.length];return {id,title,prompt,sentences,level:tasks[level]?level:'A1'}}
function validate(report){
 if(!report||typeof report.feedbackTr!=='string'||!report.feedbackTr.trim()||!report.criteria||typeof report.criteria!=='object')return null;
 const criteria={};for(const key of Object.keys(dimensions)){const r=report.criteria[key];if(!r||!Number.isInteger(r.rating)||r.rating<0||r.rating>3||typeof r.reason!=='string'||!r.reason.trim())return null;criteria[key]={rating:r.rating,reason:r.reason.trim().slice(0,350)}}
 const arr=v=>Array.isArray(v)?v.filter(x=>typeof x==='string'&&x.trim()).slice(0,5).map(x=>x.trim().slice(0,350)):[];
 return {feedback:report.feedbackTr.trim().slice(0,1000),criteria,strengths:arr(report.strengths),corrections:arr(report.corrections),next:arr(report.next)};
}
function text(value){return String(value||'').trim().slice(0,1100)}
const api={choose,validate,text,dimensions};root.MayaWriting=api;if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
