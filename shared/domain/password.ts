/** Regras de senha — fonte única usada pelo indicador da UI e pela validação do servidor. */
export const PASSWORD_MIN = 10;
export const PASSWORD_MAX = 128;

export interface PasswordCheck {
  id: 'length' | 'letter' | 'number' | 'max';
  label: string;
  ok: boolean;
}

export function passwordChecks(pw: string): PasswordCheck[] {
  return [
    { id: 'length', label: `Pelo menos ${PASSWORD_MIN} caracteres`, ok: pw.length >= PASSWORD_MIN },
    { id: 'letter', label: 'Ao menos uma letra', ok: /\p{L}/u.test(pw) },
    { id: 'number', label: 'Ao menos um número', ok: /\d/.test(pw) },
    { id: 'max', label: `No máximo ${PASSWORD_MAX} caracteres`, ok: pw.length <= PASSWORD_MAX },
  ];
}

export function isPasswordValid(pw: string): boolean {
  return passwordChecks(pw).every((c) => c.ok);
}
