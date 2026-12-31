/* what phone/ui/plan.js (Android) may ask of the engine about the plans; put inside the engine's block by phone/newui.py */
window.hsVP={shop:function(){ return vipShop(); },play:function(){ return GPLAY; },on:function(){ return vipOn(); },vip:function(){ return S.vip||{}; },left:function(){ return vipLeft(); },
  free:function(n){ return khoIsFree(n); },ask:function(n){ return khoAsk(n); },voice:function(){ return voiceLock(); },canBuy:function(){ return !!S.vipCanBuy; },
  plans:function(){ return vipPlanList().map(function(x,i){ return {i:i,name:x.name,days:x.days,amount:x.amount||0,cau:x.cau||0,perks:(Array.isArray(x.perks)?x.perks:[]).filter(function(p){ return !vipPayPerk(p); })}; }).filter(function(x){ return x.amount>0; }); },
  combos:function(){ var kept=swOn()&&!S.sw.trial&&!S.sw.old&&!S.sw.until; return kept?[]:comboList().map(function(x,i){ return {i:i,days:x.days,amount:x.amount,was:x.was||0}; }); },
  sw:function(){ return S.swPlan&&S.swPlan.amount?{amount:S.swPlan.amount,days:S.swPlan.days,on:swOn(),trial:!!S.sw.trial,left:swOn()?swLeftTx():'',per:swForever()?'vĩnh viễn':swPer()}:null; },
  swLocked:function(){ return swLocked(); },swTry:function(){ return !swOn()&&!S.swTrialUsed&&!!S.swPlan; },vipTry:function(){ vipTrialUi(); var b=$('hsVipTrialBox'); return !!b&&!b.hidden; },
  money:function(n){ return vipMoney(n); },dur:function(d){ return pvDur(d); },load:function(){ vipPlansLoad(); },order:function(){ return !!S.vipOrder&&!!$('hsVipPay')&&!$('hsVipPay').hidden; },
  buy:function(k,i){ if(k==='v'){ S.vipPlan=i; save('vipplan',i); vipPlansUi(); vipRegister(''); } else if(k==='c'){ S.comboSel=i; save('combosel',i); comboUi(); vipRegister('combo'); } else vipRegister('sw'); },
  tryVip:function(){ vipTrial(); },trySw:function(){ swTrial(); },code:function(c){ vipCheck(c,true); },hint:function(){ vipHint(); }};
