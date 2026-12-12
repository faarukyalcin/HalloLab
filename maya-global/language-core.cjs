/* Maya Global: experimental language contracts, not production publication controls. */
(function(root){
const core=(function createLanguageCore(){
  "use strict";
  const catalog=[
    ["de","Deutsch","Latn",1,"legacy"],["en","English","Latn",1],["tr","Türkçe","Latn",1],["fr","Français","Latn",1],["es","Español","Latn",1],["it","Italiano","Latn",1],
    ["ru","Русский","Cyrl",2],["pt","Português","Latn",2],["ar","العربية","Arab",2],["ja","日本語","Jpan",2],["ko","한국어","Kore",2],["zh-Hans","简体中文","Hans",2],["zh-Hant","繁體中文","Hant",2],
    ["hi","हिन्दी","Deva",3],["pl","Polski","Latn",3],["el","Ελληνικά","Grek",3],["sv","Svenska","Latn",3],["uk","Українська","Cyrl",3],["nl","Nederlands","Latn",3],["id","Bahasa Indonesia","Latn",3],["fa","فارسی","Arab",3]
  ];
  const languages=Object.freeze(Object.fromEntries(catalog.map(([tag,name,script,wave,status="planned"])=>[tag,Object.freeze({tag,name,script,wave,status,direction:script==="Arab"?"rtl":"ltr",globalReady:false})])));
  const levels=Object.freeze(["pre-A1","A1","A2","B1","B2","C1","C2"]);
  const goals=Object.freeze(["general","conversation","exam","work","travel","academic","relocation"]);
  function canonicalTag(value){
    if(typeof value!=="string"||value.length>64||!value.trim())throw new TypeError("Invalid language tag");
    const tag=Intl.getCanonicalLocales(value.trim())[0];
    if(!tag)throw new TypeError("Invalid language tag");
    return tag;
  }
  function getLanguage(value){
    const tag=canonicalTag(value);
    if(!Object.hasOwn(languages,tag))throw new RangeError("Language not in catalog: "+tag);
    return languages[tag];
  }
  function validateProfile(input){
    if(!input||typeof input!=="object"||Array.isArray(input))throw new TypeError("Invalid profile");
    const uiLanguage=getLanguage(input.uiLanguage).tag;
    const explanationLanguage=getLanguage(input.explanationLanguage).tag;
    const targetLanguage=getLanguage(input.targetLanguage).tag;
    if(explanationLanguage===targetLanguage)throw new RangeError("Choose a different explanation language");
    if(!levels.includes(input.level))throw new RangeError("Unknown learning level");
    if(!goals.includes(input.goal))throw new RangeError("Unknown learning goal");
    return Object.freeze({schemaVersion:1,uiLanguage,explanationLanguage,targetLanguage,level:input.level,goal:input.goal});
  }
  function progressKey(targetLanguage){return "maya-progress-v1-"+getLanguage(targetLanguage).tag.toLowerCase();}
  function teachingLedgerKey(targetLanguage){return "maya-ledger-v1-"+getLanguage(targetLanguage).tag.toLowerCase();}
  function courseId(explanationLanguage,targetLanguage){
    const a=getLanguage(explanationLanguage).tag,b=getLanguage(targetLanguage).tag;
    if(a===b)throw new RangeError("Course languages must differ");
    return a+"~"+b;
  }
  function legacyGermanProfile(level="A1"){
    return validateProfile({uiLanguage:"tr",explanationLanguage:"tr",targetLanguage:"de",level,goal:"general"});
  }
  function globalCourseAvailable(profile,verifiedCourses=[]){
    const p=validateProfile(profile);
    const id=courseId(p.explanationLanguage,p.targetLanguage);
    // Candidate checks never treat catalog membership as publication approval.
    return Array.isArray(verifiedCourses)&&verifiedCourses.some(c=>c&&c.id===id&&c.curriculumApproved===true&&c.contentApproved===true&&c.localeApproved===true&&c.integrationApproved===true);
  }
  return Object.freeze({languages,levels,goals,canonicalTag,getLanguage,validateProfile,progressKey,teachingLedgerKey,courseId,legacyGermanProfile,globalCourseAvailable});
})();
if(typeof module!=='undefined'&&module.exports)module.exports=core;
else root.MayaGlobalLanguages=core;
})(typeof window!=='undefined'?window:globalThis);
