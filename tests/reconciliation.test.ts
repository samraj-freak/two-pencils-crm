import test from "node:test";
import assert from "node:assert/strict";
import { deliveryReport, singleMailbox, syncGmailMessages } from "../src/lib/google.ts";
import { syncGmailPages } from "../src/lib/fetcher.ts";

test("only a final delivery failure identifies a single failed recipient", () => {
  const sender = "Delivery <mailer-daemon@example.org>";
  const failed = "customer@example.com";
  assert.equal(deliveryReport(sender,"Delivery Status Notification (Failure)",failed).failedRecipient,failed);
  assert.equal(deliveryReport(sender,"Delivery Status Notification (Delay)",failed).isBounce,false);
  assert.equal(deliveryReport(sender,"Undeliverable","").failedRecipient,null);
  assert.equal(deliveryReport("user@example.org","Undeliverable",failed).isBounce,false);
  assert.equal(singleMailbox("a@example.org,b@example.org"),null);
});

test("Gmail passes opaque pagination tokens and ignores automated replies", async t => {
  t.mock.method(globalThis,"fetch",async (url:string)=>{
    if (url.includes("messages?")) {
      assert.equal(new URL(url).searchParams.get("pageToken"),"a+b=");
      return Response.json({messages:[{id:"one"}],nextPageToken:"more"});
    }
    return Response.json({id:"one",internalDate:"1000",payload:{headers:[{name:"Auto-Submitted",value:"auto-replied"}]}});
  });
  const result = await syncGmailMessages("fake","user@example.org",40,"a+b=");
  assert.equal(result.scanned,1);
  assert.equal(result.messages.length,0);
  assert.equal(result.nextPageToken,"more");
});

test("CRM sync reads beyond 40 messages and stops if a cursor repeats", async t=>{
  const mock=t.mock.method(globalThis,"fetch",async (_url:string,init:RequestInit)=>{
    const cursor=JSON.parse(String(init.body)).pageToken;
    return Response.json(cursor ? {fetched:3,synced:1,skipped:2} : {fetched:40,synced:2,skipped:38,nextPageToken:"page2"});
  });
  assert.deepEqual((await syncGmailPages()).data,{fetched:43,synced:3,skipped:40});
  mock.mock.mockImplementation(async()=>Response.json({fetched:1,synced:1,skipped:0,nextPageToken:"loop"}));
  assert.match((await syncGmailPages()).error || "",/repeated/);
});
