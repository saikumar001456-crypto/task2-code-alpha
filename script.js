/**
 * ============================================================
 *  Calcify — Calculator Logic (ES6, Vanilla JS)
 * ============================================================
 *
 *  Features:
 *   • Full arithmetic with operator precedence (via tokeniser)
 *   • Real-time result preview
 *   • Calculation history (persisted in localStorage)
 *   • Dark / Light theme toggle (persisted in localStorage)
 *   • Full keyboard support
 *   • Ripple animation on button press
 *   • Error handling (division by zero, invalid expressions)
 */

// ============================================================
//  DOM References
// ============================================================

const displayExpr    = document.getElementById('display-expression');
const displayMain    = document.getElementById('display-main');
const displayPreview = document.getElementById('display-preview');
const historyList    = document.getElementById('history-list');
const historyPanel   = document.getElementById('history-panel');

const btnTheme       = document.getElementById('btn-theme-toggle');
const btnHistoryTog  = document.getElementById('btn-history-toggle');
const btnClearHist   = document.getElementById('btn-clear-history');
const iconMoon       = document.getElementById('icon-moon');
const iconSun        = document.getElementById('icon-sun');

// ============================================================
//  State
// ============================================================

/** @type {string} Current expression string displayed to the user */
let currentInput = '0';

/** @type {string} The completed expression shown above the main display */
let expressionText = '';

/** @type {boolean} Whether the last action was pressing equals */
let justEvaluated = false;

/** @type {Array<{expr: string, result: string}>} Calculation history */
let history = [];

// ============================================================
//  Initialisation
// ============================================================

(function init() {
  loadTheme();
  loadHistory();
  renderHistory();
  bindButtons();
  bindKeyboard();
})();

// ============================================================
//  Theme
// ============================================================

/**
 * Load the saved theme from localStorage, defaulting to dark.
 */
function loadTheme() {
  const saved = localStorage.getItem('calcify-theme') || 'dark';
  applyTheme(saved);
}

/**
 * Apply a theme by name and update the toggle icons.
 * @param {'dark'|'light'} theme
 */
function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  iconMoon.style.display = theme === 'dark' ? 'block' : 'none';
  iconSun.style.display  = theme === 'light' ? 'block' : 'none';
  localStorage.setItem('calcify-theme', theme);
}

/**
 * Toggle between dark and light themes.
 */
function toggleTheme() {
  const current = document.documentElement.getAttribute('data-theme');
  applyTheme(current === 'dark' ? 'light' : 'dark');
}

btnTheme.addEventListener('click', toggleTheme);

// ============================================================
//  History
// ============================================================

/**
 * Load history from localStorage.
 */
function loadHistory() {
  try {
    const data = localStorage.getItem('calcify-history');
    history = data ? JSON.parse(data) : [];
  } catch {
    history = [];
  }
}

/**
 * Persist history to localStorage (keep last 50 entries).
 */
function saveHistory() {
  history = history.slice(0, 50);
  localStorage.setItem('calcify-history', JSON.stringify(history));
}

/**
 * Add a new entry to history.
 * @param {string} expr  — the expression
 * @param {string} result — the result
 */
function pushHistory(expr, result) {
  history.unshift({ expr, result });
  saveHistory();
  renderHistory();
}

/**
 * Clear all history entries.
 */
function clearHistory() {
  history = [];
  saveHistory();
  renderHistory();
}

/**
 * Render the history list in the sidebar.
 */
function renderHistory() {
  if (history.length === 0) {
    historyList.innerHTML = '<li class="history-empty">No history yet.</li>';
    return;
  }

  historyList.innerHTML = history
    .map(
      (h, i) =>
        `<li class="history-item" data-index="${i}" tabindex="0" aria-label="Use result ${h.result}">
           <div class="hist-expr">${escapeHTML(h.expr)}</div>
           <div class="hist-result">= ${escapeHTML(h.result)}</div>
         </li>`
    )
    .join('');

  // Click a history item to load its result
  historyList.querySelectorAll('.history-item').forEach((item) => {
    item.addEventListener('click', () => {
      const idx = parseInt(item.dataset.index, 10);
      currentInput = history[idx].result;
      expressionText = history[idx].expr + ' =';
      justEvaluated = true;
      updateDisplay();
    });
  });
}

btnClearHist.addEventListener('click', clearHistory);

// Toggle history panel
btnHistoryTog.addEventListener('click', () => {
  historyPanel.classList.toggle('open');
});

// ============================================================
//  Button Bindings
// ============================================================

/**
 * Bind all calculator button clicks through event delegation on the grid.
 */
function bindButtons() {
  const grids = document.querySelectorAll('.btn-grid, .btn-grid-win');
  grids.forEach(grid => {
    grid.addEventListener('click', (e) => {
      const btn = e.target.closest('.calc-btn');
      if (!btn) return;

      // Ripple effect
      triggerRipple(btn, e);

      const action = btn.dataset.action;
      const value  = btn.dataset.value;

      handleAction(action, value);
    });
  });
}

// ============================================================
//  Keyboard Support
// ============================================================

/**
 * Map keyboard keys to calculator actions.
 */
function bindKeyboard() {
  document.addEventListener('keydown', (e) => {
    const key = e.key;

    // Prevent default for keys we handle (e.g., / would open Firefox quick-find)
    const handled = [
      '0','1','2','3','4','5','6','7','8','9','.',
      '+','-','*','/','%',
      'Enter','=','Backspace','Delete','Escape'
    ];

    if (handled.includes(key)) {
      e.preventDefault();
    }

    // Numbers
    if (/^[0-9]$/.test(key)) {
      highlightKey(`[data-value="${key}"]`);
      return handleAction('number', key);
    }

    // Decimal
    if (key === '.') {
      highlightKey('[data-action="decimal"]');
      return handleAction('decimal');
    }

    // Operators
    const opMap = { '+': '+', '-': '−', '*': '×', '/': '÷' };
    if (opMap[key]) {
      highlightKey(`[data-value="${opMap[key]}"]`);
      return handleAction('operator', opMap[key]);
    }

    // Percent
    if (key === '%') {
      highlightKey('#btn-percent');
      return handleAction('percent');
    }

    // Equals / Enter
    if (key === 'Enter' || key === '=') {
      highlightKey('#btn-equals');
      return handleAction('equals');
    }

    // Backspace
    if (key === 'Backspace') {
      highlightKey('#btn-backspace');
      return handleAction('backspace');
    }

    // Escape / Delete → Clear
    if (key === 'Escape' || key === 'Delete') {
      highlightKey('#btn-clear');
      return handleAction('clear');
    }
  });
}

/**
 * Briefly highlight a button to give keyboard feedback.
 * @param {string} selector
 */
function highlightKey(selector) {
  const btn = document.querySelector(selector);
  if (!btn) return;
  btn.classList.add('ripple');
  btn.style.transform = 'scale(0.95)';
  setTimeout(() => {
    btn.classList.remove('ripple');
    btn.style.transform = '';
  }, 160);
}

// ============================================================
//  Action Router
// ============================================================

/**
 * Route a user action to the correct handler.
 * @param {string} action
 * @param {string} [value]
 */
function handleAction(action, value) {
  switch (action) {
    case 'number':
      inputNumber(value);
      break;
    case 'decimal':
      inputDecimal();
      break;
    case 'operator':
      inputOperator(value);
      break;
    case 'equals':
      evaluate();
      break;
    case 'clear':
      clearAll();
      break;
    case 'clear-entry':
      clearEntry();
      break;
    case 'backspace':
      backspace();
      break;
    case 'sign':
      toggleSign();
      break;
    case 'percent':
      applyPercent();
      break;
    case 'reciprocal':
      applyReciprocal();
      break;
    case 'square':
      applySquare();
      break;
    case 'sqrt':
      applySqrt();
      break;
  }
}

// ============================================================
//  Input Handlers
// ============================================================

/**
 * Append a digit to the current input.
 * @param {string} num
 */
function inputNumber(num) {
  if (justEvaluated) {
    // Start fresh after pressing equals
    currentInput = num;
    expressionText = '';
    justEvaluated = false;
  } else if (currentInput === '0' && num !== '0') {
    currentInput = num;
  } else if (currentInput === '0' && num === '0') {
    // Do nothing — prevent leading zeros
  } else {
    // Limit to 18 characters to prevent overflow
    if (getLastToken(currentInput).length >= 18) return;
    currentInput += num;
  }

  updateDisplay();
}

/**
 * Append a decimal point, preventing duplicates in the current number.
 */
function inputDecimal() {
  if (justEvaluated) {
    currentInput = '0.';
    expressionText = '';
    justEvaluated = false;
    updateDisplay();
    return;
  }

  const lastToken = getLastToken(currentInput);
  if (lastToken.includes('.')) return; // already has a decimal

  // If input ends with an operator, start "0."
  if (isOperator(currentInput.slice(-1))) {
    currentInput += '0.';
  } else {
    currentInput += '.';
  }

  updateDisplay();
}

/**
 * Append an operator. Prevents consecutive operators by replacing the last one.
 * @param {string} op — one of +, −, ×, ÷
 */
function inputOperator(op) {
  justEvaluated = false;

  const last = currentInput.slice(-1);

  // Replace trailing operator
  if (isOperator(last)) {
    currentInput = currentInput.slice(0, -1) + op;
  } else {
    currentInput += op;
  }

  highlightActiveOp(op);
  updateDisplay();
}

/**
 * Clear all state.
 */
function clearAll() {
  currentInput = '0';
  expressionText = '';
  justEvaluated = false;
  clearActiveOps();
  updateDisplay();
}

/**
 * Delete the last character (backspace).
 */
function backspace() {
  if (justEvaluated) {
    clearAll();
    return;
  }

  currentInput = currentInput.slice(0, -1) || '0';
  clearActiveOps();
  updateDisplay();
}

/**
 * Clear only the current input number (Clear Entry).
 */
function clearEntry() {
  if (justEvaluated) {
    clearAll();
    return;
  }
  
  const tokens = tokenise(currentInput);
  if (tokens.length > 0) {
    const lastTok = tokens[tokens.length - 1];
    if (!isOperator(lastTok)) {
      tokens.pop();
      currentInput = tokens.join('') || '0';
    }
  } else {
    currentInput = '0';
  }
  updateDisplay();
}

/**
 * Calculate 1/x for the current input.
 */
function applyReciprocal() {
  const val = getAndReplaceLastNum((n) => 1 / n);
  if (val === 'error') showError('Cannot divide by zero');
}

/**
 * Calculate x^2 for the current input.
 */
function applySquare() {
  getAndReplaceLastNum((n) => n * n);
}

/**
 * Calculate square root for the current input.
 */
function applySqrt() {
  const val = getAndReplaceLastNum((n) => Math.sqrt(n));
  if (val === 'error') showError('Invalid input');
}

/**
 * Helper to transform the last number token in the expression.
 */
function getAndReplaceLastNum(transformFn) {
  let tokens = tokenise(currentInput);
  if (tokens.length === 0) return;

  let lastIdx = tokens.length - 1;
  let lastTok = tokens[lastIdx];

  // If last token is operator, we apply to '0' or return
  if (isOperator(lastTok)) return;

  const num = parseFloat(lastTok);
  if (isNaN(num)) return;

  const result = transformFn(num);
  
  if (!isFinite(result)) return 'error';
  if (isNaN(result)) return 'error';

  tokens[lastIdx] = formatResult(result);
  currentInput = tokens.join('');
  updateDisplay();
  return 'ok';
}

/**
 * Toggle the sign of the last number in the expression.
 */
function toggleSign() {
  // If the input is just "0", do nothing
  if (currentInput === '0') return;

  if (justEvaluated) {
    // Negate the result
    const num = parseFloat(currentInput);
    currentInput = String(-num);
    expressionText = '';
    justEvaluated = false;
    updateDisplay();
    return;
  }

  // Find and negate the last number token
  const tokens = tokenise(currentInput);
  if (tokens.length === 0) return;

  const lastTok = tokens[tokens.length - 1];
  if (!isNaN(parseFloat(lastTok))) {
    const negated = String(-parseFloat(lastTok));
    tokens[tokens.length - 1] = negated;
    currentInput = tokens.join('');
    updateDisplay();
  }
}

/**
 * Convert the last number to a percentage (÷ 100).
 */
function applyPercent() {
  const tokens = tokenise(currentInput);
  if (tokens.length === 0) return;

  const lastTok = tokens[tokens.length - 1];
  const num = parseFloat(lastTok);
  if (isNaN(num)) return;

  tokens[tokens.length - 1] = String(num / 100);
  currentInput = tokens.join('');
  justEvaluated = false;
  updateDisplay();
}

// ============================================================
//  Evaluation
// ============================================================

/**
 * Evaluate the current expression and update display.
 */
function evaluate() {
  clearActiveOps();

  // Don't re-evaluate if nothing changed
  if (currentInput === '0' && expressionText === '') return;

  const result = computeExpression(currentInput);

  if (result.error) {
    showError(result.error);
    return;
  }

  // Format result
  const formatted = formatResult(result.value);

  // Update history
  pushHistory(currentInput, formatted);

  // Update display
  expressionText = currentInput + ' =';
  currentInput = formatted;
  justEvaluated = true;

  updateDisplay();
  flashResult();
}

/**
 * Tokenise an expression string into numbers and operators.
 * Handles negative numbers at the start or after an operator.
 * @param {string} expr
 * @returns {string[]}
 */
function tokenise(expr) {
  const tokens = [];
  let current = '';

  for (let i = 0; i < expr.length; i++) {
    const ch = expr[i];

    if (isOperator(ch)) {
      // Handle negative sign at start or after another operator
      if (
        ch === '−' &&
        (i === 0 || isOperator(expr[i - 1]))
      ) {
        current += '-';
      } else {
        if (current !== '') tokens.push(current);
        tokens.push(ch);
        current = '';
      }
    } else {
      current += ch;
    }
  }

  if (current !== '') tokens.push(current);
  return tokens;
}

/**
 * Compute the result of an expression string using proper operator precedence.
 * Returns { value: number } or { error: string }.
 * @param {string} expr
 */
function computeExpression(expr) {
  try {
    const tokens = tokenise(expr);

    // Convert number strings to numbers, keep operators
    const parsed = tokens.map((t) => {
      if (isOperator(t)) return t;
      const n = parseFloat(t);
      if (isNaN(n)) throw new Error('Invalid');
      return n;
    });

    // Edge case: expression ends with operator — ignore trailing op
    if (typeof parsed[parsed.length - 1] === 'string') {
      parsed.pop();
    }

    if (parsed.length === 0) return { error: 'Invalid' };
    if (parsed.length === 1) return { value: parsed[0] };

    // ---- Pass 1: Handle × and ÷ (left to right) ----
    let intermediate = [parsed[0]];
    for (let i = 1; i < parsed.length; i += 2) {
      const op = parsed[i];
      const right = parsed[i + 1];
      if (right === undefined) break;

      if (op === '×') {
        intermediate[intermediate.length - 1] *= right;
      } else if (op === '÷') {
        if (right === 0) return { error: 'Cannot divide by zero' };
        intermediate[intermediate.length - 1] /= right;
      } else {
        intermediate.push(op);
        intermediate.push(right);
      }
    }

    // ---- Pass 2: Handle + and − (left to right) ----
    let result = intermediate[0];
    for (let i = 1; i < intermediate.length; i += 2) {
      const op = intermediate[i];
      const right = intermediate[i + 1];
      if (right === undefined) break;

      if (op === '+') result += right;
      else if (op === '−') result -= right;
    }

    if (!isFinite(result)) return { error: 'Math error' };

    return { value: result };
  } catch {
    return { error: 'Invalid expression' };
  }
}

/**
 * Format a number for display (max 12 significant figures, strip trailing zeros).
 * @param {number} num
 * @returns {string}
 */
function formatResult(num) {
  if (Number.isInteger(num) && Math.abs(num) < 1e15) {
    return num.toString();
  }

  // Use toPrecision for long decimals
  let str = parseFloat(num.toPrecision(12)).toString();

  // If the number is very large or very small, use exponential
  if (Math.abs(num) >= 1e15 || (Math.abs(num) < 1e-10 && num !== 0)) {
    str = num.toExponential(6);
  }

  return str;
}

// ============================================================
//  Display Updates
// ============================================================

/**
 * Refresh all three display rows: expression, main, and preview.
 */
function updateDisplay() {
  // Expression row (top)
  displayExpr.textContent = expressionText;

  // Main row
  displayMain.textContent = currentInput;
  displayMain.classList.remove('shrink', 'shrink-more', 'error-shake', 'flash');

  if (currentInput.length > 14) {
    displayMain.classList.add('shrink-more');
  } else if (currentInput.length > 10) {
    displayMain.classList.add('shrink');
  }

  // Preview row — real-time result
  if (!justEvaluated && currentInput !== '0') {
    const preview = computeExpression(currentInput);
    if (!preview.error && currentInput.split(/[+−×÷]/).filter(Boolean).length > 1) {
      displayPreview.textContent = '= ' + formatResult(preview.value);
    } else {
      displayPreview.textContent = '';
    }
  } else {
    displayPreview.textContent = '';
  }
}

/**
 * Show an error message with a shake animation.
 * @param {string} msg
 */
function showError(msg) {
  displayMain.textContent = msg;
  displayMain.classList.add('error-shake');
  displayPreview.textContent = '';

  setTimeout(() => {
    displayMain.classList.remove('error-shake');
    clearAll();
  }, 1200);
}

/**
 * Flash animation on result display.
 */
function flashResult() {
  displayMain.classList.add('flash');
  setTimeout(() => displayMain.classList.remove('flash'), 350);
}

// ============================================================
//  Utility Helpers
// ============================================================

/**
 * Check if a character is one of our operator symbols.
 * @param {string} ch
 * @returns {boolean}
 */
function isOperator(ch) {
  return ['+', '−', '×', '÷'].includes(ch);
}

/**
 * Get the last number token from the expression (for decimal/length checks).
 * @param {string} expr
 * @returns {string}
 */
function getLastToken(expr) {
  const parts = expr.split(/[+−×÷]/);
  return parts[parts.length - 1] || '';
}

/**
 * Highlight the active operator button.
 * @param {string} op
 */
function highlightActiveOp(op) {
  clearActiveOps();
  const btn = document.querySelector(`.btn-op[data-value="${op}"]`);
  if (btn) btn.classList.add('active');
}

/**
 * Remove active state from all operator buttons.
 */
function clearActiveOps() {
  document.querySelectorAll('.btn-op.active').forEach((b) => b.classList.remove('active'));
}

/**
 * Trigger a ripple effect on a button.
 * @param {HTMLElement} btn
 * @param {MouseEvent} e
 */
function triggerRipple(btn, e) {
  const rect = btn.getBoundingClientRect();
  const x = ((e.clientX - rect.left) / rect.width) * 100;
  const y = ((e.clientY - rect.top) / rect.height) * 100;
  btn.style.setProperty('--ripple-x', x + '%');
  btn.style.setProperty('--ripple-y', y + '%');
  btn.classList.add('ripple');
  setTimeout(() => btn.classList.remove('ripple'), 400);
}

/**
 * Simple HTML escaping for history entries.
 * @param {string} str
 * @returns {string}
 */
function escapeHTML(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}
