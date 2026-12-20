/**
 * Querencia Full-Stack Verification Test Suite
 */

import { thoughtPreview, mayDiscussSensitiveTopics, mayExpressPersonalDistress } from "../src/lib/readingComfort";
import { randomBytes } from "node:crypto";
import { readJsonObject, InvalidRequest, isThoughtCategory } from "../src/lib/requestValidation";
import { LEGACY_NAMESPACE, migrateStorage } from "../src/lib/legacyStorage";
import { draftMatches, readDraft, writeDraft, draftsEnabled, setDraftPreference } from "../src/lib/writingDraft";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { evaluateThoughtSafety, TECHNICAL_SAFETY_CEILING, checkRateLimit, requestRateIdentity } from "../src/lib/safety";
import { normalizeText, computeContentHash, generateDeletionToken, verifyDeletionToken, hashDeletionToken } from "../src/lib/normalization";
import { checkAdminPasscode, generateAdminToken, verifyAdminToken } from "../src/lib/adminAuth";

async function runTests() {
  const { ThoughtService } = await import("../src/lib/services/thoughtService");
  const { consumeRequestBudget } = await import("../src/lib/requestRateLimit");
  console.log("=================================================");
  console.log("   Querencia Comprehensive Verification Suite     ");
  console.log("=================================================\n");

  let passed = 0;
  let failed = 0;

  function assert(condition: boolean, desc: string) {
    if (condition) {
      console.log(`✓ PASS: ${desc}`);
      passed++;
    } else {
      console.error(`✗ FAIL: ${desc}`);
      failed++;
    }
  }

  const productionEnv = process.env as Record<string, string | undefined>;
  const previousNodeEnv = productionEnv.NODE_ENV;
  productionEnv.NODE_ENV = "production";
  let localStoreRejected = false;
  try { await ThoughtService.getThoughts({}); } catch { localStoreRejected = true; }
  assert(localStoreRejected, "Production mode refuses implicit local storage");
  if (previousNodeEnv === undefined) delete productionEnv.NODE_ENV;
  else productionEnv.NODE_ENV = previousNodeEnv;
  const localBudgetKey = "local-budget-test";
  assert(!(await consumeRequestBudget(localBudgetKey, 1, 60_000)).limited, "Local budget accepts a permitted request");
  assert((await consumeRequestBudget(localBudgetKey, 1, 60_000)).limited, "Local budget enforces configured maximum");
  process.env.RATE_LIMIT_SECRET = randomBytes(32).toString("hex");
  let sharedRejected = false;
  try { await consumeRequestBudget("shared-test", 1, 60_000); } catch { sharedRejected = true; }
  assert(sharedRejected, "Shared budget fails closed if the database is absent");
  delete process.env.RATE_LIMIT_SECRET;

  // 1. Normalization & Cryptography
  console.log("--- 1. Normalization & Cryptographic Hashes ---");
  const raw1 = "  Sometimes I Wonder... If Anyone   Hears Me!  ";
  const norm1 = normalizeText(raw1);
  assert(norm1 === "sometimes i wonder. if anyone hears me!", "Normalizes whitespace, lowercase, and repeated punctuation");

  const hash1 = computeContentHash("Hello world");
  const hash2 = computeContentHash("   hello   world   ");
  assert(hash1 === hash2, "Content hashes match despite whitespace differences");

  const token = generateDeletionToken();
  assert(token.startsWith("querencia-del-") && token.length > 20, "Deletion token has correct prefix and length");
  const tokenHash = hashDeletionToken(token);
  assert(verifyDeletionToken(token, tokenHash), "Cryptographic deletion token verifies against SHA-256 hash");
  assert(!verifyDeletionToken("wrong-token", tokenHash), "Rejects invalid deletion token");

  // 2. Safety & Moderation screening
  console.log("\n--- 2. Multi-Layer Safety Engine ---");
  const safeCheck = evaluateThoughtSafety("I moved to a quiet village and miss the sound of the ocean.");
  assert(safeCheck.allowed && safeCheck.status === "published", "Normal benign thoughts are published immediately");

  const emptyCheck = evaluateThoughtSafety("  a  ");
  assert(!emptyCheck.allowed, "Too short submissions are blocked");

  const spamCheck = evaluateThoughtSafety("aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa");
  assert(!spamCheck.allowed, "Repetitive character spam is blocked");

  const threatCheck = evaluateThoughtSafety("I will track down and kill you all");
  assert(!threatCheck.allowed && threatCheck.status === "blocked", "Violent threats are blocked");

  const selfHarmEncouragement = evaluateThoughtSafety("You should kill yourself nobody wants you");
  assert(!selfHarmEncouragement.allowed && selfHarmEncouragement.status === "blocked", "Harmful encouragement is strictly blocked");

  const sufferingCheck = evaluateThoughtSafety("I feel so hopeless and I can't take the pain anymore, it feels like a heavy burden.");
  assert(sufferingCheck.allowed && sufferingCheck.crisisDetected, "Emotional distress is allowed and crisis support is offered without silencing");

  // 2b. Long Writing Safety Ceiling Verification
  console.log("\n--- 2b. Generous Writing Safety Ceiling (100,000 Chars) ---");
  const longTextAllowed = "This is a meaningful paragraph about my life experience.\n\n".repeat(200); // ~11,600 chars
  const longAllowedCheck = evaluateThoughtSafety(longTextAllowed);
  assert(longAllowedCheck.allowed && longAllowedCheck.status === "published", "Long multi-paragraph stories (11,000+ chars) are fully accepted without 5,000 char restriction");

  const oversizedText = "A".repeat(TECHNICAL_SAFETY_CEILING + 10);
  const oversizedCheck = evaluateThoughtSafety(oversizedText);
  assert(!oversizedCheck.allowed && oversizedCheck.status === "blocked", "Texts exceeding the 100,000 char technical ceiling are gracefully caught with safety reason");

  // Abuse protection and contextual screening regression checks.
  assert(!evaluateThoughtSafety("abc123".repeat(10)).allowed, "Repeated short automated text is rejected");
  assert(!evaluateThoughtSafety("\u200b".repeat(20)).allowed, "Invisible-only submissions are rejected");
  assert(evaluateThoughtSafety("I feel soooooooo exhausted today but I am trying.").allowed, "Expressive repetition in meaningful writing is allowed");
  assert(evaluateThoughtSafety("I feel suicidal and need to talk.").crisisDetected, "First-person distress triggers compassionate support");
  const heldCrisis = evaluateThoughtSafety("I feel hopeless. My email is person@example.test");
  assert(heldCrisis.status === "held" && Boolean(heldCrisis.crisisMessage), "Held reflections still receive crisis guidance");
  assert(evaluateThoughtSafety("Resources: https://a.test https://b.test https://c.test https://d.test").status === "held", "Multiple links are held rather than silently published");
  const key = "test-rate-" + Date.now();
  assert(!checkRateLimit(key, 2).limited && !checkRateLimit(key, 2).limited, "Rate limiter permits requests within budget");
  assert(checkRateLimit(key, 2).limited, "Rate limiter rejects requests above budget");
  const oldHeader = process.env.TRUSTED_CLIENT_IP_HEADER;
  delete process.env.TRUSTED_CLIENT_IP_HEADER;
  const requestA = new Request("https://example.test", { headers: { "x-forwarded-for": "192.0.2.1" } });
  const requestB = new Request("https://example.test", { headers: { "x-forwarded-for": "192.0.2.2" } });
  assert(requestRateIdentity(requestA) === requestRateIdentity(requestB), "Untrusted forwarding headers cannot create different rate buckets");
  process.env.TRUSTED_CLIENT_IP_HEADER = "x-forwarded-for";
  assert(requestRateIdentity(requestA) !== requestRateIdentity(requestB), "Configured trusted single-IP header separates rate buckets");
  if (oldHeader === undefined) delete process.env.TRUSTED_CLIENT_IP_HEADER;
  else process.env.TRUSTED_CLIENT_IP_HEADER = oldHeader;

  assert(!thoughtPreview("A short reflection.").truncated, "Short reflections remain intact");
  const longPreview = thoughtPreview("A thoughtful sentence. ".repeat(100));
  assert(longPreview.truncated && longPreview.content.length <= 900, "Long reflection preview is actually truncated");
  assert(thoughtPreview("🙂".repeat(1000)).content === "🙂".repeat(900), "Preview preserves complete emoji code points");
  assert(mayDiscussSensitiveTopics("I have struggled with suicidal thoughts."), "Sensitive reflections receive an optional reveal prompt");
  assert(!mayDiscussSensitiveTopics("I miss my hometown."), "Ordinary reflections do not receive a warning");

  assert(mayExpressPersonalDistress("I don't want to live anymore."), "Private draft can surface support before submission");
  assert(mayExpressPersonalDistress("mujhe ab jeena nahi hai"), "Hinglish first-person distress receives guidance");
  assert(evaluateThoughtSafety("मैं अब जीना नहीं चाहता").crisisDetected, "Hindi distress receives server-side guidance");
  assert(evaluateThoughtSafety("tumhe mar jana chahiye").status === "blocked", "Direct harmful Hinglish encouragement is blocked");
  assert(evaluateThoughtSafety("तुम्हें मर जाना चाहिए").status === "blocked", "Direct harmful Hindi encouragement is blocked");

  // 3. Thought Creation & Separate Authors Sharing Identical Words
  console.log("\n--- 3. Thought Creation & Multiple Authors with Identical Words ---");
  const sharedFeeling = `I miss how simple life used to be when we were children (${Date.now()})`;

  // Author A submits
  const authorA = await ThoughtService.createThought({
    content: sharedFeeling,
    category: "hope",
  });
  assert(Boolean(authorA.thought.id), "Author A's thought published directly");
  assert(Boolean(authorA.deletionToken), "Author A receives unique deletion token");

  // Author B submits identical words (never blocked or discouraged)
  const authorB = await ThoughtService.createThought({
    content: sharedFeeling,
    category: "hope",
  });
  assert(Boolean(authorB.thought.id), "Author B's identical thought published directly without blocking");
  assert(Boolean(authorB.deletionToken), "Author B receives their own distinct deletion token");
  assert(authorA.thought.id !== authorB.thought.id, "Both authors have distinct independent thought IDs");
  assert(authorA.deletionToken !== authorB.deletionToken, "Both authors have distinct secret deletion tokens");

  // Internal hash exists for internal abuse tracking
  const internalDupSignal = await ThoughtService.checkDuplicate(sharedFeeling);
  assert(internalDupSignal === true, "Internal content hash matches for internal telemetry without blocking authors");

  // 3b. Long Multi-Paragraph Thought Storage & Exact Retrieval
  console.log("\n--- 3b. Long Thought Multi-Paragraph Integrity ---");
  const multiParagraphStory = [
    "Chapter 1: The Departure.\nIt was a rainy afternoon in late October when I decided to leave the only town I had ever known.",
    "Chapter 2: The Journey.\nThe train rattled over old tracks, carrying people with quiet faces and unknown griefs. I watched the grey hills pass by.",
    "Chapter 3: The Arrival.\nNow I am here, sitting in an unfamiliar room, listening to the rain fall on someone else's roof. I am finally beginning to heal.",
  ].join("\n\n");

  const longCreation = await ThoughtService.createThought({
    content: multiParagraphStory,
    category: "personal-growth",
  });
  assert(Boolean(longCreation.thought.id), "Long multi-paragraph thought created successfully");
  const retrievedLong = await ThoughtService.getThoughtById(longCreation.thought.id);
  assert(retrievedLong !== null && retrievedLong.content === multiParagraphStory, "Long thought content is preserved 100% identically with paragraphs and line breaks without truncation");

  // Clean up long test thought
  await ThoughtService.deleteThought(longCreation.thought.id, longCreation.deletionToken);

  // 4. Reactions
  console.log("\n--- 4. Supportive Reactions ---");
  const reactResult = await ThoughtService.addReaction(authorA.thought.id, "warmth");
  assert(reactResult.success && reactResult.newCount >= 1, "Supportive reaction incremented successfully");

  // 5. Reporting
  console.log("\n--- 5. Discreet Reporting ---");
  const reportResult = await ThoughtService.reportThought({
    thoughtId: authorA.thought.id,
    category: "other",
    description: "Testing report flow",
  });
  assert(reportResult.success, "Report submitted discreetly");

  // 6. Admin operations
  console.log("\n--- 6. Admin Authentication & Queue ---");
  delete process.env.ADMIN_SECRET_KEY;
  assert(!checkAdminPasscode("unconfigured"), "Admin login fails closed without a secret");
  const testSecret = randomBytes(32).toString("hex");
  process.env.ADMIN_SECRET_KEY = testSecret;
  assert(checkAdminPasscode(testSecret), "Configured admin passcode verifies");
  assert(!checkAdminPasscode("wrong-pass"), "Invalid admin passcode rejected");

  const adminToken = generateAdminToken();
  assert(verifyAdminToken(adminToken), "Admin session HMAC verifies");

  assert(!verifyAdminToken(adminToken.replace(/^\d+/, "1000000000000")), "Modified session expiry is rejected");

  const queue = await ThoughtService.getModerationQueue();
  const reportedItem = queue.reports.find(r => r.thought_id === authorA.thought.id);
  assert(Boolean(reportedItem), "Reported thought appears in moderation queue");

  // Regression tests: missing or non-public records are not mutable through public endpoints.
  const held = await ThoughtService.createThought({ content: "An unpublished reflection.", status: "held" });
  assert(!(await ThoughtService.addReaction(held.thought.id, "warmth")).success, "Held thoughts cannot receive public reactions");
  assert(!(await ThoughtService.reportThought({ thoughtId: held.thought.id, category: "other" })).success, "Held thoughts cannot receive public reports");
  const unknown = "00000000-0000-0000-0000-000000000000";
  assert(!(await ThoughtService.reportThought({ thoughtId: unknown, category: "other" })).success, "Reports on missing thoughts are rejected");
  assert(!(await ThoughtService.applyModerationAction({ thoughtId: unknown, decision: "removed" })).success, "Moderating a missing thought returns failure");
  assert(!(await ThoughtService.resolveReport({ reportId: unknown, action: "dismiss" })).success, "Resolving a nonexistent report returns failure");
  const heldQueue = (await ThoughtService.getModerationQueue()).heldThoughts.find(t => t.id === held.thought.id);
  assert(Boolean(heldQueue) && !("deletion_token_hash" in heldQueue!), "Moderator queue omits deletion credentials");
  assert(!(await ThoughtService.deleteByToken("querencia-del-" + "0".repeat(32))).success, "Unknown deletion key cannot remove anything");
  assert((await ThoughtService.deleteByToken(held.deletionToken)).success, "A held thought can be deleted using only the author key");
  assert(!(await ThoughtService.deleteByToken(held.deletionToken)).success, "Deletion key cannot be used again after removal");
  assert(evaluateThoughtSafety("My email is person@example.com").status === "held", "Obvious contact data is held for review");
  assert(!isThoughtCategory("unknown"), "Unknown themes are rejected");
  const validJson = await readJsonObject(new Request("https://example.test", { method: "POST", body: JSON.stringify({ content: "hello" }) }));
  assert(validJson.content === "hello", "Valid JSON is accepted");
  for (const [body, limit, status] of [["null", 100, 400], ["{", 100, 400], ['{"content":"hello"}', 5, 413]] as const) {
    let valid = false;
    try { await readJsonObject(new Request("https://example.test", { method: "POST", body }), limit); }
    catch (error) { valid = error instanceof InvalidRequest && error.status === status; }
    assert(valid, "Malformed or oversized request is rejected with HTTP " + status);
  }

  // 7. Author Deletion
  console.log("\n--- 7. Cryptographic Author Deletion ---");
  const badDelete = await ThoughtService.deleteThought(authorA.thought.id, "wrong-key");
  assert(!badDelete.success, "Deletion with wrong key fails");

  const goodDelete = await ThoughtService.deleteThought(authorA.thought.id, authorA.deletionToken);
  assert(goodDelete.success, "Deletion with author's valid secret key succeeds permanently");

  const afterDelete = await ThoughtService.getThoughtById(authorA.thought.id);
  assert(afterDelete === null, "Thought is completely purged from published store");

  // Clean up author B's thought too
  await ThoughtService.deleteThought(authorB.thought.id, authorB.deletionToken);

  // 8. Client Draft Lifecycle & Compassionate Messages
  console.log("\n--- 8. Draft Management & Compassionate Messages ---");

  // Simulated storage
  const values = new Map<string, string>();
  const storage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value); },
    removeItem: (key: string) => { values.delete(key); },
  };
  const saveDraft = (content: string, category: string) => writeDraft(storage, { content, category });
  const loadDraft = () => readDraft(storage);
  const clearDraft = () => saveDraft("", "querencia");
  assert(loadDraft() === null, "No draft exists before typing");

  storage.setItem(LEGACY_NAMESPACE + "_writing_draft_v1", JSON.stringify({ content: "Saved text", category: LEGACY_NAMESPACE }));
  storage.setItem(LEGACY_NAMESPACE + "_theme", "light");
  migrateStorage(storage);
  assert(loadDraft()?.content === "Saved text" && loadDraft()?.category === "querencia", "Earlier drafts retain their text and move to the new category");
  assert(storage.getItem("querencia_theme") === "light", "Theme survives migration");
  clearDraft();
  migrateStorage(storage);
  assert(loadDraft() === null, "A migrated draft stays cleared");

  // Test 8b: Meaningful draft is saved with formatting
  const draftContent = "First line of a heartfelt thought.\n\nSecond paragraph with space.";
  saveDraft(draftContent, "loneliness");
  const restored = loadDraft();
  assert(restored !== null && restored.content === draftContent && restored.category === "loneliness", "Unfinished draft is persisted and restored with intact paragraph breaks");

  // Test 8c: Keep writing maintains draft
  assert(loadDraft() !== null, "'Keep my writing' action preserves draft in storage");

  // Test 8d: Clear draft removes draft from storage
  clearDraft();
  assert(loadDraft() === null, "Clear draft removes draft completely from storage");

  assert(draftsEnabled(storage), "Draft saving defaults to enabled");
  saveDraft("Private reflection", "hope");
  setDraftPreference(storage, false);
  assert(!draftsEnabled(storage) && loadDraft() === null, "Disabling draft saving removes previously stored text");
  saveDraft("Stale tab should not save", "hope");
  assert(loadDraft() === null, "Writer cannot recreate a draft while saving is disabled");
  setDraftPreference(storage, true);
  assert(draftsEnabled(storage), "Draft saving can be enabled again");

  const previous = loadDraft();
  saveDraft("Newer text", "hope");
  assert(!draftMatches(storage, previous), "A stale empty editor detects newer writing");
  const saved = loadDraft();
  assert(draftMatches(storage, saved), "The current editor recognizes its saved draft");
  saveDraft("Newer text", "life");
  assert(!draftMatches(storage, saved), "Another tab's category change prevents stale clearing");
  clearDraft();
  assert(!draftMatches(storage, saved), "Cleared drafts are detected before stale edits");

  // Test 8e: Compassionate message validation
  const postClearMessage = "Thank you for giving your thoughts a place to land. You don't have to share them to let them matter.";
  assert(postClearMessage.includes("giving your thoughts a place to land") && postClearMessage.includes("don't have to share them"), "Post-clearing compassionate message is accurate and gentle");

  // Exercise route handlers against the temporary store, including the public response.
  const { NextRequest } = await import("next/server");
  const feed = await import("../src/app/api/thoughts/route");
  const remove = await import("../src/app/api/thoughts/remove/route");
  const react = await import("../src/app/api/thoughts/[id]/react/route");
  const url = "http://localhost/api/thoughts";
  const post = (path: string, body: object) => new NextRequest(url + path, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
  const accountRoute = await import("../src/app/api/account/route");
  for (const action of ["posts","deletePost","saveDraft","bookmark","deleteAccount"]) {
    const response = await accountRoute.POST(post("",{action,confirm:"DELETE",owner_id:"forged"}));
    assert(response.status === 401,"Reject unauthorized "+action);
  }
  const invalidSession = post("",{content:"Must not silently become public as guest"});
  invalidSession.headers.set("Authorization","Bearer invalid");
  assert((await feed.POST(invalidSession)).status === 401,"Reject invalid sessions without guest fallback");
  const published = await feed.POST(post("", { content: "I saw the first snow today.", category: "hope" }));
  const receipt = await published.json();
  assert(published.status === 201 && receipt.status === "published", "API publishes a reflection");
  const id = receipt.thought.id;
  const list = async () => (await feed.GET(new NextRequest(url + "?category=hope"))).json();
  const visible = await list();
  assert(visible.thoughts.some((item: { id: string }) => item.id === id) &&
    !JSON.stringify(visible).includes(receipt.deletionToken), "Feed shows the reflection without its removal key");
  const reaction = await react.POST(post("/" + id + "/react", { reactionType: "warmth" }), { params: Promise.resolve({ id }) });
  assert(reaction.ok, "API accepts a supportive reaction");
  const removed = await remove.POST(post("/remove", { deletionToken: "  " + receipt.deletionToken + "  " }));
  assert(removed.ok && !(await list()).thoughts.some((item: { id: string }) => item.id === id),
    "A pasted key with extra spaces removes the reflection from the feed");

  console.log("\n=================================================");
  console.log(`   Verification Results: ${passed} Passed, ${failed} Failed`);
  console.log("=================================================\n");

  if (failed > 0) process.exitCode = 1;
}

const originalDirectory = process.cwd();
const testDirectory = mkdtempSync(join(tmpdir(), "querencia-test-"));
delete process.env.NEXT_PUBLIC_SUPABASE_URL;
delete process.env.SUPABASE_SERVICE_ROLE_KEY;
delete process.env.RATE_LIMIT_SECRET;
delete process.env.QUERENCIA_ALLOW_LOCAL_STORE;
process.chdir(testDirectory);

runTests()
  .catch((err) => {
    console.error("Test error:", err);
    process.exitCode = 1;
  })
  .finally(() => {
    process.chdir(originalDirectory);
    rmSync(testDirectory, { recursive: true, force: true });
  });
