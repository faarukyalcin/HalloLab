"use strict";
const fs=require("node:fs"),path=require("node:path"),cp=require("node:child_process");
const catalog=require("./products.json");
const root=path.join(__dirname,"upstream-worktrees");
const git=(args,cwd)=>cp.execFileSync("git",args,{cwd,stdio:"inherit"});
fs.mkdirSync(root,{recursive:true});
for(const p of catalog.products){
 if(!p.revision||!p.license)continue;
 if(!/^[a-z]+$/.test(p.id)||!/^https:\/\/github\.com\/[\w.-]+\/[\w.-]+$/.test(p.upstream)||! /^[a-f0-9]{40}$/.test(p.revision))throw Error("Invalid source lock");
 const dest=path.join(root,p.id);
 if(fs.existsSync(dest)){console.log("Existing checkout left untouched:",p.id);continue;}
 git(["clone","--no-checkout","--",p.upstream,dest],root);
 git(["checkout","--detach",p.revision],dest);
 fs.writeFileSync(path.join(dest,"NEXORA-BRAND.json"),JSON.stringify({name:p.name,accent:p.accent,original:p.upstream,revision:p.revision,license:p.license},null,2)+"\n",{flag:"wx"});
 console.log("Imported pinned source:",p.name);
}
