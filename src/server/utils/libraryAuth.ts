import { and, eq } from 'drizzle-orm';
import type { DrizzleD1Database } from 'drizzle-orm/d1';
import { libraryMembers } from '../db/schema';

export async function getActiveMembership(
  db: DrizzleD1Database,
  libraryId: string,
  userId: string
) {
  return db
    .select()
    .from(libraryMembers)
    .where(
      and(
        eq(libraryMembers.libraryId, libraryId),
        eq(libraryMembers.userId, userId),
        eq(libraryMembers.status, 'active')
      )
    )
    .get();
}

export function isStaffRole(role: string): boolean {
  return role === 'owner' || role === 'librarian';
}