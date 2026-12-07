/**
 * Vanilla JS registration-form validation.
 *
 * Expected markup:
 *   <form id="registrationForm">
 *     <label for="email">อีเมล</label>
 *     <input id="email" name="email" type="email" autocomplete="email">
 *     <div class="field-error" data-error-for="email"></div>
 *
 *     <label for="password">รหัสผ่าน</label>
 *     <input id="password" name="password" type="password" autocomplete="new-password">
 *     <div class="field-error" data-error-for="password"></div>
 *
 *     <label for="confirmPassword">ยืนยันรหัสผ่าน</label>
 *     <input id="confirmPassword" name="confirmPassword" type="password" autocomplete="new-password">
 *     <div class="field-error" data-error-for="confirmPassword"></div>
 *
 *     <button type="submit">สมัครสมาชิก</button>
 *   </form>
 *
 * Usage:
 *   setupRegistrationValidation('#registrationForm');
 */

const DEFAULT_RULES = Object.freeze({
  minPasswordLength: 8,
  requireUppercase: true,
  requireLowercase: true,
  requireNumber: true,
  requireSpecial: true,
});

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/i;

function getElement(form, selectorOrName) {
  return form.querySelector(selectorOrName) || form.elements.namedItem(selectorOrName);
}

function getErrorElement(form, fieldName) {
  let element = form.querySelector(`[data-error-for="${fieldName}"]`);

  if (!element) {
    element = document.createElement('div');
    element.className = 'field-error';
    element.dataset.errorFor = fieldName;
    element.setAttribute('role', 'alert');

    const field = getElement(form, fieldName);
    field?.insertAdjacentElement('afterend', element);
  }

  return element;
}

function setFieldError(form, fieldName, message) {
  const field = getElement(form, fieldName);
  const errorElement = getErrorElement(form, fieldName);

  if (!field || !errorElement) return;

  field.setAttribute('aria-invalid', message ? 'true' : 'false');
  if (message) {
    const errorId = `${fieldName}-error`;
    errorElement.id = errorId;
    field.setAttribute('aria-describedby', errorId);
  } else {
    field.removeAttribute('aria-describedby');
  }

  errorElement.textContent = message;
  errorElement.hidden = !message;
}

function validatePassword(password, rules) {
  const errors = [];

  if (password.length < rules.minPasswordLength) {
    errors.push(`ต้องมีอย่างน้อย ${rules.minPasswordLength} ตัวอักษร`);
  }
  if (rules.requireUppercase && !/[A-Z]/.test(password)) {
    errors.push('ต้องมีตัวพิมพ์ใหญ่อย่างน้อย 1 ตัว');
  }
  if (rules.requireLowercase && !/[a-z]/.test(password)) {
    errors.push('ต้องมีตัวพิมพ์เล็กอย่างน้อย 1 ตัว');
  }
  if (rules.requireNumber && !/\d/.test(password)) {
    errors.push('ต้องมีตัวเลขอย่างน้อย 1 ตัว');
  }
  if (rules.requireSpecial && !/[^A-Za-z0-9]/.test(password)) {
    errors.push('ต้องมีอักขระพิเศษอย่างน้อย 1 ตัว เช่น !@#$%');
  }

  return errors;
}

/**
 * Validate the registration form and render errors under each field.
 * @param {HTMLFormElement|string} formOrSelector Form element or CSS selector.
 * @param {Partial<typeof DEFAULT_RULES>} customRules Optional password rules.
 * @returns {{valid: boolean, errors: Record<string, string>}}
 */
function validateRegistrationForm(formOrSelector, customRules = {}) {
  const form = typeof formOrSelector === 'string'
    ? document.querySelector(formOrSelector)
    : formOrSelector;

  if (!(form instanceof HTMLFormElement)) {
    throw new TypeError('ไม่พบ registration form ที่ระบุ');
  }

  const rules = { ...DEFAULT_RULES, ...customRules };
  const email = String(getElement(form, '#email, [name="email"]')?.value ?? '').trim();
  const password = String(getElement(form, '#password, [name="password"]')?.value ?? '');
  const confirmPassword = String(
    getElement(form, '#confirmPassword, [name="confirmPassword"]')?.value ?? '',
  );
  const errors = {};

  if (!email) {
    errors.email = 'กรุณากรอกอีเมล';
  } else if (!EMAIL_PATTERN.test(email)) {
    errors.email = 'รูปแบบอีเมลไม่ถูกต้อง';
  }

  const passwordErrors = validatePassword(password, rules);
  if (passwordErrors.length > 0) {
    errors.password = `รหัสผ่านไม่ปลอดภัย: ${passwordErrors.join(', ')}`;
  }

  if (!confirmPassword) {
    errors.confirmPassword = 'กรุณายืนยันรหัสผ่าน';
  } else if (password !== confirmPassword) {
    errors.confirmPassword = 'รหัสผ่านยืนยันไม่ตรงกัน';
  }

  ['email', 'password', 'confirmPassword'].forEach((fieldName) => {
    setFieldError(form, fieldName, errors[fieldName] ?? '');
  });

  return { valid: Object.keys(errors).length === 0, errors };
}

function injectValidationStyles() {
  if (document.getElementById('registration-validation-styles')) return;

  const style = document.createElement('style');
  style.id = 'registration-validation-styles';
  style.textContent = `
    .field-error {
      margin: 6px 0 12px;
      color: #dc2626;
      font-size: 0.875rem;
      line-height: 1.4;
    }
    .field-error[hidden] { display: none; }
    [aria-invalid="true"] {
      border-color: #dc2626;
      outline-color: #dc2626;
    }
  `;
  document.head.appendChild(style);
}

function setupRegistrationValidation(formOrSelector, options = {}) {
  const form = typeof formOrSelector === 'string'
    ? document.querySelector(formOrSelector)
    : formOrSelector;

  if (!(form instanceof HTMLFormElement)) {
    throw new TypeError('ไม่พบ registration form ที่ระบุ');
  }

  injectValidationStyles();
  const rules = options.rules ?? {};
  const onValidSubmit = options.onValidSubmit;

  form.addEventListener('submit', (event) => {
    const result = validateRegistrationForm(form, rules);

    if (!result.valid) {
      event.preventDefault();
      const firstInvalid = form.querySelector('[aria-invalid="true"]');
      firstInvalid?.focus();
      return;
    }

    if (typeof onValidSubmit === 'function') {
      event.preventDefault();
      onValidSubmit({ form, values: Object.fromEntries(new FormData(form)) });
    }
  });

  ['email', 'password', 'confirmPassword'].forEach((fieldName) => {
    const field = getElement(form, `#${fieldName}, [name="${fieldName}"]`);
    field?.addEventListener('input', () => validateRegistrationForm(form, rules));
  });

  return form;
}

if (typeof window !== 'undefined') {
  window.validateRegistrationForm = validateRegistrationForm;
  window.setupRegistrationValidation = setupRegistrationValidation;
}
