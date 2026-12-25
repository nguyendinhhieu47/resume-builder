/**
 * EzCV AI: what the person has left, which AI answers, and what to say when one does not.
 * Free of React Aria, so that light pages can show the balance too.
 */

export { useCredits, type Credits } from './hooks/use-credits';
export { creditsNow, recheckCredits, refreshCredits } from './lib/credits';
export { useAiChoice, type AiChoice } from './hooks/use-ai-choice';
export { AiNotices, CreditLink, type AiNoticesProps } from './components/ai-notices';
export { EzcvStatus } from './components/ezcv-status';
export { CreditCost, costsCredit } from './components/credit-cost';
export { CreditBadge } from './components/credit-badge';
export { failureFrom, type AiFailure, type CreditOutcome } from './lib/ai-errors';
export { countsCredits, creditsLeft, type EzcvAccess } from './lib/ezcv-access';
export { FREE_CREDITS } from './lib/free-credits';
export { findChatCredit, findLostCredit } from './lib/find-credit';
export { markDataNoticeSeen } from './lib/data-notice';
export { isTemplate } from './lib/ai-provider';
export { askAi, type AiAnswer } from './lib/ask-ai';
export { requestChoice } from './lib/current-choice';
export { useAiRequest, type AiRequest } from './hooks/use-ai-request';
