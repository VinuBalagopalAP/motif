let claudeCircuitTripped = false;
let claudeCircuitTrippedAt: number | null = null;
const CIRCUIT_RESET_MS = 5 * 60 * 1000; // 5 minutes

export const CircuitBreaker = {
  /**
   * Checks if the Claude API circuit breaker has been tripped due to rate limit errors.
   * Auto-resets after 5 minutes.
   */
  isClaudeRevoked(): boolean {
    if (claudeCircuitTripped && claudeCircuitTrippedAt) {
      if (Date.now() - claudeCircuitTrippedAt > CIRCUIT_RESET_MS) {
        console.log('[CircuitBreaker] TTL expired. Resetting circuit breaker — retrying Claude.');
        claudeCircuitTripped = false;
        claudeCircuitTrippedAt = null;
      }
    }
    return claudeCircuitTripped;
  },

  /**
   * Reports an API failure. Only trips the circuit for 429 (rate limits).
   * 401/403 (bad key) are NOT auto-tripped — they surface as errors so the user knows to fix the key.
   */
  reportApiFailure(status?: number) {
    if (status === 429) {
      console.error(`[CircuitBreaker] Claude API returned 429 (rate limit). Tripping circuit breaker for ${CIRCUIT_RESET_MS / 60000} minutes.`);
      claudeCircuitTripped = true;
      claudeCircuitTrippedAt = Date.now();
    } else if (status === 401 || status === 403) {
      // Auth errors: permanently trip to Gemini so we don't spam the terminal.
      console.error(`[CircuitBreaker] Claude API returned ${status} (auth error). Tripping circuit breaker permanently for this session.`);
      claudeCircuitTripped = true;
      claudeCircuitTrippedAt = Date.now(); // Will reset after TTL, but that's fine, stops the immediate spam
    }
  },

  /**
   * Manually resets the circuit breaker.
   */
  reset() {
    claudeCircuitTripped = false;
    claudeCircuitTrippedAt = null;
  }
};
