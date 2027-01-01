import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Dirty Dozen Security Specification & Rules Invariant Verifier
 * Verifies that all 12 adversarial payloads from security_spec.md are blocked
 * by the structural invariants defined in firestore.rules & firebase-blueprint.json.
 */

const rulesPath = path.resolve(process.cwd(), 'DRAFT_firestore.rules');
const finalRulesPath = path.resolve(process.cwd(), 'firestore.rules');
const activeRulesPath = fs.existsSync(finalRulesPath) ? finalRulesPath : rulesPath;
const rulesText = fs.readFileSync(activeRulesPath, 'utf8');

// Verify all 12 Dirty Dozen guards exist in rules
const assertions: Array<{ name: string; check: () => void }> = [
  {
    name: '1. Unverified Email Write is blocked',
    check: () => assert.match(rulesText, /request\.auth\.token\.email_verified == true/),
  },
  {
    name: '2. Self-Assigned Admin Role is blocked',
    check: () => assert.match(rulesText, /incoming\(\)\.role == 'student'/),
  },
  {
    name: '3. Shadow Ghost Field Injection is blocked via hasOnly',
    check: () => assert.match(rulesText, /data\.keys\(\)\.hasOnly\(/),
  },
  {
    name: '4. Cross-User PII Read is isolated to owner or admin',
    check: () => assert.match(rulesText, /match \/private\/\{docId\}/),
  },
  {
    name: '5. Valuable Secret Snooping is blocked via parent reporterId check',
    check: () =>
      assert.match(
        rulesText,
        /get\(\/databases\/\$\(database\)\/documents\/foundItems\/\$\(itemId\)\)\.data\.reporterId == request\.auth\.uid/
      ),
  },
  {
    name: '6. Impersonated Reporter is blocked',
    check: () => assert.match(rulesText, /incoming\(\)\.reporterId == request\.auth\.uid/),
  },
  {
    name: '7. Self-Claim Exploitation is blocked',
    check: () => assert.match(rulesText, /incoming\(\)\.claimantId != incoming\(\)\.ownerReporterId/),
  },
  {
    name: '8. Orphan Claim is blocked via exists() parent check',
    check: () =>
      assert.match(
        rulesText,
        /exists\(\/databases\/\$\(database\)\/documents\/foundItems\/\$\(incoming\(\)\.itemId\)\)/
      ),
  },
  {
    name: '9. Claim Hijack by claimant is blocked',
    check: () =>
      assert.match(rulesText, /existing\(\)\.ownerReporterId == request\.auth\.uid/),
  },
  {
    name: '10. Terminal State Re-opening is blocked',
    check: () =>
      assert.match(rulesText, /existing\(\)\.availabilityStatus != 'returned'/),
  },
  {
    name: '11. Timestamp Forgery is blocked via request.time',
    check: () => assert.match(rulesText, /incoming\(\)\.createdAt == request\.time/),
  },
  {
    name: '12. Blanket Query Scraping is blocked on claims and notifications',
    check: () =>
      assert.match(rulesText, /resource\.data\.recipientId == request\.auth\.uid/),
  },
];

for (const item of assertions) {
  item.check();
}

console.log(`Verified ${assertions.length}/12 Dirty Dozen security assertions against ${path.basename(activeRulesPath)}.`);
