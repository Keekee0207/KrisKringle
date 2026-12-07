import crypto from 'node:crypto';

/**
 * Generates a random derangement (permutation with no fixed points)
 * so every participant is assigned exactly one distinct Mortal (Giftee)
 * and has exactly one Secret Santa (Angel), with nobody drawing themselves.
 */
export function generateDerangement(participantIds: number[]): Map<number, number> {
  if (participantIds.length < 2) {
    throw new Error('At least 2 participants are required for Secret Santa pairing.');
  }

  const ids = [...participantIds];

  // Sattolo's algorithm creates a random cyclic permutation (a single cycle of length n),
  // which guarantees no fixed points (nobody gets themselves) and every participant
  // is connected in a complete exchange ring.
  for (let i = ids.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i); // 0 <= j < i
    const temp = ids[i];
    ids[i] = ids[j];
    ids[j] = temp;
  }

  const pairs = new Map<number, number>();
  for (let i = 0; i < participantIds.length; i++) {
    const santaId = participantIds[i];
    const gifteeId = ids[i];
    if (santaId === gifteeId) {
      throw new Error('Derangement invariant violated.');
    }
    pairs.set(santaId, gifteeId);
  }

  return pairs;
}
