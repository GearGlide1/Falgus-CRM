import { useEffect, useRef, useState, type ComponentProps } from 'react';
import { normalizeMobile } from '../../../../packages/shared/src/index';
import { t } from '../i18n';

/** A shared visible validation path for pages and dialog forms. */
export function Form({ children, onSubmit, onChange, ...props }: ComponentProps<'form'>) {
  const ref = useRef<HTMLFormElement>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  useEffect(() => {
    const saved = () => { if (ref.current) delete ref.current.dataset.dirty; setErrors({}); };
    window.addEventListener('crm:saved', saved);
    return () => window.removeEventListener('crm:saved', saved);
  }, []);
  useEffect(() => {
    const form = ref.current;
    if (!form) return;
    form.querySelectorAll('[data-field-error]').forEach(el => el.remove());
    form.querySelectorAll('[data-form-invalid]').forEach(el => {
      el.removeAttribute('aria-invalid'); el.removeAttribute('aria-describedby'); el.removeAttribute('data-form-invalid');
    });
    for (const [id, message] of Object.entries(errors)) {
      const input = form.querySelector<HTMLElement>(`[id="${CSS.escape(id)}"]`);
      if (!input) continue;
      input.setAttribute('aria-invalid', 'true'); input.setAttribute('aria-describedby', `${id}-error`);
      input.setAttribute('data-form-invalid', '');
      const error = document.createElement('small');
      error.id = `${id}-error`; error.dataset.fieldError = ''; error.className = 'field-error';
      error.setAttribute('role', 'alert'); error.textContent = message;
      (input.closest('.field') || input.parentElement)?.append(error);
    }
    const first = form.querySelector<HTMLElement>('[data-form-invalid]');
    const focusTarget=first?.getAttribute('aria-hidden')==='true'?first.parentElement?.querySelector<HTMLButtonElement>('button'):first;
    focusTarget?.focus(); focusTarget?.scrollIntoView({ block: 'nearest' });
  }, [errors]);
  return <form {...props} ref={ref} noValidate onChange={e => {
    e.currentTarget.dataset.dirty = 'true'; setErrors({}); onChange?.(e);
  }} onSubmit={e => {
    const invalid: Record<string, string> = {};
    const minimum=e.currentTarget.elements.namedItem('minKg') as HTMLInputElement|null;
    const maximum=e.currentTarget.elements.namedItem('maxKg') as HTMLInputElement|null;
    if(minimum && maximum && Number(minimum.value)>Number(maximum.value)) invalid[minimum.id]=t('Minimum quantity must not exceed maximum quantity.');
    for (const el of Array.from(e.currentTarget.elements)) {
      if (!(el instanceof HTMLInputElement || el instanceof HTMLSelectElement || el instanceof HTMLTextAreaElement) || el.disabled) continue;
      if (el.name === 'mobile' || el.name === 'driverMobile') el.value = normalizeMobile(el.value);
      let message = '';
      if (el.required && !el.value.trim()) message = t('This field is required.');
      else if ((el.name === 'mobile' || el.name === 'driverMobile') && el.value && !/^\d{10}$/.test(el.value)) message = t('Enter a 10-digit mobile number');
      else if (!el.validity.valid) message = el.validationMessage;
      if (message) {
        if (!el.id) el.id = `field-${el.name || Array.from(e.currentTarget.elements).indexOf(el)}`;
        invalid[el.id] = message;
      }
    }
    setErrors(invalid);
    if (Object.keys(invalid).length) { e.preventDefault(); return; }
    onSubmit?.(e);
  }}>{children}</form>;
}
