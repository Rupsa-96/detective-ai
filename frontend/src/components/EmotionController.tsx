/**
 * EmotionController
 *
 * Derives the correct AnimationState from:
 * - The NPC's current emotionalState (from the game state / backend)
 * - Whether the suspect is currently talking (isResponding)
 * - Whether a contradiction was just detected (contradictionDetected)
 * - Whether evidence was just presented (evidencePresented)
 *
 * This keeps visual animation tightly coupled to actual game events,
 * never randomly assigned.
 */

import type { AnimationState } from './SuspectAvatar';

export function deriveAnimationState(params: {
  emotionalStateCurrent: string | undefined;
  isResponding: boolean;
  contradictionDetected: boolean;
  evidencePresented: boolean;
  isWaiting: boolean; // question sent, waiting for response
}): AnimationState {
  const { emotionalStateCurrent, isResponding, contradictionDetected, evidencePresented, isWaiting } = params;

  // Highest priority: active events override base emotional state
  if (contradictionDetected) return 'shocked';
  if (evidencePresented && emotionalStateCurrent === 'nervous') return 'scared';
  if (evidencePresented && emotionalStateCurrent === 'angry')   return 'angry';
  if (evidencePresented) return 'nervous';
  if (isWaiting)   return 'thinking';
  if (isResponding) return 'talking';

  // Map emotional state → animation
  switch (emotionalStateCurrent) {
    case 'nervous':      return 'nervous';
    case 'angry':        return 'angry';
    case 'hostile':      return 'angry';
    case 'defensive':    return 'nervous';
    case 'sad':          return 'thinking';
    case 'cooperative':  return 'idle';
    case 'calm':         return 'idle';
    default:             return 'idle';
  }
}
