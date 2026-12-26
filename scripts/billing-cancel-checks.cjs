// Cancel (founder 2026-12-26): a plan whose payment failed ends now and its unpaid invoices are voided, so Stripe never
// retries a charge on someone who cancelled. A plan in good standing still ends at the period end.
const assert=require('node:assert/strict'),fs=require('node:fs'),{load}=require('./check-module.cjs');
const J=x=>JSON.parse(JSON.stringify(x));
let calls=[],status='active',pages=[],voidFails=false;
const api=load('src/lib/server/billing-change.ts',{
 'node:crypto':require('node:crypto'),
 '@/lib/plans':{planById:()=>({hooks:20})},
 '@/lib/server/stripe':{planOfPrice:()=>null,priceFor:()=>'',subscriptionPeriod:()=>({}),stripe:()=>({
  subscriptions:{
   retrieve:async(id)=>{calls.push(['retrieve',id]);return {id,status};},
   update:async(id,p)=>{calls.push(['update',id,p]);return {id,status,cancel_at_period_end:true};},
   cancel:async(id,p)=>{calls.push(['cancel',id,p]);return {id,status:'canceled'};},
  },
  invoices:{
   list:async(p)=>{calls.push(['list',p]);return pages.shift();},
   voidInvoice:async(id)=>{calls.push(['void',id]);if(voidFails===id)throw Error('stripe down');return {id,status:'void'};},
  },
 })},
});
async function main(){
 const realErr=console.error;console.error=()=>{};
 // Paid up (active / trialing), even if the page saw past_due: the FRESH status decides. Period end, nothing voided.
 for(const s of ['active','trialing']){
  status=s;calls=[];const r=await api.cancelPlan({id:'sub',status:'past_due'});
  assert.deepEqual(J(calls),[['retrieve','sub'],['update','sub',{cancel_at_period_end:true}]]);assert.equal(r.cancel_at_period_end,true);
 }
 // Payment failed: cancelled FIRST (voiding can reactivate a past-due plan), then every page of open invoices voided.
 for(const s of ['past_due','unpaid']){
  status=s;calls=[];pages=[{data:[{id:'in_1'},{id:'in_2'}],has_more:true},{data:[{id:'in_3'}],has_more:false}];
  const r=await api.cancelPlan({id:'sub',status:s});
  assert.deepEqual(J(calls),[
   ['retrieve','sub'],
   ['cancel','sub',{prorate:false,invoice_now:false}],
   ['list',{subscription:'sub',status:'open',limit:100}],['void','in_1'],['void','in_2'],
   ['list',{subscription:'sub',status:'open',limit:100,starting_after:'in_2'}],['void','in_3'],
  ]);
  assert.equal(r.status,'canceled');
 }
 // A failed void never fails the cancel and never stops the other invoices or pages.
 status='past_due';calls=[];voidFails='in_1';pages=[{data:[{id:'in_1'},{id:'in_2'}],has_more:true},{data:[{id:'in_3'}],has_more:false}];
 const r=await api.cancelPlan({id:'sub',status:'past_due'});assert.equal(r.status,'canceled');voidFails=false;
 assert.deepEqual(J(calls.filter(c=>c[0]==='void').map(c=>c[1])),['in_1','in_2','in_3']);
 console.error=realErr;
 // The Billing route's Cancel goes through cancelPlan and tells the screen when the plan ended now.
 const route=fs.readFileSync('src/app/api/billing/route.ts','utf8');
 assert.match(route,/body\.action === "cancel" \? await cancelPlan\(current\)/);
 assert.doesNotMatch(route,/"cancel" \? \{ cancel_at_period_end: true \}/);
 assert.match(route,/ended: updated\.status === "canceled"/);
 // The screen: the popup says a past-due plan ends now; the toast follows the server's answer, not the old status.
 const view=fs.readFileSync('src/components/billing-view.tsx','utf8');
 assert.match(view,/Your plan ends now and you won't be charged/);
 assert.match(view,/const cancelled = ended \?/);
 assert.match(view,/Your plan ends now\. You won't be charged\./);
 // billingAction hands the server's answer (ended) to the screen.
 const shell=fs.readFileSync('src/components/settings-shell.tsx','utf8');
 assert.match(shell,/if \(!r\.ok\) return j\.error[^\n]*\n\s*got\?\.\(j\);/);
 assert.match(view,/billingAction\(action, \{\}, \(j\) => \{ ended = j\.ended === true; \}\)/);
 console.log('PASS: failed-payment cancel: fresh status, cancel then void all pages, void errors logged; paid-up plans end at period end');
}
main().catch(e=>{console.error(e);process.exitCode=1;});
