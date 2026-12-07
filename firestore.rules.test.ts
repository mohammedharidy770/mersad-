import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

describe('MERSAD Firestore Security Rules & Blueprint Invariants', () => {
  const rules = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');
  const blueprint = JSON.parse(
    fs.readFileSync(path.resolve(process.cwd(), 'firebase-blueprint.json'), 'utf8')
  );

  it('starts with rules_version = 2 and global default-deny catch-all', () => {
    expect(rules).toContain("rules_version = '2';");
    expect(rules).toContain('match /{document=**} {\n      allow read, write: if false;\n    }');
  });

  it('enforces email_verified == true and valid document IDs across collections', () => {
    expect(rules).toContain('request.auth.token.email_verified == true');
    expect(rules).toContain("id.matches('^[a-zA-Z0-9_\\\\-]+$')");
    expect(rules).toContain('isValidId(businessId)');
    expect(rules).toContain('isValidId(jobId)');
  });

  it('covers every collection declared in firebase-blueprint.json', () => {
    const paths = Object.keys(blueprint.firestore);
    expect(paths).toContain('/users/{userId}');
    expect(paths).toContain('/users/{userId}/private/{docId}');
    expect(paths).toContain('/businesses/{businessId}');
    expect(paths).toContain('/businesses/{businessId}/notes/{noteId}');
    expect(paths).toContain('/businesses/{businessId}/statusHistory/{historyId}');
    expect(paths).toContain('/discoveryJobs/{jobId}');
    expect(paths).toContain('/auditLogs/{logId}');

    expect(rules).toContain('match /users/{userId}');
    expect(rules).toContain('match /private/{docId}');
    expect(rules).toContain('match /businesses/{businessId}');
    expect(rules).toContain('match /notes/{noteId}');
    expect(rules).toContain('match /statusHistory/{historyId}');
    expect(rules).toContain('match /discoveryJobs/{jobId}');
    expect(rules).toContain('match /auditLogs/{logId}');
  });

  it('rejects blanket list reads and enforces ownerId on all list queries', () => {
    expect(rules).not.toMatch(/allow\s+list\s*:\s*if\s+isSignedIn\(\)\s*;/);
    expect(rules).toContain('allow list: if isVerifiedUser() && existing().ownerId == request.auth.uid;');
  });

  it('locks terminal discovery job states and keeps audit logs immutable', () => {
    expect(rules).toContain("!(existing().status in ['completed', 'cancelled', 'failed'])");
    expect(rules).toContain('allow update, delete: if false;');
  });

  it('enforces server request.time temporal integrity and strict affectedKeys on updates', () => {
    expect(rules).toContain('incoming().createdAt == request.time');
    expect(rules).toContain('incoming().updatedAt == request.time');
    expect(rules).toContain('incoming().diff(existing()).affectedKeys().hasOnly(');
  });
});
