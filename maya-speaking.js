/* Controlled role-play tasks. Completion is self-report, never a pronunciation or CEFR score. */
(function(root){'use strict';
const tasks={
A1:[['cafe','Kafede sipariş','Garson','Bir içecek iste; fiyatı sor; teşekkür et.','Guten Tag! Was möchten Sie trinken?'],['intro','Tanışma','Yeni tanıştığın kişi','Kendini tanıt; karşı tarafa adı ve nereli olduğu hakkında soru sor.','Hallo! Wie heißt du?']],
A2:[['travel','Tren yolculuğu','Bilet gişesi görevlisi','Gideceğin yeri söyle; saat ve aktarmayı sor; uygun bileti seç.','Guten Tag, wohin möchten Sie fahren?'],['plans','Hafta sonu planı','Arkadaş','Bir plan öner; saat ve yer konusunda anlaş; alternatif sun.','Was wollen wir am Wochenende machen?']],
B1:[['problem','Sorunu çöz','Kurs görevlisi','Sorunu anlat; nedenini açıkla; uygun çözümü müzakere et.','Guten Tag, wie kann ich Ihnen helfen?']],
B2:[['interview','İş görüşmesi','İşe alım görevlisi','Deneyimini anlat; gerekçeli örnek ver; işle ilgili soru sor.','Warum interessieren Sie sich für diese Stelle?']],
C1:[['discussion','Akademik tartışma','Seminer katılımcısı','Görüşünü gerekçelendir; karşı argümana yanıt ver; ortak sonuç üret.','Welche Chancen und Grenzen sehen Sie beim digitalen Lernen?']],
C2:[['negotiation','İleri düzey müzakere','Proje ortağı','Çıkar çatışmasını nüanslı ifade et; uzlaşma üret; uygun üslubu koru.','Unsere Vorstellungen gehen auseinander. Wie können wir einen tragfähigen Kompromiss finden?']]
};
function choose(level,previous){const rows=tasks[level]||tasks.A1,i=rows.findIndex(r=>r[0]===previous),[id,title,role,objective,opening]=rows[(i+1)%rows.length];return {id,title,role,objective,opening,level:tasks[level]?level:'A1'}}
const api={choose};root.MayaSpeaking=api;if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
