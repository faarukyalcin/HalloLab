/* Evidence-based topic hypotheses; never infers a cognitive cause from one wrong answer. */
(function(root){'use strict';
const taxonomy={
 'de:a1-articles':['article','Artikel ve isim cinsiyeti','İsmi artikeliyle hatırla; der/die/das ayrımı için yeni örnek çöz.'],
 'de:a1-acc':['case','Nominativ / Akkusativ','Özne ile nesneyi ayır; eril artikeli yeni cümlede kullan.'],
 'de:a1-present':['verb','Düzenli fiil çekimi','Özneyi belirle, fiil köküne uygun şahıs ekini getir.'],
 'de:a1-sein':['verb','Sein ve haben','Özneye göre sein/haben biçimlerini farklı örneklerde karşılaştır.'],
 'de:a1-wordorder':['word_order','Cümle dizilimi','Bildirme ve soru cümlesinde çekimli fiilin yerini karşılaştır.'],
 'de:a1-separable':['word_order','Ayrılabilen fiiller','Çekimli fiili ve ayrılan ön eki yeni bir cümlede doğru konuma koy.'],
 'de:a1-negation':['negation','Olumsuzluk','İsim ve sıfat/fiil olumsuzluğunda kein ve nicht ayrımını uygula.'],
 'de:a1-modal':['verb','Modal fiiller','Modal fiili özneye göre çek ve asıl fiilin mastarını sona yerleştir.'],
 'de:a1-pronouns':['pronouns','Kişi zamirleri','Tekil, çoğul ve resmî hitabı farklı kişilerle karşılaştır.'],
 'de:a1-listen':['listening','Dinlediğini anlama','Yeni kısa ses kaydında saat, kişi veya nesne bilgisini seç.'],
 'de:a1-read':['reading','Okuduğunu anlama','Yeni kısa ilanda aranan bilgiyi işaretle.'],
 'de:a1-vocab':['vocabulary','Temel kelime bilgisi','Anlamı görmeden Almancasını, varsa artikeliyle hatırla.']
};
function diagnose(topics=[]){
 return topics.filter(t=>t&&Number(t.independent)>=3&&Number(t.recentIndependentWrong)>=2).map(t=>{
 const info=taxonomy[t.nodeId]||['topic',String(t.topic||'Konu'), 'Aynı beceriyi farklı ve yardımsız bir örnekte kontrol et.'];
 return {nodeId:t.nodeId||null,topic:String(t.topic||''),level:t.level,skill:t.skill,category:info[0],label:info[1],advice:info[2],observations:Number(t.independent),recentWrong:Number(t.recentIndependentWrong),accuracy:t.independentAccuracy,confidence:'hypothesis'};
 }).sort((a,b)=>b.recentWrong-a.recentWrong||(a.accuracy??100)-(b.accuracy??100)).slice(0,6);
}
const api={diagnose};root.MayaDiagnosis=api;if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
