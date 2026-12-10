/**
 * Verification suite specification for Firestore Security Rules ("Dirty Dozen" Payloads).
 * Ensures identity spoofing, shadow fields, unverified writes, oversized arrays, and cross-user reads are denied.
 */
export interface DirtyDozenCase {
  id: number;
  name: string;
  operation: 'get' | 'list' | 'create' | 'update';
  path: string;
  expectedResult: 'PERMISSION_DENIED';
  payload?: Record<string, unknown>;
}

export const DIRTY_DOZEN_TESTS: DirtyDozenCase[] = [
  { id: 1, name: 'Unauthenticated get', operation: 'get', path: 'assessments/doc1', expectedResult: 'PERMISSION_DENIED' },
  { id: 2, name: 'Unauthenticated list', operation: 'list', path: 'assessments', expectedResult: 'PERMISSION_DENIED' },
  { id: 3, name: 'Unverified email create', operation: 'create', path: 'assessments/doc1', expectedResult: 'PERMISSION_DENIED', payload: { ownerId: 'userA' } },
  { id: 4, name: 'Identity spoofing ownerId', operation: 'create', path: 'assessments/doc2', expectedResult: 'PERMISSION_DENIED', payload: { ownerId: 'userB' } },
  { id: 5, name: 'Shadow key injection', operation: 'create', path: 'assessments/doc3', expectedResult: 'PERMISSION_DENIED', payload: { ownerId: 'userA', isAdmin: true } },
  { id: 6, name: 'Oversized schoolName > 120', operation: 'create', path: 'assessments/doc4', expectedResult: 'PERMISSION_DENIED', payload: { schoolName: 'x'.repeat(121) } },
  { id: 7, name: 'Oversized students array > 40', operation: 'create', path: 'assessments/doc5', expectedResult: 'PERMISSION_DENIED', payload: { students: Array.from({ length: 41 }) } },
  { id: 8, name: 'Invalid course enum', operation: 'create', path: 'assessments/doc6', expectedResult: 'PERMISSION_DENIED', payload: { course: '3r' } },
  { id: 9, name: 'Invalid academicYear pattern', operation: 'create', path: 'assessments/doc7', expectedResult: 'PERMISSION_DENIED', payload: { academicYear: '2025' } },
  { id: 10, name: 'Forged createdAt timestamp', operation: 'create', path: 'assessments/doc8', expectedResult: 'PERMISSION_DENIED', payload: { createdAt: '2020-01-01T00:00:00Z' } },
  { id: 11, name: 'Cross-user list query', operation: 'list', path: 'assessments', expectedResult: 'PERMISSION_DENIED' },
  { id: 12, name: 'Mutating immutable ownerId on update', operation: 'update', path: 'assessments/doc1', expectedResult: 'PERMISSION_DENIED', payload: { ownerId: 'userB' } },
];
